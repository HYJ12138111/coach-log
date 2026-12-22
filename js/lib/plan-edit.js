import { parseDistance, blocks } from './sets.js'
import { clock, timed } from './designer.js'
import { parseDuration } from './time.js'
import { parseRest } from './quickgen.js'
import { cleanRep } from './model.js'

// One editable tree for both plan formats. A leaf is one line of training (400m × 8, rest 90s);
// a group repeats its parts (2 sets of 4 × 300m). `after` is the rest before the next line.
const MAX = 50
let serial = 0
const uid = () => 'p' + (++serial)

export function fmtSec(sec) {
  if (sec < 120) return sec + '秒'
  const m = Math.floor(sec / 60), s = sec % 60
  return m + '分' + (s ? s + '秒' : '')
}
export function parseSec(text) {
  const t = String(text ?? '').trim().replace(/：/g, ':')
  const n = parseRest(t) ?? (/^\d+:\d\d:\d\d$/.test(t) ? parseDuration(t) : null)
  return Number.isSafeInteger(n) && n <= 86400 ? n : null
}
export const fmtDist = (m) => m >= 1000 ? m / 1000 + 'km' : m + 'm'

// ---------- leaves ----------
const NAMES = ['kind', 'name', 'meters', 'sec', 'reps', 'weight', 'side']
const face = (n) => JSON.stringify(NAMES.map((k) => n[k] ?? null))
const leaf = (x) => {
  const n = { id: uid(), kind: 'free', role: '', name: '', count: 1, rest: 90, after: 0, base: {}, ...x }
  n.face = face(n)
  return n
}

function leafFromRow(row) {
  const { restSec, setNo, ...base } = row
  const label = String(row.label ?? '')
  const x = { base, after: restSec || 0 }
  if (row.distanceM) {
    if (parseDistance(label)) return leaf({ ...x, kind: 'run', meters: row.distanceM })
    const tail = label.match(/^(.*?\D)\s*(\d+(?:\.\d+)?(?:km|m|公里|米))$/i)
    if (tail && parseDistance(tail[2])?.distanceM === row.distanceM)
      return leaf({ ...x, kind: 'run', name: tail[1].trim(), meters: row.distanceM })
    return leaf({ ...x, kind: 'named', name: label, meters: row.distanceM })
  }
  const dose = label.match(/^(.+?)( 每侧)? (?:(\d+)次|(\d+:\d\d:\d\d))(?: · ([\d.]+)kg)?$/)
  if (dose && (row.exerciseType || dose[3] || dose[5]))
    return leaf({ ...x, kind: 'move', name: dose[1], side: !!dose[2], reps: dose[3] ? +dose[3] : null, sec: dose[4] ? parseDuration(dose[4]) : null, weight: +dose[5] || 0 })
  const time = label.match(/^(?:(.+?) )?(\d+:\d\d:\d\d)$/)
  if (time) return leaf({ ...x, kind: 'time', name: time[1] || '', sec: parseDuration(time[2]), style: 'clock' })
  const cn = label.match(/^(\D*?)\s*(?:(\d+)分钟?)?(?:(\d+)秒)?$/)
  if (cn && (cn[2] || cn[3])) return leaf({ ...x, kind: 'time', name: cn[1], sec: (+cn[2] || 0) * 60 + (+cn[3] || 0) })
  return leaf({ ...x, kind: 'free', name: label })
}

function rowFields(n) {
  if (n.base.label != null && face(n) === n.face) return n.base
  const name = n.name.trim(), lead = name ? name + ' ' : ''
  const label = n.kind === 'run' ? lead + fmtDist(n.meters)
    : n.kind === 'time' ? (n.style === 'clock' ? lead + clock(n.sec) : name + fmtSec(n.sec))
      : n.kind === 'move' ? name + (n.side ? ' 每侧 ' : ' ') + (n.sec ? clock(n.sec) : n.reps + '次') + (n.weight ? ' · ' + n.weight + 'kg' : '')
        : name
  return { ...n.base, label, distanceM: ['run', 'named'].includes(n.kind) ? n.meters : null, kind: n.base.kind || (n.kind === 'free' ? 'check' : 'timed') }
}

