import { addForm, bindAdd, openAdd, openAdjust, openRep, sheet } from './adjust.js'
import { openClosing } from './closing.js'
import { bindDrag } from './drag.js'
import { lane } from './lane.js'
import { outline, withTargets } from './lesson.js'
import { demoLink, moveList } from './move-preview.js'
import { openNarrative } from './narrative.js'
import { onKeyboard, onTouch, padHtml } from './pad.js'
import { restLabel, setHeading } from './sets.js'
import { identity, rebase, rowOf, stayAwake, tap, valid } from './stopwatch.js'
import { appendRows, moveRep } from '../lib/adjust.js'
import { aim, big, justRun, place, planned, pressKey, pulseWait, readPulse, recorded, restAfter, turnOf } from '../lib/flow.js'
import { forget, recall, remember } from '../lib/keep.js'
import { cleanRep, editRep, listChanges, removeRep, restoreRep, sessionNumber, sessionsFor, updateRepResult } from '../lib/model.js'
import { readTime } from '../lib/readtime.js'
import { bigRest, restText } from '../lib/sets.js'
import { resultText } from '../lib/stats.js'
import { formatDuration, localTime, readable } from '../lib/time.js'
import { esc, el } from './dom.js'
import { icon } from './visual.js'
import { showView, toast } from './app.js'

const HOME = { pick: null, step: null }
const HEART = { hrEnd: '即刻', hrRecover: '休息末' }
const VALUE = { time: 'timeSec', hrEnd: 'hrEnd', hrRecover: 'hrRecover' }
const FIRST_REP = { label: '400m', distanceM: 400, restSec: 90, kind: 'timed' }

/* The lesson on screen. What the coach does shows at once and is stored right behind it.
   session  what the screen shows, may be ahead of the database
   pos      what the coach chose instead of the ordinary order, see lib/flow.js
   rest     {index, endAt} while a rest counts down      watch  see ui/stopwatch.js
   typed    'index:field' → digits that are not recorded yet
   jobs     writes on their way to the database          undo   the state before the last action */
let ctx = null

const now = () => new Date()
const counted = (r) => r.change !== 'removed'
const spot = (index, field) => index + ':' + field
const from = (key) => { const [i, field] = key.split(':'); return { index: Number(i), field } }
const running = (o) => o.watch?.phase === 'run' ? rowOf(o.watch) : -1
const turn = (o) => turnOf(o.session.reps, running(o))
const target = (o) => aim(o.session.reps, o.pos, running(o))
const digits = (o, a = target(o)) => a ? o.typed.get(spot(a.index, a.field)) || '' : ''
const bigNow = (o) => big(o.session.reps, o.pos, { typed: target(o)?.field === 'time' && !!digits(o), running: running(o) })
const pauseText = (reps, i) => reps.slice(i + 1).some(counted) ? restLabel(reps, i) : ''
const heartRep = (o) => { const i = o.pos.pick ?? justRun(o.session.reps); return i < 0 ? turn(o) : i }

function withText(map, key, text) {
  const next = new Map(map)
  if (text) next.set(key, text)
  else next.delete(key)
  return next
}

// ---------- 上次 / 最好 ----------
function refs(o, i) {
  const r = o.session.reps[i], key = [r.origin, r.label, r.distanceM].join()
  if (!o.refs.has(key)) {
    // A rep changed today has nothing to do with the time of the planned one.
    const list = r.origin == null ? [] : o.history.map((s) => s.reps.find((x) => x.origin === r.origin && x.change === null))
      .filter((x) => x?.timeSec != null && x.label === r.label && x.distanceM === r.distanceM).map((x) => x.timeSec)
    o.refs.set(key, { last: list.at(-1) ?? null, best: list.length ? Math.min(...list) : null })
  }
  return o.refs.get(key)
}

function expected(o, i) {
  const { reps } = o.session, r = reps[i]
  return refs(o, i).last ?? reps.findLast((x) => x.timeSec != null && x.label === r.label && x.distanceM === r.distanceM)?.timeSec ?? null
}

// The time in the digits, or null. "1:18." is on its way to 1:18.2.
function reading(o, i, text) {
  const r = o.session.reps[i]
  return readTime(text.replace(/[:.]$/, ''), { distanceM: r.distanceM, refSec: expected(o, i) ?? (r.distanceM ? null : planned(r.label)) })
}

// ---------- one door for every change ----------
/* Shows the change, keeps the marks and stores the lesson behind it.
   said   what happened, shown beside 撤回      digits  [[key, text]] go back to the pad when storing fails
   stored the caller has written it already */
function change(o, next, { pos = o.pos, rest = o.rest, watch = o.watch, typed = o.typed, said = '', digits = [], fresh = -1, stored = false } = {}) {
  const was = { session: o.session, pos: o.pos, rest: o.rest, watch: o.watch, typed: o.typed }
  const job = { was, rest, watch, digits }
  Object.assign(o, { session: next, pos, rest, watch, typed, fresh, over: 0, trouble: '', undo: said ? { was, said, start: said === '出发' } : null })
  if (next !== was.session && !stored) store(o, job)
  keepMarks(o)
  draw(o)
}

async function store(o, job) {
  o.jobs.add(job)
  try { await o.state.db.revise('sessions', job.was.session, o.session) } catch (err) { o.failed.push({ ...job, err }) }
  o.jobs.delete(job)
  if (o.jobs.size) return
  if (o.failed.length) await recover(o)
  // The lesson may have been opened again meanwhile. That page looks after its own digits.
  else if (!ctx || ctx === o || ctx.session.id !== o.session.id) keepTyped(o)
}
const settled = async (o) => { while (o.jobs.size) await new Promise((done) => setTimeout(done, 20)) }

