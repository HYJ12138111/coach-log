import { formatDuration } from './time.js'
import { sessionsFor } from './model.js'
import { comparable, actualTimes } from './stats.js'
import { validLaps } from './splits.js'

const sum = (xs) => xs.reduce((a, b) => a + b, 0)
const mean = (xs) => sum(xs) / xs.length
const round = (n, unit = 10) => Math.round(n * unit) / unit
const times = (reps) => reps.map((r) => r.timeSec)
const kept = (r) => r.change !== 'removed'
const planned = (r) => r.original || r
// The year only when it is another one.
export const dayName = (s, now = s) => (s.date.slice(0, 4) === now.date.slice(0, 4) ? s.date.slice(5) : s.date).replaceAll('-', '/')

export const distanceName = (m) => m % 1000 && m < 10000 ? `${m} 米` : `${m / 1000} 公里`
const clock = (sec) => formatDuration(sec) + (sec < 60 ? ' 秒' : '')
const seconds = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)} 分 ` : '') + `${formatDuration(sec % 60)} 秒`
// Rounded as shown on the page, so that a difference is the one a coach gets by hand.
const average = (list) => list.length > 1 ? round(mean(list)) : list[0]

// The reps that stand for a lesson. A warm-up by time says nothing next to measured distances.
function runs(session) {
  const has = (r) => r.distanceM > 0 || planned(r).distanceM > 0
  const far = session.reps.some(has)
  return session.reps.filter((r) => (r.kind === 'timed' || planned(r).kind === 'timed') && (!far || has(r)))
}
const counted = (session) => runs(session).filter(comparable)

// Only one kind of work can be averaged: one distance, or one exercise by name.
function byWork(list, rep = (x) => x) {
  const groups = new Map()
  for (const x of list) {
    const key = rep(x).distanceM || rep(x).label
    groups.set(key, [...(groups.get(key) || []), x])
  }
  return [...groups]
}

// The distance most runs of a plan have, or null for a plan by time.
export function mainDistance(session) {
  const groups = byWork(runs(session).filter((r) => r.origin != null).map(planned)).filter(([m]) => m > 0)
  return groups.sort((a, b) => b[1].length - a[1].length || b[0] - a[0])[0]?.[0] ?? null
}

const perKm = (r) => {
  if (r.distanceM > 0) return round(r.timeSec * 1000 / r.distanceM)
  return validLaps(r.laps) ? round(sum(times(r.laps)) * 1000 / sum(r.laps.map((x) => x.distanceM))) : null
}

// A run by time has no distance of its own; only its splits say how fast it was.
function splitRun(session) {
  const list = counted(session)
  return list.length === 1 && !list[0].distanceM && validLaps(list[0].laps) ? list[0] : null
}

const sameWork = (a, b) => a.kind === b.kind && (a.setNo || 0) === (b.setNo || 0) &&
  (a.distanceM > 0 ? a.distanceM === b.distanceM : !(b.distanceM > 0) && a.label === b.label)

// Each rep of a lesson beside the same rep of an earlier one: by its place in the plan, or in the lesson when the plans differ.
export function pairs(current, previous) {
  const rows = current.reps.filter(kept), others = previous?.reps.filter(kept) || []
  const same = current.templateId === previous?.templateId
  return rows.map((now, i) => {
    const last = !same ? others[i] : now.origin == null ? null : others.find((r) => r.origin === now.origin)
    return { now, last: last && sameWork(now, last) ? last : null }
  })
}

function ticks(session) {
  const rows = session.reps.filter(kept), done = rows.filter((r) => r.done).length
  const untimed = rows.some((r) => r.timeSec != null) ? '跑段没有用时' : '没有记录用时'
  if (!rows.length) return '没有记录'
  if (!done) return rows.some((r) => r.kind === 'timed') ? untimed : '没有勾选完成'
  return (done === rows.length ? `${done} 组全部完成` : `完成 ${done} / ${rows.length} 组`) +
    (rows.some((r) => r.distanceM > 0) ? '，' + untimed : '')
}

// What can be averaged or, over many distances, only added up. Rows: {now, last?}.
function sums(rows) {
  const groups = byWork(rows, (x) => x.now), far = rows[0]?.now.distanceM > 0
  const over = (list, of, name = '') => ({ name, far, count: list.length, now: of(list.map((x) => x.now.timeSec)), last: list[0].last ? of(list.map((x) => x.last.timeSec)) : null })
  if (groups.length > (far ? 2 : 1)) return [{ ...over(rows, (list) => round(sum(list))), total: true }]
  return groups.map(([key, list]) => over(list, average, far ? distanceName(key) : ''))
}

// One lesson on its own: how fast, or what was ticked off.
function result(session) {
  const list = counted(session)
  if (!list.length) return ticks(session)
  if (splitRun(session)) return '每公里 ' + clock(perKm(list[0]))
  return sums(list.map((now) => ({ now }))).map(({ name, far, total, count, now }) =>
    (total ? `${count} 组合计 ` : far ? name + (count > 1 ? '平均 ' : ' ') : count > 1 ? '每组平均 ' : '用时 ') + clock(now)).join('，')
}

export const word = (diff, run) => diff
  ? `${(run ? ['快', '慢'] : ['少', '多'])[diff < 0 ? 0 : 1]} ${seconds(Math.abs(diff))}`
  : run ? '持平' : '一样'
const versus = (title, diff, other, run) => title + (diff ? '比' : '和') + other + word(diff, run)

function tone(diffs) {
  if (diffs.every((d) => !d)) return 'same'
  return diffs.every((d) => d <= 0) ? 'faster' : diffs.every((d) => d >= 0) ? 'slower' : 'plain'
}

function headline(rows, other) {
  const parts = sums(rows).map((x) => ({ ...x, diff: round(x.now - x.last, 100) }))
  const [{ far, total, count, name, diff }] = parts
  const said = { sums: parts, tone: far ? tone(parts.map((x) => x.diff)) : 'plain' }
  if (total) return { ...said, headline: versus(`相同的 ${count} 组合计${far ? '' : '用时'}`, diff, other, far) }
  if (!far) return { ...said, headline: versus(count > 1 ? '每组平均用时' : '用时', diff, other, false) }
  if (parts.length > 1) return { ...said, headline: parts.map((x, i) => {
    const title = x.name + (x.count > 1 ? '平均' : '')
    return i ? title + word(x.diff, true) : versus(title, x.diff, other, true)
  }).join('，') }
  if (count > 1) return { ...said, headline: diff ? `比${other}平均${word(diff, true)}` : versus('平均用时', 0, other, true) }
  return { ...said, headline: versus(name + (diff ? '' : '用时'), diff, other, true) }
}

// Ranked among lessons timed on the same runs, and only from three on: two make no record.
// A lesson cut short is no record either.
function best(current, same) {
  if (runs(current).some((r) => r.change === 'removed' || (r.change == null && r.timeSec == null))) return ''
  const set = counted(current), mixed = byWork(set).length > 1
  const ranked = same.map((s) => {
    const rows = set.map((r) => s.reps.find((x) => x.origin === r.origin && comparable(x) && sameWork(x, r)))
    return { s, sec: rows.every(Boolean) ? (mixed ? round(sum(times(rows))) : average(times(rows))) : null }
  }).filter((x) => x.sec != null)
  if (ranked.length < 3) return ''
  const mine = ranked.find((x) => x.s === current).sec
  const top = ranked.filter((x) => x.s !== current).reduce((a, b) => (b.sec < a.sec ? b : a))
  if (mine < top.sec) return `${ranked.length < same.length ? '成绩完整的 ' : ''}${ranked.length} 次里${mixed ? '合计' : ''}最快的一次`
  if (mine === top.sec) return '追平最快的一次'
  return `最快的是 ${dayName(top.s, current)} 那次，${mixed ? '合计 ' : set.length > 1 ? '平均 ' : ''}${clock(top.sec)}`
}

function halves(list, title) {
  const half = Math.floor(list.length / 2)
  if (!half) return ''
  const diff = round(mean(list.slice(-half)) - mean(list.slice(0, half)))
  return diff ? title + word(diff, true) : '前后半程一样快'
}

function fade(session) {
  const list = counted(session)
  if (list.length === 1 && validLaps(list[0].laps))
    return halves(times(list[0].laps.filter((x) => x.distanceM === 1000)), '后半程每公里比前半程')
  const untimed = runs(session).some((r) => r.change == null && r.origin != null && r.timeSec == null)
  return list[0]?.distanceM > 0 && byWork(list).length === 1 && !untimed ? halves(times(list), '后半程比前半程平均') : ''
}

function heart(session, both, other) {
  const all = counted(session), shared = both.filter((x) => x.now.hrEnd != null && x.last.hrEnd != null)
  const list = shared.length ? shared.map((x) => x.now) : all.filter((r) => r.hrEnd != null)
  if (!list.length) return ''
  const now = Math.round(mean(list.map((r) => r.hrEnd)))
  const text = `${list.length < all.length ? list.length + ' 组的' : ''}即刻心率${list.length > 1 ? '平均' : ''} ${now}`
  if (!shared.length) return text
  const diff = now - Math.round(mean(shared.map((x) => x.last.hrEnd)))
  return text + (diff ? `，比${other}${diff > 0 ? '高' : '低'} ${Math.abs(diff)}` : `，和${other}一样`)
}

// A few seconds are the hand on the watch. From five on, a coach should know before reading faster or slower.
function breaks(current, previous, other) {
  const [a, b] = [current, previous].map(actualTimes)
  if (![a, b].every((x) => x.gapCount && x.restCount === x.gapCount)) return ''
  const diff = Math.round(a.restAvg - b.restAvg)
  return Math.abs(diff) < 5 ? '' : `实际间歇平均比${other}${diff > 0 ? '长' : '短'} ${Math.abs(diff)} 秒`
}

// What stayed out of the numbers above, and why.
function notes(session, both) {
  const list = runs(session), whole = list.filter((r) => r.change == null && r.origin != null)
  const edited = list.filter((r) => r.change === 'modified').map((r) => r.origin + 1)
  const [added, dropped] = ['added', 'removed'].map((change) => list.filter((r) => r.change === change).length)
  const blank = whole.filter((r) => r.timeSec == null).length
  const tasks = session.reps.filter((r) => r.kind === 'check' && kept(r))
  return [
    both.length && both.length < whole.length && `只比两次都有成绩、没改动的 ${both.length} 组`,
    !both.length && blank && blank < whole.length && `${blank} 组没有用时`,
    edited.length && (edited.length > 4 ? `${edited.length} 组有改动，没有计入` : `第 ${edited.join('、')} 组有改动，没有计入`),
    added && `多跑的 ${added} 组没有计入`,
    dropped && `少跑 ${dropped} 组`,
    tasks.length && counted(session).length && `练习完成 ${tasks.filter((r) => r.done).length} / ${tasks.length} 组`
  ]
}

function compared(current, previous, other, same) {
  const runners = [current, previous].map(splitRun)
  if (runners.every(Boolean)) {
    const diff = round(perKm(runners[0]) - perKm(runners[1]), 100)
    const [now, last] = runners.map((r) => sum(r.laps.map((x) => x.distanceM)) / 1000)
    return { headline: versus('每公里' + (diff ? '' : '用时'), diff, other, true), tone: tone([diff]),
      facts: [now !== last && `这次 ${now} 公里，${other.trim()} ${last} 公里`, fade(current), heart(current, pairs(current, previous).filter((x) => x.last), other)] }
  }
  const mine = new Set(counted(current))
  const both = pairs(current, previous).filter(({ now, last }) => mine.has(now) && last && comparable(last))
  if (!both.length) return apart(current, previous, other)
  const said = headline(both, other), [{ far, total }] = said.sums
  const quicker = both.filter((x) => x.now.timeSec < x.last.timeSec).length
  const rest = current.templateId !== previous.templateId && pairs(current, previous).slice(0, -1).some(({ now, last }) => last && now.restSec !== last.restSec)
  return { ...said, facts: [
    far && total && quicker && (quicker === both.length ? `${quicker} 组都更快` : `${both.length} 组里 ${quicker} 组更快`),
    said.tone === 'faster' && best(current, same),
    rest && '两份计划的间歇不一样',
    breaks(current, previous, other),
    fade(current), heart(current, both, other), ...notes(current, both)
  ] }
}

// Nothing in common to measure: say what each lesson has, and compare nothing.
function apart(current, previous, other) {
  const timed = (s) => runs(s).some((r) => kept(r) && r.timeSec != null)
  const done = (s) => s.reps.filter((r) => kept(r) && r.done).length
  const mine = counted(current).length, text = result(current), at = other.trim()
  if (!mine && timed(current)) return { headline: `有成绩的组都和计划不同，不和${other}比快慢`, facts: [] }
  if (!mine && !timed(previous) && done(current) && done(previous)) {
    const diff = done(current) - done(previous)
    return { headline: text + (diff ? `，比${other}${diff > 0 ? '多' : '少'} ${Math.abs(diff)} 组` : `，和${other}一样`), facts: [] }
  }
  const missing = timed(previous) ? `和${other}没有相同的组可比` : `${at}${ticks(previous)}`
  return { headline: (text.startsWith('没有') ? '这次' : '') + text, facts: [
    mine ? missing : `${at} ${result(previous)}`, fade(current), heart(current, [], other), ...notes(current, [])
  ] }
}

// One lesson of a plan against an earlier one, in words. Facts only: no reasons, no trend from two lessons.
// against: a lesson the coach picked. old: how many lessons the plan had before it was edited.
export function progress(sessions, { id, against, name = '', old = 0 } = {}) {
  const done = sessions.filter((s) => s.status === 'done').sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  const current = done.find((s) => s.id === id) || done.at(-1)
  if (!current) return null
  const same = sessionsFor(done, current.studentId, current.templateId)
  const number = same.indexOf(current) + 1, before = same[number - 2] || null
  const previous = against?.studentId === current.studentId && against.id !== current.id ? against : before
  const said = previous
    ? compared(current, previous, previous === before ? '上次' : `${name || ' '}${dayName(previous, current)} 那次`, same)
    : { headline: (old ? '改版后第一次练，' : '第一次练，') + result(current),
        facts: [fade(current), heart(current, [], ''), ...notes(current, []), old && `改版前练过 ${old} 次，不混在一起比`] }
  return { current, previous, number, total: same.length, tone: 'plain', sums: sums(counted(current).map((now) => ({ now }))), ...said, facts: said.facts.filter(Boolean) }
}

function places(session, metric) {
  const rows = session.reps.filter((r) => r.origin != null).sort((a, b) => a.origin - b.origin)
    .map((r) => ({ ...planned(r), origin: r.origin, no: r.origin + 1 }))
  const far = rows.filter((r) => r.distanceM > 0), timed = rows.filter((r) => r.kind === 'timed')
  return far.length ? far : timed.length || metric === 'time' ? timed : rows
}

// The one chart of the page. Each planned run has its place on the axis; a plan with a single run is drawn over its lessons.
export function repChart(sessions, current, previous, metric, { limit = 6 } = {}) {
  const base = current || sessions.at(-1), spots = base ? places(base, metric) : []
  const single = spots.length === 1
  const bands = []
  spots.forEach((p, i) => {
    const label = p.distanceM > 0 ? distanceName(p.distanceM) : p.label
    if (bands.at(-1)?.label === label) bands.at(-1).to = i + 1
    else bands.push({ from: i + 1, to: i + 1, label })
  })
  const pace = spots[0]?.distanceM > 0 ? bands.length > 1 : single && sessions.some(splitRun)
  const measure = metric === 'heart' ? 'heart' : pace ? 'pace' : 'time'
  const point = (r, spot) => {
    const same = r && kept(r) && (spot.distanceM > 0 ? r.distanceM === spot.distanceM : !(r.distanceM > 0) && r.label === spot.label)
    const y = !same ? null : measure === 'heart' ? r.hrEnd : r.kind !== 'timed' || r.timeSec == null ? null : pace ? perKm(r) : r.timeSec
    return { y: y ?? null, changed: r?.change === 'modified' || r?.change === 'removed' }
  }
  const line = (s, role) => {
    const rows = base.templateId === s.templateId ? s.reps : pairs(base, s).map((x) => ({ ...x.last, origin: x.now.origin }))
    return { role, id: s.id, date: s.date, points: spots.map((p) => point(rows.find((r) => r.origin === p.origin), p)) }
  }
  const drawn = (l) => l.points.some((p) => p.y != null)
  if (single) {
    // The lesson being read and the one before it stay in view, however long the plan has been in use.
    const start = Math.max(0, Math.min(sessions.length - 30, sessions.indexOf(current) - 1))
    const days = sessions.slice(start, start + 30)
    return { axis: 'day', measure, bands: [], places: days.map((s, i) => ({ id: s.id, date: s.date, no: start + i + 1 })),
      lines: [{ role: 'now', points: days.map((s) => line(s, '').points[0]) }].filter(drawn) }
  }
  const older = sessions.filter((s) => s !== current && s !== previous && (!current || s.startedAt < current.startedAt))
  const past = older.slice(Math.max(0, older.length - Math.max(0, limit - !!current - !!previous)))
  return { axis: 'rep', measure, bands, places: spots,
    lines: [...past.map((s) => line(s, 'past')), previous && line(previous, 'last'), current && line(current, 'now')].filter((l) => l && drawn(l)) }
}