function leafFromStep(s) {
  const x = { base: s, role: s.type === '训练' ? '' : s.type, metric: s.metric || '不设置', low: s.low, high: s.high, goal: s.goal }
  if (s.type === '动作') return leaf({ ...x, role: '', kind: 'move', name: s.name || '', side: !!s.side, weight: +s.weight || 0, count: +s.sets, rest: +s.rest || 0,
    reps: s.unit === '次数' ? +s.value : null, sec: s.unit === '时间' ? parseDuration(s.value) : null })
  if (s.unit === '距离') return leaf({ ...x, kind: 'run', meters: Math.round(+s.value * 1000) })
  if (s.unit === '时间') return leaf({ ...x, kind: 'time', sec: parseDuration(s.value) })
  return leaf({ ...x, kind: 'free' })
}

function stepFrom(n) {
  const s = { ...n.base, type: n.kind === 'move' ? '动作' : n.role || '训练' }
  if (face(n) !== n.face || !s.unit) {
    s.unit = n.kind === 'run' ? '距离' : n.kind === 'free' ? '自由' : n.kind === 'move' && !n.sec ? '次数' : '时间'
    s.value = n.kind === 'run' ? n.meters / 1000 : n.kind === 'free' ? '' : n.kind === 'move' && !n.sec ? n.reps : clock(n.sec)
  }
  if (n.kind === 'move' && s.name !== n.name) delete s.moveId
  if (n.kind === 'move') Object.assign(s, { name: n.name, side: !!n.side, weight: n.weight || 0, sets: n.count, rest: n.rest })
  if (s.metric || n.metric && n.metric !== '不设置') Object.assign(s, { metric: n.metric, low: n.low, high: n.high, goal: n.goal })
  return s
}

// ---------- rows <-> tree ----------
const shape = (x) => JSON.stringify(x, (k, v) => ['id', 'after', 'face'].includes(k) ? undefined : v)

function linesFrom(rows) {
  const out = []
  for (const r of rows) {
    const next = leafFromRow(r), prev = out.at(-1)
    if (prev && !prev.closed && JSON.stringify(prev.n.base) === JSON.stringify(next.base) && (prev.n.count === 1 || prev.n.after === prev.n.rest)) {
      prev.n.rest = prev.n.after
      prev.n.count++
      prev.n.after = next.after
    } else out.push({ n: next })
  }
  for (const { n } of out) if (n.count === 1 && n.after) n.rest = n.after
  return out.map((x) => x.n)
}

function rowsToTree(rows) {
  const tree = []
  for (const block of blocks(rows)) {
    const parts = linesFrom(block.rows)
    if (!block.setNo) { tree.push(...parts); continue }
    const after = parts.at(-1).after
    parts.at(-1).after = 0
    const deep = (p) => JSON.stringify(p.map((n) => [shape(n), n === p.at(-1) ? 0 : n.after]))
    const prev = tree.at(-1)
    if (prev?.parts && deep(prev.parts) === deep(parts) && (prev.count === 1 || prev.gap === prev.after)) {
      prev.gap = prev.after
      prev.count++
      prev.after = after
    } else tree.push({ id: uid(), count: 1, gap: 180, after, parts })
  }
  return tree
}

function treeToRows(tree) {
  const rows = []
  let set = 0
  const put = (n, last, setNo) => {
    const base = rowFields(n)
    for (let i = 0; i < n.count; i++) rows.push({ ...base, ...(setNo ? { setNo } : {}), restSec: i < n.count - 1 ? n.rest : last })
  }
  for (const n of tree) {
    if (!n.parts) { put(n, n.after); continue }
    for (let i = 0; i < n.count; i++) {
      set++
      for (const p of n.parts) put(p, p === n.parts.at(-1) ? (i < n.count - 1 ? n.gap : n.after) : p.after, set)
    }
  }
  return rows
}

// ---------- designed steps <-> tree ----------
const pause = (s) => s.type === '恢复' && s.unit === '时间' && (!s.metric || s.metric === '不设置') && parseDuration(s.value)