// Nothing was stored: back to how it was before the touch, with the digits on the pad again.
async function recover(o) {
  const failed = o.failed.splice(0), { was, err } = failed[0]
  const session = await o.state.db.get('sessions', o.session.id).catch(() => was.session)
  const here = ctx?.session.id === o.session.id ? ctx : o
  if (!session || session.status !== 'active') {
    toast('这节课已经在别处结束')
    if (here === ctx) await showView('record')
    return
  }
  const single = failed.length === 1 && here === o
  const typed = new Map([...(here === o ? was.typed : []), ...failed.flatMap((f) => f.digits), ...here.typed])
  const watch = single && o.watch === failed[0].watch ? was.watch : here.watch
  const rest = single && o.rest === failed[0].rest ? was.rest : here.rest
  Object.assign(here, {
    session, typed, pos: here === o ? was.pos : here.pos, undo: null, over: 0,
    watch: valid(session, watch) ? watch : null,
    rest: rest && restAfter(session.reps, rest.index) ? rest : null,
    trouble: '刚才没存上，请再试一次'
  })
  keepMarks(here)
  draw(here)
  toast(`${here === ctx ? '' : o.student.name + '：'}没存上，数字还在。${err.message}`)
}

// ---------- marks that outlive the page ----------
function keepTyped(o) {
  const all = new Map([...[...o.jobs].flatMap((job) => job.digits), ...o.typed])
  const list = [...all].map(([key, text]) => ({ row: identity(o.session, from(key).index), field: from(key).field, text }))
  remember('typed', o.session.id, list.length ? { ...o.pos, list } : null)
}
function keepMarks(o) {
  remember('rest', o.session.id, o.rest)
  remember('watch', o.session.id, o.watch)
  keepTyped(o)
}

function loadMarks(o) {
  const { id, reps } = o.session, rest = recall('rest', id), watch = recall('watch', id), typed = recall('typed', id)
  if (rest?.endAt > Date.now() && restAfter(reps, rest.index)) o.rest = { index: rest.index, endAt: rest.endAt }
  if (valid(o.session, watch)) o.watch = watch
  for (const { row, field, text } of Array.isArray(typed?.list) ? typed.list : []) {
    const index = rowOf({ row })
    if (!reps[index] || row !== identity(o.session, index) || !VALUE[field] || typeof text !== 'string') continue
    // The page may have closed after the value was stored and before the digits were dropped.
    const stored = reps[index][VALUE[field]]
    if (stored == null || stored !== (field === 'time' ? reading(o, index, text)?.sec : Number(text))) o.typed.set(spot(index, field), text.slice(0, 12))
  }
  const pos = { pick: reps[typed?.pick] ? typed.pick : null, step: HEART[typed?.step] ? typed.step : null }
  const a = aim(reps, pos, running(o))
  if (a && o.typed.has(spot(a.index, a.field))) o.pos = pos
  else if (o.hr && o.rest) o.pos = recorded(reps, { index: o.rest.index, field: 'time' }, { hr: true, fresh: true })
}

// ---------- recording ----------
function press(key) {
  const o = ctx, a = o && target(o)
  if (!a) return
  const { reps } = o.session, id = spot(a.index, a.field), again = o.again === id && /^\d$/.test(key), old = again ? '' : o.typed.get(id) || '', value = reps[a.index][VALUE[a.field]]
  clearTimeout(o.soon)
  o.trouble = o.again = ''
  // Digits on the pad: the next tap on the big button is meant.
  o.quiet = 0
  if (a.field !== 'time' && !o.pos.pick && key !== 'del' && laterTime(o, id, old + key)) return
  // ⌫ on a recorded value takes it back to the pad.
  const text = key === 'del' && !old && value != null ? String(a.field === 'time' ? formatDuration(value) : value).slice(0, -1) : pressKey(old, key, a.field)
  o.typed = withText(o.typed, id, text)
  keepTyped(o)
  draw(o)
  if (a.field !== 'time' && readPulse(text).bpm) o.soon = setTimeout(() => pulse(o), 700)
}

// The coach skipped the heart rate and typed the next time: 782 is no pulse.
function laterTime(o, id, text) {
  const i = turn(o), r = o.session.reps[i]
  if (r?.kind !== 'timed' || !readPulse(text).bad || !/^\d/.test(text)) return false
  if (!/[:.]/.test(text) && (reading(o, i, text)?.odd ?? true)) return false
  o.typed = withText(withText(o.typed, id, ''), spot(i, 'time'), text)
  o.pos = HOME
  keepTyped(o)
  draw(o)
  return true
}

function record(o) {
  const a = target(o), text = digits(o, a), id = spot(a.index, 'time'), read = reading(o, a.index, text)
  if (!read) {
    o.trouble = '读不出这个时间'
    draw(o)
    return toast('用时格式如 782 或 1:18.2')
  }
  const before = o.session.reps[a.index].timeSec, fresh = before == null
  const next = updateRepResult(o.session, a.index, { timeSec: read.sec, done: true }, now())
  // Correcting the last time keeps its interval running.
  const watch = o.watch?.phase === 'rest' && o.watch.prev === a.index && !fresh ? { ...o.watch, time: read.sec } : o.watch
  const rest = fresh ? restFor(o, next, a.index) : o.rest
  o.quiet = Date.now() + 400
  change(o, next, {
    watch: valid(next, watch) ? watch : null, rest,
    pos: recorded(next.reps, a, { hr: o.hr && (running(o) < 0 || running(o) === a.index), fresh }),
    typed: withText(o.typed, id, ''), digits: [[id, text]], fresh: a.index,
    said: `${place(next.reps, a.index)} ${formatDuration(read.sec)}${read.odd ? '（差得有点多）' : ''}`
  })
}

// A heart rate has only one reading, so it is stored without a button.
function pulse(o) {
  clearTimeout(o.soon)
  const a = target(o), text = digits(o, a), { bpm } = readPulse(text)
  if (!a || a.field === 'time' || !bpm) return
  const id = spot(a.index, a.field), next = updateRepResult(o.session, a.index, { [a.field]: bpm }, now())
  change(o, next, {
    pos: recorded(next.reps, a, { hr: o.hr && running(o) < 0 }), typed: withText(o.typed, id, ''), digits: [[id, text]], fresh: a.index,
    said: `${place(next.reps, a.index)}${HEART[a.field]} ${bpm}`
  })
}

function complete(o, index) {
  const next = updateRepResult(o.session, index, { done: true }, now())
  change(o, next, { pos: HOME, watch: valid(next, o.watch) ? o.watch : null, rest: restFor(o, next, index), fresh: index, said: place(next.reps, index) + '完成' })
}

// The rest after a new result. A rep filled in later leaves the present rest alone.
function restFor(o, next, index, at = Date.now()) {
  if (index < turn(o)) return o.rest
  const sec = restAfter(next.reps, index)
  o.free = at
  // A second tap on the button must not start or finish the next rep.
  o.quiet = Date.now() + 400
  return sec ? { index, endAt: at + sec * 1000 } : null
}

// 出发 and 到线, at the instant the finger landed.
function clock(o, at) {
  pulse(o)
  const i = running(o), index = i < 0 ? bigNow({ ...o, typed: new Map() }).index : i
  const out = tap(o.session, o.watch, index, at)
  if (!out) return
  if (i < 0) return change(o, out.next, { watch: out.mark, pos: HOME, rest: null, said: '出发' })
  const sec = out.next.reps[i].timeSec, id = spot(i, 'time'), rest = restFor(o, out.next, i, at)
  // A start may follow at once; the stopwatch has its own rule for a second touch.
  if (out.mark) o.quiet = 0
  change(o, out.next, {
    watch: out.mark, rest, pos: recorded(out.next.reps, { index: i, field: 'time' }, { hr: o.hr, fresh: true }),
    typed: withText(o.typed, id, ''), digits: [[id, formatDuration(sec)]], fresh: i, said: `${place(out.next.reps, i)} ${formatDuration(sec)}`
  })
}

function takeBack(o) {
  clearTimeout(o.soon)
  const { was } = o.undo
  change(o, was.session === o.session ? o.session : { ...was.session, updatedAt: now().toISOString() }, {
    pos: was.pos, watch: was.watch, rest: was.rest?.endAt > Date.now() ? was.rest : null, typed: new Map([...o.typed, ...was.typed])
  })
  // The digits are back to be corrected with ⌫ or recorded again. A new digit starts a new time.
  const a = target(o)
  if (digits(o, a)) o.again = spot(a.index, a.field)
}

function cancelRun(o) {
  // A start by mistake: the rest and its interval go on as if nothing had happened.
  if (o.undo?.start && Date.now() - o.watch.at < 10000) return takeBack(o)
  if (confirm('取消本趟计时？已记录的成绩会保留。')) change(o, o.session, { watch: null })
}

// ---------- rest ----------
function restOver(o) {
  const { endAt } = o.rest, i = turn(o)
  o.rest = null
  o.free = endAt
  remember('rest', o.session.id, null)
  if (i >= 0 && Date.now() - endAt < 60000) {
    o.over = Date.now()
    toast(`休息结束，开始${place(o.session.reps, i)}`)
    navigator.vibrate?.(200)
  }
  draw(o)
}
function setRest(o, rest) {
  o.rest = rest
  o.free = Date.now()
  remember('rest', o.session.id, rest)
  draw(o)
}

function beat(o) {
  const live = o.watch || o.rest || o.over || o.pos.step
  if (live && !o.timer) o.timer = setInterval(() => ctx === o && o.root.isConnected ? second(o) : end(o), 100)
  if (!live && o.timer) o.timer = clearInterval(o.timer)
  stayAwake(!!(o.watch || o.rest))
}
function second(o) {
  const i = turn(o)
  if (o.rest?.endAt <= Date.now()) return restOver(o)
  if (o.over && Date.now() - o.over > 12000) { o.over = 0; return draw(o) }
  // Digits typed when the next runner is due are a time. Stop asking for the heart rate before that.
  if (o.pos.step && o.pos.pick == null && i >= 0 && !o.rest && o.watch?.phase !== 'rest' && !digits(o) &&
    Date.now() > o.free + 1000 * pulseWait(expected(o, i) ?? planned(o.session.reps[i].label) ?? o.session.reps[i].distanceM / 4.6)) {
    o.pos = HOME
    return draw(o)
  }
  face(o)
  stayAwake(!!(o.watch || o.rest))
}

// ---------- drawing: only what changed is written ----------
const shown = new WeakMap()
function put(node, html) {
  if (shown.get(node) === html) return false
  shown.set(node, html)
  node.innerHTML = html
  return true
}

function draw(o) {
  if (o !== ctx || !o.root.isConnected) return
  o.guidance = withTargets(o.session.reps, o.template)
  const empty = !o.session.reps.some(counted)
  o.root.classList.toggle('lv-empty', empty)
  head(o)
  if (!empty) { rep(o); face(o); hearts(o); bigButton(o) } else if (put(o.$('.lv-first'), '<h2>先加今天的内容</h2>' + addForm(o.adding()))) bindAdd(o.$('.lv-first'), o.adding())
  list(o)
  beat(o)
}