function stepsToTree(steps) {
  const tree = []
  for (const s of steps) {
    const prev = tree.at(-1)
    if (prev && pause(s)) { prev.after += pause(s); continue }
    if (!s.parts) { tree.push(leafFromStep(s)); continue }
    const parts = []
    for (const p of s.parts) {
      if (parts.length && pause(p)) parts.at(-1).after += pause(p)
      else parts.push(leafFromStep(p))
    }
    const gap = parts.at(-1)?.after || 0
    if (parts.length) parts.at(-1).after = 0
    const after = s.skip ? 0 : gap, count = +s.count
    const only = parts.length === 1 && parts[0].kind !== 'move' ? parts[0] : null
    if (only) Object.assign(only, { count, rest: count > 1 || gap ? gap : 90, after })
    if (!only) { tree.push({ id: uid(), count, gap, after, parts }); continue }
    // The same repeat twice with a pause between is two sets.
    const g = prev?.parts ? prev : null, twin = g ? g.parts[0] : prev
    if (count > 1 && prev?.after && twin.count > 1 && (!g || g.sets && g.gap === g.after) && shape(twin) === shape(only)) {
      if (g) Object.assign(g, { count: g.count + 1, after })
      else {
        tree[tree.length - 1] = { id: uid(), sets: true, count: 2, gap: prev.after, after, parts: [prev] }
        prev.after = 0
      }
    } else tree.push(only)
  }
  return tree
}

function treeToSteps(tree) {
  const steps = []
  const rest = (sec) => sec ? [timed('恢复', sec)] : []
  const line = (n) => n.kind === 'move' || n.count === 1 ? [stepFrom(n)]
    : [{ type: '重复', count: n.count, parts: [stepFrom(n), ...rest(n.rest)], skip: true }]
  for (const n of tree) {
    if (!n.parts) steps.push(...line(n))
    else if (n.parts.some((p) => p.kind !== 'move' && p.count > 1)) {
      for (let i = 0; i < n.count; i++) {
        n.parts.forEach((p, j) => steps.push(...line(p), ...rest(j < n.parts.length - 1 ? p.after : 0)))
        if (i < n.count - 1) steps.push(...rest(n.gap))
      }
    } else steps.push({ type: '重复', count: n.count, parts: [...n.parts.flatMap((p, j) => [stepFrom(p), ...rest(j < n.parts.length - 1 ? p.after : 0)]), ...rest(n.gap)], skip: true })
    steps.push(...rest(n.after))
  }
  return steps
}

// ---------- words ----------
export function lineTitle(n) {
  const role = n.name || n.role || ''
  if (n.kind === 'run') return (role ? role + ' ' : '') + fmtDist(n.meters)
  if (n.kind === 'named') return n.name + (n.name.includes(fmtDist(n.meters)) ? '' : ' ' + fmtDist(n.meters))
  if (n.kind === 'time') return (role || '跑') + ' ' + (n.sec ? fmtSec(n.sec) : '?')
  if (n.kind === 'move') return (n.name || '未命名动作') + (n.side ? ' 每侧' : '') + ' ' + (n.sec ? fmtSec(n.sec) : n.reps + '次') + (n.weight ? ' ' + n.weight + 'kg' : '')
  return role || '自由跑'
}
export const unitOf = (n) => ['run', 'named', 'time'].includes(n.kind) ? '趟' : '组'
export function target(n) {
  if (!n.metric || n.metric === '不设置') return ''
  return n.metric.startsWith('%') ? n.metric.slice(1) + ' · ' + (n.goal || '未选区间') : n.metric + ' ' + n.low + '–' + n.high
}
export function lineText(n) {
  if (n.parts) return n.count + ' 大组 ×（' + n.parts.map(lineText).join(' ＋ ') + '）' + (n.count > 1 && n.gap ? '，大组间歇 ' + fmtSec(n.gap) : '')
  return lineTitle(n) + (n.count > 1 ? ' × ' + n.count + (n.rest ? '，间歇 ' + fmtSec(n.rest) : '') : '') + (target(n) ? '，' + target(n) : '')
}