function head(o) {
  const { reps } = o.session, all = reps.filter(counted), sets = all.some((r) => r.setNo)
  put(o.$('.lv-lane'), lane(reps, { current: turn(o), progress: true }))
  put(o.$('.lv-count'), `<b>${all.filter((r) => r.done).length}</b> / ${all.length} ${sets ? '趟' : '组'}`)
}

function rep(o) {
  const { reps } = o.session, { pick } = o.pos, i = pick ?? (turn(o) < 0 ? justRun(reps) : turn(o)), r = reps[i], { last, best } = refs(o, i)
  const value = r.kind === 'check' ? r.done && '已完成' : r.timeSec != null && '已记 ' + formatDuration(r.timeSec), goal = o.guidance[i]?.target
  const cue = o.session.cue || o.template?.design?.description || ''
  const facts = [last && `上次 <b>${formatDuration(last)}</b>`, best && `最好 <b>${formatDuration(best)}</b>`, goal && `目标 <b>${esc(goal)}</b>`].filter(Boolean)
  o.$('.lv-now').dataset.picked = pick != null
  o.$('.lv-rep').dataset.demoList = moveList(reps)
  put(o.$('.lv-rep'), `<div class="lv-what"><h2>${esc(readable(r.label))}</h2><p><span>${place(reps, i)}</span>${value || pauseText(reps, i) ? ` · <span>${esc(value || pauseText(reps, i))}</span>` : ''}</p></div>
    <div class="lv-tools">${demoLink(r, '动作演示')}${pick != null ? `<button type="button" class="btn small" data-do="back">${icon('back')} 返回</button>` : ''}
      <button type="button" class="btn small" data-do="edit" aria-label="改内容">${icon('note')} <span>改内容</span></button></div>
    ${facts.length ? `<p class="lv-facts">${facts.join('<i></i>')}</p>` : ''}${cue ? `<button type="button" class="lv-cue" data-do="outline">${esc(cue)}</button>` : ''}`)
}

const mmss = (sec) => (sec >= 3600 ? Math.floor(sec / 3600) + ':' + String(Math.floor(sec / 60) % 60).padStart(2, '0') : Math.floor(sec / 60)) + ':' + String(Math.floor(sec) % 60).padStart(2, '0')
const tenths = (ms) => mmss(ms / 1000) + '.' + Math.floor(ms / 100) % 10

// What the big digits say. Typed digits come first, then the stopwatch, the rest, and what is recorded.
function faceOf(o) {
  const { reps } = o.session, a = target(o), text = digits(o, a), run = running(o), i = turn(o), name = a && place(reps, a.index)
  const undo = o.undo ? `<button type="button" data-do="undo"><span>${esc(o.undo.said)}</span><b>撤回</b></button>` : ''
  if (text && a.field === 'time') {
    const read = reading(o, a.index, text), stop = run >= 0 ? `<button type="button" data-stop><b>到线</b> ${tenths(Date.now() - o.watch.at)}</button>` : ''
    if (!read) return { phase: 'typed', bad: true, cap: name + '用时', num: text, top: stop, foot: '读不出这个时间，格式如 782 或 1:18.2' }
    return { phase: 'typed', bad: read.odd, cap: name + '用时', num: formatDuration(read.sec), top: stop, foot: read.odd ? '和这个距离差得有点多，请核对' : o.trouble || (text === formatDuration(read.sec) ? '' : '打的是 ' + text) }
  }
  if (text) {
    const { bad, bpm } = readPulse(text)
    return { phase: 'pulse', bad, cap: name + HEART[a.field] + '心率', num: text, top: '', foot: bad ? '心率填 30–240' : bpm ? '停一下就自动记好' : '' }
  }
  if (run >= 0) return { phase: 'run', cap: place(reps, run) + '正在计时', num: tenths(Date.now() - o.watch.at), top: '<button type="button" data-do="cancel"><b>取消计时</b></button>', foot: '' }
  const hint = a && a.field !== 'time' ? `可以打${name}的${HEART[a.field]}心率` : a && o.pos.pick != null && reps[a.index].timeSec != null ? `打新的数字就改${name}的用时` : ''
  if (o.rest) {
    const { index } = o.rest, away = o.pos.pick != null
    return { phase: 'rest', cap: bigRest(reps, index) ? '大组间歇' : reps[index].setNo ? '组内间歇' : place(reps, index) + '后休息', num: mmss(Math.max(0, Math.ceil((o.rest.endAt - Date.now()) / 1000))), top: away ? '' : undo, foot: hint,
      side: away ? '' : '<button type="button" class="btn" data-do="longer">＋30 秒</button><button type="button" class="btn" data-do="skip">跳过</button>' }
  }
  if (o.watch) return { phase: o.over ? 'over' : 'gap', cap: o.over ? '休息结束，该' + place(reps, i) + '了' : '实际间歇', num: mmss((Date.now() - o.watch.at) / 1000), top: undo, foot: hint || '点「出发」时记下这次间歇' }
  if (o.over) return { phase: 'over', cap: '休息结束', num: '开始' + place(reps, i).replace('大组第', '大组\n第'), top: undo, foot: hint }
  if (hint) return { phase: 'pulse', cap: name + HEART[a.field] + '心率', num: '– –', empty: true, top: undo, foot: '不记心率就直接「出发」' }
  const r = reps[o.pos.pick ?? i]
  if (!r) return { phase: 'done', cap: '全部完成', num: resultText(o.session).replace(/^平均 /, ''), top: undo, foot: /^平均/.test(resultText(o.session)) ? '平均用时。心率、备注还可以点右边补' : '心率、备注还可以点清单补' }
  if (r.change === 'removed') return { phase: 'ready', cap: '本课不跑', num: '–', empty: true, top: undo, foot: '要跑就点「改内容」恢复' }
  if (o.pos.pick != null && (r.done || r.timeSec != null)) return { phase: 'saved', cap: '已经记下', num: r.kind === 'check' ? '完成' : formatDuration(r.timeSec), top: '<button type="button" data-do="clear"><b>清除成绩</b></button>', foot: r.kind === 'check' ? '' : '直接打新的数字就能改' }
  if (r.kind === 'check') {
    const at = o.pos.pick ?? i, alike = reps.map((x, j) => ({ x, j })).filter(({ x }) => counted(x) && x.label === r.label && x.setNo === r.setNo)
    return { phase: 'check', cap: '这个动作', num: `${alike.findIndex(({ j }) => j === at) + 1} / ${alike.length}`, top: undo, foot: '做完点「完成」' }
  }
  return { phase: 'ready', cap: name + '用时', num: '0:00.0', empty: true, top: undo, foot: '打秒表上的数字，或点「出发」用屏幕计时' }
}

function face(o) {
  if (o.root.classList.contains('lv-empty')) return
  const f = faceOf(o), now = o.$('.lv-now')
  now.dataset.phase = f.phase
  o.$('.lv-face').classList.toggle('lv-bad', !!f.bad)
  o.$('.lv-num').classList.toggle('lv-pale', !!f.empty)
  put(o.$('.lv-cap'), esc(f.cap))
  put(o.$('.lv-top'), f.top)
  if (put(o.$('.lv-num'), esc(f.num))) o.$('.lv-num').style.setProperty('--n', Math.max(4, ...f.num.split('\n').map((x) => [...x].reduce((n, c) => n + (c > '⺀' ? 1.75 : /[:. ]/.test(c) ? 0.5 : 1), 0))))
  put(o.$('.lv-side'), f.side || '')
  put(o.$('.lv-foot'), esc(f.foot))
}

function hearts(o) {
  const { reps } = o.session, i = heartRep(o), box = o.$('.lv-hr'), a = target(o)
  box.hidden = reps[i]?.kind !== 'timed' || !counted(reps[i])
  if (box.hidden) return
  put(box, `<button type="button" role="switch" aria-checked="${o.hr}" data-do="hr">${icon('heart')}<span>记心率</span></button>
    <span class="lv-of">${place(reps, i)}</span>${Object.entries(HEART).map(([field, name]) => {
    const text = o.typed.get(spot(i, field)), on = a?.index === i && a.field === field
    return `<button type="button" class="lv-cell" data-step="${field}" aria-pressed="${on}"><small>${name}</small><b>${esc(text || reps[i][field] || '–')}</b></button>`
  }).join('')}`)
}

function bigButton(o) {
  const { reps } = o.session, { act, index } = bigNow(o), r = reps[index], b = o.$('.lv-go')
  const what = r && place(reps, index) + ' ' + readable(r.label), read = act === 'save' && reading(o, index, digits(o))
  const [word, more] = {
    save: ['记下', index >= 0 && place(reps, index) + (read ? ' ' + formatDuration(read.sec) : '')], go: ['出发', what], stop: ['到线', what], check: ['完成', what],
    finish: ['下课', '这节课都练完了'], none: ['', '']
  }[act]
  b.dataset.act = act
  put(b, `<b>${word}</b><small>${esc(more)}</small>`)
  o.$('.lv-now').dataset.pad = !!target(o)
}

function row(o, r, i) {
  const { reps } = o.session, gone = !counted(r), a = target(o), { last } = refs(o, i)
  const waiting = Object.keys(VALUE).map((f) => o.typed.get(spot(i, f))).find(Boolean)
  const head = r.exerciseType && r.exerciseType !== reps[i - 1]?.exerciseType ? `<div class="set-heading">${esc(r.exerciseType)}</div>` : setHeading(reps, i, true)
  const tag = r.change && o.session.templateId ? { modified: '改动', added: '新增', removed: '本课不跑' }[r.change] : ''
  const old = r.change === 'modified' && r.original ? r.original.label !== r.label ? '原 ' + readable(r.original.label) : r.original.restSec !== r.restSec ? '原休' + restText(r.original.restSec) : '' : ''
  const now = i === turn(o), picked = i === o.pos.pick
  const result = gone ? '' : waiting && !(a?.index === i) ? `<em class="lv-wait">未记 ${esc(waiting)}</em>` : r.timeSec != null ? `<b>${formatDuration(r.timeSec)}</b>` : r.done ? `<b>${icon('check')}<span>完成</span></b>` : last ? `<small>上次 ${formatDuration(last)}</small>` : ''
  return `${head}<div class="lv-line">${o.session.templateId ? '' : `<button type="button" class="lv-grip" data-grip="${i}" aria-label="第 ${i + 1} 行，按住拖动排序，或用上下方向键">⠿</button>`}
    <button type="button" class="lv-row${gone ? ' lv-gone' : ''}${r.done ? ' lv-done' : ''}" data-row="${i}"${now ? ' aria-current="step"' : ''}${picked ? ' aria-pressed="true"' : ''}>
      <span class="lv-no">${i + 1}</span><span class="lv-title"><b>${esc(readable(r.label))}</b><small>${esc(gone ? '' : pauseText(reps, i))}</small>${tag ? `<em class="lv-tag" data-tag="${r.change}">${tag}</em>` : ''}${old ? `<small>${esc(old)}</small>` : ''}${r.note ? `<small class="lv-note">${esc(r.note)}</small>` : ''}</span>
      <span class="lv-time">${result}</span><span class="lv-bpm">${r.hrEnd || r.hrRecover ? `${r.hrEnd || '–'}<small>/${r.hrRecover || '–'}</small>` : ''}</span></button></div>`
}