const what = (n) => n.parts ? '大组' : n.kind === 'time' ? n.name || n.role || '跑' : lineTitle(n)
function differences(a, b, hasNext) {
  const d = []
  const say = (label, x, y) => { if (x !== y) d.push((label ? label + ' ' : '') + x + ' → ' + y) }
  if (a.parts) {
    say('', a.count + '大组', b.count + '大组')
    if (b.count > 1) say('大组间歇', fmtSec(a.gap), fmtSec(b.gap))
    const old = new Map(a.parts.map((p) => [p.id, p]))
    for (const p of b.parts) {
      const was = old.get(p.id)
      old.delete(p.id)
      if (!was) d.push('加入 ' + lineText(p))
      else { const x = differences(was, p, p !== b.parts.at(-1)); if (x.length) d.push(what(was) + ' ' + x.join('，')) }
    }
    for (const p of old.values()) d.push('去掉 ' + lineText(p))
  } else {
    if (face(a) !== face(b)) a.kind === 'time' && b.kind === 'time' && a.name === b.name ? say('', fmtSec(a.sec), fmtSec(b.sec)) : say('', lineTitle(a), lineTitle(b))
    say('', a.count + unitOf(a), b.count + unitOf(b))
    if (a.count > 1 && b.count > 1) say('间歇', fmtSec(a.rest), fmtSec(b.rest))
    say('强度', target(a) || '未设置', target(b) || '未设置')
  }
  if (hasNext && !(a.after === a.rest && b.after === b.rest)) say('段后间歇', fmtSec(a.after), fmtSec(b.after))
  return d
}

// ---------- editor ----------
export const isEasy = (n) => isWarm(n) || isCool(n)
const isWarm = (n) => /热身/.test((n.name || '') + (n.role || ''))
const isCool = (n) => /放松/.test((n.name || '') + (n.role || ''))