function list(o) {
  const { reps } = o.session, ol = o.$('.lv-list ol'), here = o.pos.pick ?? turn(o)
  while (ol.children.length > reps.length) ol.lastElementChild.remove()
  while (ol.children.length < reps.length) ol.append(document.createElement('li'))
  reps.forEach((r, i) => {
    const li = ol.children[i], held = li.contains(document.activeElement) && document.activeElement.className.split(' ')[0]
    if (put(li, row(o, r, i)) && held) li.querySelector('.' + held)?.focus({ preventScroll: true })
    li.classList.toggle('lv-new', i === o.fresh)
  })
  const last = reps.findLast(counted)
  put(o.$('.lv-more'), `<button type="button" class="btn" data-do="again">${icon('plus')} 再加一组${last ? ' ' + esc(readable(last.label)) : ''}</button><button type="button" class="btn" data-do="add">加内容</button>`)
  if (here === o.here) return
  const box = o.$('.lv-scroll'), li = ol.children[here], first = o.here === undefined
  o.here = here
  if (!li) return void (here < 0 && box.scrollTo({ top: box.scrollHeight }))
  const top = li.offsetTop, end = top + li.offsetHeight
  // Keep the last results in sight above the current rep.
  if (first || top < box.scrollTop + 60 || end > box.scrollTop + box.clientHeight - 60) box.scrollTo({ top: Math.max(0, top - Math.min(box.clientHeight * 0.35, 220)), behavior: first || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}

// ---------- changing the lesson itself (never its plan) ----------
function unrecorded(o) {
  pulse(o)
  const [key] = o.typed.keys()
  if (!key) return false
  const { index, field } = from(key)
  o.pos = { pick: index === turn(o) ? null : index, step: field === 'time' ? null : field }
  draw(o)
  toast(`${place(o.session.reps, index)}的 ${o.typed.get(key)} 还没记下，先记下或删掉`)
  return true
}

// Marks and digits follow their rep.
function reshape(o, next, indexOf, said, more = {}) {
  const typed = new Map([...o.typed].map(([key, text]) => [spot(indexOf(from(key).index), from(key).field), text]).filter(([key]) => next.reps[from(key).index]?.change !== 'removed' && from(key).index >= 0))
  const rest = o.rest && { ...o.rest, index: indexOf(o.rest.index) }
  change(o, next, { pos: HOME, typed, watch: rebase(next, o.watch, indexOf), rest: rest && restAfter(next.reps, rest.index) ? rest : null, said, ...more })
}
// For sheets: they stay open with everything in them until the lesson is stored.
async function commit(o, base, next, indexOf, said) {
  if (ctx !== o || !o.root.isConnected || base !== o.session) throw new Error('本课已变化，请关闭后重新打开')
  await o.state.db.revise('sessions', base, next)
  reshape(o, next, indexOf, said, { stored: true })
}
const same = (i) => i

function add(o, rows, note = '', title = '') {
  const base = o.session, next = appendRows(base, rows, now())
  // Notes and the name of a lesson without a plan end up in the plan it becomes.
  if (!base.templateId && note) next.blankNotes = [...(base.blankNotes || []), note]
  if (!base.templateId && title && !base.blankTitle && !base.reps.length) next.blankTitle = title
  return commit(o, base, next, same, `已加 ${rows.length} 组`)
}

function edit(o, index) {
  pulse(o)
  const { reps } = o.session, r = reps[index], name = place(reps, index), free = !o.session.templateId
  const recordedNow = r.done || r.timeSec != null || r.hrEnd != null || r.hrRecover != null || !!r.note || Object.keys(VALUE).some((f) => o.typed.has(spot(index, f)))
  openRep(o.container, {
    rep: r, name, free, first: index === 0, last: index === reps.length - 1,
    note: (note) => change(o, updateRepResult(o.session, index, { note }, now())),
    save: (patch) => commit(o, o.session, editRep(o.session, index, patch, now()), same, name + '已改'),
    restore: () => commit(o, o.session, restoreRep(o.session, index, now()), same, name + '已恢复'),
    clear: () => clearRep(o, index),
    move: (dir) => move(o, index, index + dir),
    remove: () => {
      const lost = r.origin === null ? '这一组是本课新加的，成绩会一起删除。' : '已填的成绩会保留，但不计入本课。'
      if (recordedNow && !confirm(`第${index + 1}组已经有记录。${lost}确定本课不跑这一组？`)) return false
      return commit(o, o.session, removeRep(o.session, index, now()), (i) => r.origin !== null ? i : i === index ? -1 : i > index ? i - 1 : i, name + (free ? '已去掉' : '本课不跑'))
    }
  })
}

function clearRep(o, index) {
  const next = updateRepResult(o.session, index, { timeSec: null, done: false }, now())
  change(o, next, { pos: HOME, watch: valid(next, o.watch) ? o.watch : null, rest: o.rest?.index === index ? null : o.rest, typed: withText(o.typed, spot(index, 'time'), ''), said: `${place(next.reps, index)}已清除` })
}

function move(o, at, to) {
  const out = moveRep(o.session, at, to, now())
  if (out) reshape(o, out.next, out.indexOf, '已换位置', { watch: null })
}

function adjust(o) {
  if (unrecorded(o)) return
  const base = o.session
  openAdjust({ session: base, rows: o.guidance, running: running(o), accept: ({ next, indexOf }) => commit(o, base, next, indexOf, '已调整，原计划保留') })
}

async function tell(o) {
  if (unrecorded(o)) return
  await settled(o)
  if (ctx !== o || !o.root.isConnected) return
  openNarrative({ state: o.state, student: o.student, session: o.session, onFill: (next) => {
    if (ctx !== o || !o.root.isConnected) return
    change(o, next, { pos: HOME, watch: null, rest: null, stored: true })
  } })
}

// ---------- 更多 ----------
function more(o) {
  const n = o.session.templateId ? listChanges(o.session).length : 0
  const item = (act, pic, name, note = '') => `<button type="button" data-more="${act}">${icon(pic)}<span><b>${name}</b><small>${note}</small></span></button>`
  const d = sheet(o.container, '更多', `<div class="lv-menu">
    ${item('adjust', 'settings', '调整本课', '一次改完剩下的组，写今天的要求')}${item('add', 'plus', '加内容', '再加几组、力量训练、用编辑页编排')}
    ${item('tell', 'note', '文字录入', '把一堂课的成绩写成一段话填进来')}${item('outline', 'record', '看整堂内容', '强度、要求和动作演示')}
    ${n ? item('changes', 'compare', '与原计划的差异', n + ' 处，只标在这节课上') : ''}
    <button type="button" role="switch" aria-checked="${o.hr}" data-more="hr">${icon('heart')}<span><b>记心率</b><small>记完用时接着打即刻和休息末心率</small></span></button>
    ${item('discard', 'trash', '放弃本课', '不保存，已填的数据会删除')}</div>`)
  d.addEventListener('click', (e) => {
    const act = e.target.closest('[data-more]')?.dataset.more
    if (!act) return
    d.close()
    ;({ adjust, tell, add: addMore, outline: showOutline, changes: showChanges, hr: toggleHeart, discard })[act](o)
  })
}

function showOutline(o) {
  const { template, session: s } = o, text = (title, body) => body ? `<div class="lv-text"><h3>${title}</h3><p>${body}</p></div>` : ''
  sheet(o.container, '整堂内容', text('本次要求', esc(s.cue)) + outline(o.guidance) + text('这节课的安排', esc(template?.design?.description)) + text('原计划', esc(template?.courseSet)) + text('训练要求', (s.blankNotes || []).map(esc).join('<br>')))
}
function showChanges(o) {
  sheet(o.container, '与原计划的差异', `<ul class="lines">${listChanges(o.session).map((c) => `<li>${esc(readable(c))}</li>`).join('')}</ul><p class="muted">只标在这节课上，计划本身没有变。</p>`)
}
function addMore(o) {
  if (o.session.reps.some(counted)) openAdd(o.container, o.adding())
}

function toggleHeart(o) {
  pulse(o)
  o.hr = !o.hr
  try { localStorage.setItem('coach-log:hr', o.hr ? '1' : '0') } catch { /* asked again next time */ }
  const { reps } = o.session, index = justRun(reps)
  o.pos = !o.hr ? { ...o.pos, step: null } : o.pos.pick == null && index >= 0 && (o.rest || o.watch?.phase === 'rest') ? recorded(reps, { index, field: 'time' }, { hr: true, fresh: true }) : o.pos
  draw(o)
}

async function discard(o) {
  if (!confirm('放弃本课？已填的数据会删除。')) return
  await settled(o)
  try { await o.state.db.delete('sessions', o.session.id) } catch (err) { return toast('没有删除成功。' + err.message) }
  end(o)
  forget(o.session.id)
  await showView('record')
}

async function finish(o) {
  if (unrecorded(o)) return
  if (running(o) >= 0 && !confirm(`${place(o.session.reps, running(o))}还在计时。现在下课，这一趟不会记下。`)) return
  await settled(o)
  if (ctx !== o || !o.root.isConnected) return
  openClosing({
    state: o.state, session: o.session, template: o.template,
    save: async (next) => {
      await o.state.db.revise('sessions', o.session, next)
      change(o, next, { watch: valid(next, o.watch) ? o.watch : null, stored: true })
    },
    back: () => draw(o),
    done: async (session) => {
      end(o)
      forget(session.id)
      toast('本课已保存')
      await showView('compare', { templateId: session.templateId, sessionId: session.id })
    }
  })
}

// ---------- touch ----------
// The finger decides, not the moment the page gets round to it.
const instant = (e) => { const late = performance.now() - e.timeStamp; return Math.round(Date.now() - (late > 0 && late < 1000 ? late : 0)) }

function act(o, name, at) {
  if (name === 'save') record(o)
  else if (name === 'check') complete(o, bigNow(o).index)
  else if (name === 'finish') finish(o)
  else if (name === 'go' || name === 'stop') clock(o, at)
}

function bindBig(o) {
  const wanted = (b) => b.dataset.stop != null ? 'stop' : bigNow(o).act
  let armed = null
  o.root.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.lv-go,[data-stop]')
    if (!b || e.button > 0) return
    // A second tap on 记下 must not start the stopwatch, and one on 完成 not finish two sets.
    const press = armed = { name: Date.now() < o.quiet ? '' : wanted(b) }
    addEventListener('pointerup', () => setTimeout(() => { if (armed === press) armed = null }, 400), { once: true })
    if (press.name !== 'go' && press.name !== 'stop') return
    act(o, press.name, instant(e))
    press.name = ''
  })
  o.root.addEventListener('click', (e) => {
    const b = e.target.closest('.lv-go,[data-stop]')
    if (!b) return
    const press = armed, name = wanted(b)
    armed = null
    if (!press || press.name === name) act(o, name, Date.now())
  })
}