export function editPlan({ reps, steps }) {
  const designed = !!steps
  const source = designed ? steps : reps
  const read = designed ? stepsToTree : rowsToTree
  const write = designed ? treeToSteps : treeToRows
  const start = read(structuredClone(source))
  const saved = JSON.stringify(write(start)) // by content: moving a line away and back is no change
  const m = { designed, tree: structuredClone(start), original: start }

  function find(id) {
    for (const [index, node] of m.tree.entries()) {
      if (node.id === id) return { node, index, list: m.tree, parent: null }
      const j = node.parts?.findIndex((p) => p.id === id) ?? -1
      if (j >= 0) return { node: node.parts[j], index: j, list: node.parts, parent: node }
    }
    return null
  }
  const whole = (v, name, max = MAX, min = 1) => {
    const n = Number(v)
    if (String(v).trim() === '' || !Number.isSafeInteger(n) || n < min || n > max) throw Error(name + '请填 ' + min + ' 到 ' + max + ' 的整数')
    return n
  }
  const seconds = (v, name, min = 0) => {
    const n = parseSec(v)
    if (n == null || n < min) throw Error(name + '可写成 90、90秒、3分 或 1:30')
    return n
  }

  m.find = find
  m.changed = () => JSON.stringify(write(m.tree)) !== saved
  m.rebuilt = () => write(m.tree)
  m.result = () => {
    if (!m.tree.length) throw Error('请至少保留一段训练')
    if (!m.changed()) return structuredClone(source)
    const out = write(m.tree)
    const total = designed ? 0 : out.length
    if (total > 240) throw Error('单节课最多 240 条记录，请拆分课程')
    return out
  }
  m.reset = () => { m.tree = structuredClone(start) }

  m.set = (id, key, value) => {
    const { node: n } = find(id)
    if (key === 'count') n.count = whole(value, n.parts ? '大组数' : unitOf(n) + '数')
    else if (key === 'reps') n.reps = whole(value, '次数', 10000)
    else if (key === 'meters') {
      const t = String(value).trim(), d = parseDistance(/^\d+$/.test(t) ? t + 'm' : t)
      if (!d || !(d.distanceM > 0 && d.distanceM <= 200000)) throw Error('距离可写成 400、400m 或 1.2km')
      n.meters = d.distanceM
    } else if (key === 'sec') n.sec = seconds(value, '时长', 1)
    else if (key === 'rest') {
      const v = seconds(value, '间歇')
      if (n.after === n.rest) n.after = v // the same rest applies before the next line
      n.rest = v
    } else if (key === 'after') n.after = seconds(value, '段后间歇')
    else if (key === 'gap') n.gap = seconds(value, '大组间歇')
    else if (key === 'weight') {
      const w = Number(value)
      if (String(value).trim() === '' || !(w >= 0 && w <= 2000)) throw Error('负重请填 0 到 2000')
      n.weight = w
    } else if (key === 'name') {
      const t = String(value).trim()
      if (!t && ['move', 'free', 'named'].includes(n.kind) && !(designed && n.kind === 'free')) throw Error('请填写名称')
      n.name = t
    } else if (key === 'side') n.side = !!value
    else if (key === 'unit') {
      if (n.kind === 'move') Object.assign(n, value === '时间' ? { sec: n.sec || 30, reps: null } : { reps: n.reps || 10, sec: null })
      else Object.assign(n, value === '距离' ? { kind: 'run', meters: n.meters || 1000 } : value === '时间' ? { kind: 'time', sec: n.sec || 600 } : { kind: 'free' })
    } else if (key === 'metric') {
      n.metric = value
      if (value === '配速') Object.assign(n, { low: '4:00', high: '4:20' })
      if (value === '心率') Object.assign(n, { low: 130, high: 150 })
      if (value.startsWith('%')) n.goal = '有氧耐力区'
    } else if (['low', 'high', 'goal'].includes(key)) {
      if (n.metric === '配速' && key !== 'goal' && !parseDuration(value)) throw Error('配速可写成 3:30')
      if (n.metric === '心率' && key !== 'goal') whole(value, '心率', 250)
      n[key] = value
    } else throw Error('未知字段 ' + key)
  }

  const fresh = (n) => { const c = structuredClone(n); c.id = uid(); c.parts?.forEach((p) => { p.id = uid() }); return c }
  m.can = (id) => {
    const { node: n, index, list, parent } = find(id)
    const prev = list[index - 1]
    return {
      up: index > 0, down: index < list.length - 1,
      sets: !parent && !n.parts && n.kind !== 'move' && n.kind !== 'free' && !isWarm(n) && !isCool(n),
      unset: !!n.parts && n.parts.length === 1,
      out: !!parent,
      join: !parent && !n.parts && !!prev?.parts && !(designed && prev.parts.some((p) => p.kind !== 'move' && p.count > 1))
    }
  }
  m.op = (id, op) => {
    const { node: n, index: i, list, parent } = find(id)
    if (op === 'copy') list.splice(i + 1, 0, fresh(n))
    else if (op === 'remove') list.splice(i, 1)
    else if (op === 'up' || op === 'down') {
      const to = i + (op === 'up' ? -1 : 1)
      if (to >= 0 && to < list.length) list.splice(to, 0, ...list.splice(i, 1))
    } else if (op === 'sets') {
      list[i] = { id: uid(), sets: true, count: 2, gap: Math.max(180, n.rest || 0), after: n.after, parts: [n] }
      n.after = 0
    } else if (op === 'unset') {
      n.parts[0].after = n.after
      list[i] = n.parts[0]
    } else if (op === 'join') {
      const g = list[i - 1], last = g.parts.at(-1)
      last.after = g.after
      g.after = n.after
      n.after = 0
      if (designed && n.kind !== 'move') n.count = 1
      g.parts.push(n)
      list.splice(i, 1)
    } else if (op === 'out') {
      list.splice(i, 1)
      m.tree.splice(m.tree.indexOf(parent) + 1, 0, n)
    }
    if (parent && !parent.parts.length) m.tree.splice(m.tree.indexOf(parent), 1)
  }
  m.move = (id, beforeId) => {
    const from = m.tree.findIndex((n) => n.id === id), to = m.tree.findIndex((n) => n.id === beforeId)
    if (from < 0 || to < 0 || from === to) return
    m.tree.splice(to, 0, ...m.tree.splice(from, 1))
  }

  function insert(nodes) {
    const at = m.tree.length && isCool(m.tree.at(-1)) ? m.tree.length - 1 : m.tree.length
    const prev = m.tree[at - 1]
    // The old last line often has no trailing rest. Carry its own interval into the new line.
    if (prev && !prev.after && prev.kind !== 'move') prev.after = prev.parts ? prev.gap : prev.count > 1 ? prev.rest : 0
    m.tree.splice(at, 0, ...nodes)
    return nodes[0]?.id
  }
  m.add = (what, exerciseType = '力量训练') => {
    const run = (meters, count, rest) => leaf({ kind: 'run', meters, count, rest, after: 0, base: designed ? {} : { kind: 'timed' } })
    const easy = (word) => leaf({ kind: 'time', sec: 600, base: designed ? {} : { kind: 'check' }, ...(designed ? { role: word } : { name: word }) })
    if (what === 'warm') { const n = easy('热身'); m.tree.unshift(n); return n.id }
    if (what === 'cool') { const n = easy('放松'); m.tree.push(n); return n.id }
    if (what === 'sets') return insert([{ id: uid(), sets: true, count: 2, gap: 180, after: 0, parts: [run(300, 4, 45)] }])
    if (what === 'move') return insert([leaf({ kind: 'move', name: '', reps: 10, weight: 0, count: 3, rest: 60, base: { exerciseType, ...(designed ? {} : { kind: 'check' }) } })])
    return insert([run(400, 4, 90)])
  }
  m.append = (more) => insert(read(structuredClone(more)))

  // Typed text only carries labels and rests. Give matching lines their old identity and details back.
  m.replace = (next) => {
    if (!designed) {
      const old = treeToRows(m.tree).map(cleanRep)
      const same = old.length === next.length && old.every((r, i) => r.label === cleanRep(next[i]).label)
      next = next.map((r, i) => {
        const was = same ? old[i] : old.find((o) => o.label === r.label)
        if (!was) return r
        const { setNo, ...rest } = was
        return { ...rest, ...(r.setNo || same && setNo ? { setNo: r.setNo || setNo } : {}), restSec: r.restSec }
      })
    }
    const tree = read(structuredClone(next)), pool = [...m.tree]
    for (const n of tree) {
      const hit = pool.findIndex((o) => !!o.parts === !!n.parts && (n.parts || o.kind === n.kind && o.name === n.name && (o.role || '') === (n.role || '') && (o.meters ?? 0) === (n.meters ?? 0)))
      if (hit < 0) continue
      const [o] = pool.splice(hit, 1)
      n.id = o.id
      n.parts?.forEach((p, i) => { if (o.parts[i]?.kind === p.kind) p.id = o.parts[i].id })
    }
    m.tree = tree
  }

  m.was = (id) => start.find((n) => n.id === id) || null
  m.changes = () => {
    const out = [], old = new Map(start.map((n) => [n.id, n]))
    m.tree.forEach((n, i) => {
      const src = old.has(n.id) ? n.id : n.parts?.find((p) => old.has(p.id))?.id ?? n.id
      const was = old.get(src), last = i === m.tree.length - 1
      old.delete(src)
      if (!was) out.push({ id: n.id, type: 'add', text: '新增 ' + lineText(n) })
      else if (!!was.parts !== !!n.parts) out.push({ id: n.id, type: 'edit', text: lineText(was) + ' → ' + lineText(n) })
      else {
        const d = differences(was, n, !last && was !== start.at(-1))
        if (d.length) out.push({ id: n.id, type: 'edit', text: what(was) + ' ' + d.join('，') })
      }
    })
    for (const n of old.values()) out.push({ id: n.id, type: 'remove', text: '删除 ' + lineText(n) })
    const kept = m.tree.map((n) => n.id).filter((id) => start.some((o) => o.id === id))
    if (kept.join() !== start.map((n) => n.id).filter((id) => kept.includes(id)).join()) out.push({ type: 'move', text: '调整了先后顺序' })
    return out
  }
  return m
}