const DO = {
  more, finish, adjust, outline: showOutline, add: addMore, hr: toggleHeart, undo: takeBack, cancel: cancelRun,
  edit: (o) => edit(o, o.pos.pick ?? (turn(o) < 0 ? justRun(o.session.reps) : turn(o))),
  back: (o) => { pulse(o); o.pos = HOME; draw(o) },
  clear: (o) => clearRep(o, o.pos.pick),
  skip: (o) => setRest(o, null),
  longer: (o) => setRest(o, { ...o.rest, endAt: o.rest.endAt + 30000 }),
  again: (o) => add(o, [cleanRep(o.session.reps.findLast(counted) || FIRST_REP)]).catch((err) => toast(err.message))
}

function bind(o) {
  bindBig(o)
  onTouch(o.root, '[data-key]', (b) => press(b.dataset.key))
  o.root.addEventListener('click', (e) => {
    const b = e.target.closest('button'), a = b?.dataset
    if (!b) return
    // After a finger the Return key belongs to the lesson again, not to this button.
    if (e.detail) b.blur()
    if (a.do) return DO[a.do](o)
    if (a.step) {
      pulse(o)
      const i = heartRep(o)
      o.pos = { pick: o.pos.pick ?? (i === justRun(o.session.reps) ? null : i), step: b.getAttribute('aria-pressed') === 'true' ? null : a.step }
      o.free = Date.now()
      return draw(o)
    }
    if (a.row) {
      pulse(o)
      const i = Number(a.row)
      o.pos = i === turn(o) ? HOME : { pick: i, step: null }
      keepTyped(o)
      draw(o)
    }
  })
  onKeyboard((key, e) => {
    if (ctx !== o || !o.root.isConnected) return false
    if (key === 'escape') { DO.back(o); return true }
    if (key !== 'enter') { press(key); return true }
    // Return on a button the coach tabbed to belongs to that button.
    if (!digits(o) && e.target.closest?.('button,a,summary')) return false
    if (digits(o) && target(o).field !== 'time') pulse(o)
    else if (Date.now() >= o.quiet) act(o, bigNow(o).act, instant(e))
    return true
  }, o.off.signal)
  const index = (node) => Number(node.dataset.grip ?? node.querySelector('[data-row]').dataset.row)
  bindDrag(o.root, '.lv-grip', {
    label: (grip) => grip.closest('li').querySelector('.lv-title b').textContent + ' · 第 ' + (index(grip) + 1) + ' 行',
    target: (under, grip) => { const li = under.closest('.lv-list li'); return li && !li.contains(grip) ? li : null },
    drop: (grip, li) => move(o, index(grip), index(li))
  })
  o.root.addEventListener('keydown', (e) => {
    if (!e.target.matches('.lv-grip') || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const at = index(e.target), to = at + (e.key === 'ArrowUp' ? -1 : 1)
    move(o, at, to)
    o.root.querySelector(`[data-grip="${to}"]`)?.focus()
  })
  // Locking the iPad ends the pause after a heart rate; coming back shows the right time at once.
  document.addEventListener('visibilitychange', () => { if (ctx === o) document.hidden ? pulse(o) : draw(o) }, { signal: o.off.signal })
  window.addEventListener('pagehide', () => { if (ctx === o) pulse(o) }, { signal: o.off.signal })
}

const page = (o) => {
  const { session: s, template, student } = o, name = template ? template.name : s.blankTitle || '新的一课'
  return `<section class="live lv" aria-label="上课">
    <header class="lv-head">
      <button type="button" class="lv-name" data-do="outline"><b>${esc(name)}</b><small><i>${esc(student.name)}</i> ${template ? `第 ${o.number} 次` : '练完再起名'} · ${esc(localTime(new Date(s.startedAt)))} 开始</small></button>
      <span class="lv-lane"></span><span class="lv-count num"></span>
      <button type="button" class="btn" data-do="more">${icon('more')} 更多</button><button type="button" class="btn" data-do="finish">下课</button>
    </header>
    <section class="lv-now" aria-label="当前组">
      <div class="lv-rep"></div>
      <div class="lv-face"><div class="lv-cap"></div><div class="lv-top"></div><div class="lv-num num" role="timer"></div><div class="lv-side"></div><div class="lv-foot"></div></div>
      <div class="lv-hr"></div>
      <button type="button" class="btn primary lv-go"></button>
      ${padHtml()}
    </section>
    <section class="lv-first"></section>
    <section class="lv-list" aria-label="整节课"><div class="lv-scroll"><ol></ol><div class="lv-more"></div></div></section>
  </section>`
}

// session: the lesson in progress of this student
export async function renderLive(container, state, student, session) {
  const template = session.templateId ? await state.db.get('templates', session.templateId) : null
  const all = await state.db.sessionsByStudent(student.id)
  if (!container.isConnected) return
  const o = {
    container, state, student, session, template, pos: HOME, rest: null, watch: null, typed: new Map(), refs: new Map(), jobs: new Set(), failed: [],
    undo: null, fresh: -1, over: 0, free: Date.now(), quiet: 0, trouble: '', again: '', timer: 0, soon: 0, hr: false, off: new AbortController(),
    history: template ? sessionsFor(all, student.id, template.id) : [], number: template ? sessionNumber(all, session) : null
  }
  try { o.hr = localStorage.getItem('coach-log:hr') === '1' } catch { /* off */ }
  o.root = el(page(o))
  o.$ = (q) => o.root.querySelector(q)
  o.adding = () => ({ session: o.session, host: container, add: (...rows) => add(o, ...rows) })
  loadMarks(o)
  container.replaceChildren(o.root)
  ctx = o
  bind(o)
  draw(o)
  if (target(o)?.field !== 'time' && digits(o)) pulse(o)
}

function end(o) {
  clearInterval(o.timer)
  clearTimeout(o.soon)
  o.off.abort()
  if (ctx !== o) return
  ctx = null
  stayAwake(false)
}

// Another page is about to be shown. Marks stay, so the lesson can go on later.
export function leaveLive() {
  if (!ctx) return
  pulse(ctx)
  end(ctx)
}
