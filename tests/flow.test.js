import test from 'node:test'
import assert from 'node:assert/strict'
import { startSession, updateRepResult, removeRep, addRep, editRep } from '../js/lib/model.js'
import { nextOpen, turnOf, justRun, aim, big, recorded, restAfter, pulseWait, place, readPulse, pressKey, planned } from '../js/lib/flow.js'
import { identity, rowOf, valid, tap, rebase } from '../js/ui/stopwatch.js'
import { moveRep, appendRows } from '../js/lib/adjust.js'

const now = new Date('2026-12-25T08:00:00Z')
const run = (more = {}) => ({ label: '400m', distanceM: 400, restSec: 90, kind: 'timed', ...more })
const check = (more = {}) => ({ label: '平板支撑 45秒', distanceM: null, restSec: 30, kind: 'check', exerciseType: '力量训练', ...more })
const lesson = (reps, linked = true) => {
  const s = startSession({ student: { id: 'zhang' }, template: { id: 't', reps }, now })
  return linked ? s : { ...s, templateId: null, reps: s.reps.map((r) => ({ ...r, origin: null, change: 'added', original: null })) }
}
const time = (s, i, sec = 78.2) => updateRepResult(s, i, { timeSec: sec, done: true }, now)
const times = (s, ...list) => list.reduce((x, i) => time(x, i), s)

// ---------- whose turn ----------
test('the turn goes on after the last recorded rep, skipping reps left out of today', () => {
  let s = lesson([run(), run(), run(), run()])
  assert.equal(turnOf(s.reps), 0)
  s = times(s, 0)
  assert.equal(turnOf(s.reps), 1)
  s = removeRep(s, 1, now)
  assert.equal(turnOf(s.reps), 2)
  assert.equal(nextOpen(s.reps, 2), 3)
})
test('a rep passed over does not catch the next time; it comes back when nothing is left', () => {
  let s = times(lesson([run(), run(), run(), run()]), 0, 2)
  assert.equal(turnOf(s.reps), 3)
  s = time(s, 3)
  assert.equal(turnOf(s.reps), 1)
  s = time(s, 1)
  assert.equal(turnOf(s.reps), -1)
})
test('a running stopwatch keeps its own rep', () => {
  const s = times(lesson([run(), run(), run(), run()]), 0)
  assert.equal(turnOf(s.reps, 2), 2)
})
test('the rep just run is the last one recorded', () => {
  let s = lesson([run(), run(), run()])
  assert.equal(justRun(s.reps), -1)
  s = times(s, 0, 1)
  assert.equal(justRun(s.reps), 1)
  assert.equal(justRun(removeRep(s, 1, now).reps), 0)
})

// ---------- where digits go ----------
test('digits are the time of the turn, unless the coach picked another rep or a heart rate', () => {
  const s = times(lesson([run(), run(), run()]), 0)
  assert.deepEqual(aim(s.reps, { pick: null, step: null }), { index: 1, field: 'time' })
  assert.deepEqual(aim(s.reps, { pick: 0, step: null }), { index: 0, field: 'time' })
  assert.deepEqual(aim(s.reps, { pick: null, step: 'hrEnd' }), { index: 0, field: 'hrEnd' })
  assert.deepEqual(aim(s.reps, { pick: 2, step: 'hrRecover' }), { index: 2, field: 'hrRecover' })
  assert.deepEqual(aim(s.reps, { pick: null, step: null }, 2), { index: 2, field: 'time' })
})
test('a rep that is only ticked, one left out and a finished lesson take no digits', () => {
  const s = lesson([check(), run()])
  assert.equal(aim(s.reps, { pick: null, step: null }), null)
  assert.equal(aim(removeRep(s, 1, now).reps, { pick: 1, step: null }), null)
  assert.equal(aim(times(lesson([run()]), 0).reps, { pick: null, step: null }), null)
  assert.equal(aim(lesson([run()]).reps, { pick: null, step: 'hrEnd' }), null) // nobody has run yet
})

// ---------- after a value is stored ----------
const NEXT = { pick: null, step: null }
test('without heart rates one recorded time leads straight to the next rep', () => {
  const s = times(lesson([run(), run(), run()]), 0)
  assert.deepEqual(recorded(s.reps, { index: 0, field: 'time' }, { hr: false, fresh: true }), NEXT)
  assert.equal(aim(s.reps, NEXT).index, 1)
})
test('with heart rates the order is time, 即刻, 休息末, next rep', () => {
  let s = times(lesson([run(), run(), run()]), 0)
  let pos = recorded(s.reps, { index: 0, field: 'time' }, { hr: true, fresh: true })
  assert.deepEqual(aim(s.reps, pos), { index: 0, field: 'hrEnd' })
  s = updateRepResult(s, 0, { hrEnd: 176 }, now)
  pos = recorded(s.reps, { index: 0, field: 'hrEnd' }, { hr: true })
  assert.deepEqual(aim(s.reps, pos), { index: 0, field: 'hrRecover' })
  s = updateRepResult(s, 0, { hrRecover: 128 }, now)
  pos = recorded(s.reps, { index: 0, field: 'hrRecover' }, { hr: true })
  assert.deepEqual(aim(s.reps, pos), { index: 1, field: 'time' })
})
test('a heart rate already there is not asked again', () => {
  let s = updateRepResult(times(lesson([run(), run()]), 0), 0, { hrEnd: 170 }, now)
  assert.equal(recorded(s.reps, { index: 0, field: 'time' }, { hr: true, fresh: true }).step, 'hrRecover')
  s = updateRepResult(s, 0, { hrRecover: 120 }, now)
  assert.deepEqual(recorded(s.reps, { index: 0, field: 'time' }, { hr: true, fresh: true }), NEXT)
})
test('filling one heart rate by hand goes back to the lesson when the switch is off', () => {
  const s = updateRepResult(times(lesson([run(), run(), run()]), 0, 1), 0, { hrEnd: 170 }, now)
  assert.deepEqual(recorded(s.reps, { index: 0, field: 'hrEnd' }, { hr: false }), NEXT)
})
test('correcting an earlier time goes back to the lesson, also with heart rates on', () => {
  const s = times(lesson([run(), run(), run()]), 0, 1)
  const pos = recorded(s.reps, { index: 0, field: 'time' }, { hr: true, fresh: false })
  assert.deepEqual(pos, NEXT)
  assert.equal(aim(s.reps, pos).index, 2)
})
test('heart rates of a rep filled in later stay with that rep', () => {
  const s = times(lesson([run(), run(), run(), run()]), 0, 2, 1)
  const pos = recorded(s.reps, { index: 1, field: 'time' }, { hr: true, fresh: true })
  assert.deepEqual(aim(s.reps, pos), { index: 1, field: 'hrEnd' })
})
test('strength work has no heart rate step', () => {
  const s = updateRepResult(lesson([check(), check()]), 0, { done: true }, now)
  assert.deepEqual(recorded(s.reps, { index: 0, field: 'time' }, { hr: true, fresh: true }), NEXT)
})
test('waiting for a heart rate ends before the next runner can be back', () => {
  assert.equal(pulseWait(300), 20)
  assert.equal(pulseWait(15), 9)
  assert.equal(pulseWait(8), 5)
  assert.ok(pulseWait(null) >= 5)
})

// ---------- the big button ----------
test('the big button: 记下, 出发, 到线, 完成, 下课', () => {
  let s = lesson([run(), check()])
  assert.deepEqual(big(s.reps, NEXT, { typed: true }), { act: 'save', index: 0 })
  assert.deepEqual(big(s.reps, NEXT, {}), { act: 'go', index: 0 })
  assert.deepEqual(big(s.reps, NEXT, { running: 0 }), { act: 'stop', index: 0 })
  assert.deepEqual(big(s.reps, NEXT, { running: 0, typed: true }), { act: 'save', index: 0 })
  s = time(s, 0)
  assert.deepEqual(big(s.reps, NEXT, {}), { act: 'check', index: 1 })
  s = updateRepResult(s, 1, { done: true }, now)
  assert.deepEqual(big(s.reps, NEXT, {}), { act: 'finish', index: -1 })
  assert.deepEqual(big([], NEXT, {}), { act: 'none', index: -1 })
})
test('looking at a finished rep does not take the big button away from the lesson', () => {
  const s = times(lesson([run(), run(), run(), run()]), 0, 1)
  assert.deepEqual(big(s.reps, { pick: 0, step: null }, {}), { act: 'go', index: 2 })
  assert.deepEqual(big(s.reps, { pick: 0, step: null }, { typed: true }), { act: 'save', index: 0 })
  assert.deepEqual(big(s.reps, { pick: 0, step: null }, { running: 2 }), { act: 'stop', index: 2 })
  assert.deepEqual(big(s.reps, { pick: 3, step: null }, {}), { act: 'go', index: 3 }) // an open rep may be run out of order
  assert.deepEqual(big(s.reps, { pick: null, step: 'hrEnd' }, {}), { act: 'go', index: 2 })
})

// ---------- rest ----------
test('a rest starts only after a new result with more to come', () => {
  let s = times(lesson([run(), run({ restSec: 0 }), run(), run()]), 0)
  assert.equal(restAfter(s.reps, 0), 90)
  assert.equal(restAfter(s.reps, 2), 0) // not run yet
  s = time(s, 1)
  assert.equal(restAfter(s.reps, 1), 0) // runs on without a rest
  s = times(s, 3)
  assert.equal(restAfter(s.reps, 3), 0) // nothing after it
  assert.equal(restAfter(removeRep(s, 0, now).reps, 0), 0)
})

// ---------- names ----------
test('a rep is named the way the coach counts', () => {
  const sets = [1, 1, 2, 2].map((setNo) => run({ setNo }))
  assert.equal(place(lesson([run(), run(), run()]).reps, 2), '第 3 组')
  const s = lesson(sets)
  assert.equal(place(s.reps, 2), '第 2 大组第 1 趟')
  assert.equal(place(removeRep(s, 2, now).reps, 3), '第 2 大组第 1 趟')
})
test('time written in the plan helps to read digits when there is no distance', () => {
  assert.equal(planned('热身 10 分钟'), 600)
  assert.equal(planned('00:25:00'), 1500)
  assert.equal(planned('平板支撑 45秒'), 45)
  assert.equal(planned('1分30秒'), 90)
  assert.equal(planned('400m'), null)
  assert.equal(planned(''), null)
})

// ---------- digits ----------
test('heart rates: 30 to 240, anything longer is something else', () => {
  assert.equal(readPulse('172').bpm, 172)
  assert.equal(readPulse('95').bpm, 95)
  assert.equal(readPulse('30').bpm, 30)
  assert.equal(readPulse('240').bpm, 240)
  for (const more of ['1', '2', '9', '10', '24']) { assert.equal(readPulse(more).bpm, undefined); assert.equal(readPulse(more).bad, false, more) }
  for (const bad of ['25', '29', '241', '782', '1182', '1:18', '012', '0']) { assert.equal(readPulse(bad).bpm, undefined, bad); assert.equal(readPulse(bad).bad, true, bad) }
})
test('keys only make text that can become a time, and never lose what stands there', () => {
  const type = (keys, field = 'time') => [...keys].reduce((t, k) => pressKey(t, k === '<' ? 'del' : k, field), '')
  assert.equal(type('1182'), '1182')
  assert.equal(type('1:18.2'), '1:18.2')
  assert.equal(type(':.7'), '7')
  assert.equal(type('1::18..2:5'), '1:18.25')
  assert.equal(type('78.256'), '78.25')
  assert.equal(type('782<'), '78')
  assert.equal(type('<'), '')
  assert.equal(type('1:02:03:4'), '1:02:034')
  assert.equal(type('123456789').length, 8)
  assert.equal(type('1:7.2', 'hrEnd'), '172')
  assert.equal(pressKey('78', 'x'), '78')
})

// ---------- stopwatch ----------
const at = now.getTime()
test('出发, 到线, 出发: the time and the real interval are kept from the instants of the taps', () => {
  const s = lesson([run(), run(), run()])
  const first = tap(s, null, 0, at)
  assert.equal(first.next, s)
  assert.deepEqual(first.mark, { phase: 'run', at, row: identity(s, 0) })
  const line = tap(first.next, first.mark, 0, at + 78234)
  assert.equal(line.next.reps[0].timeSec, 78.23)
  assert.equal(line.next.reps[0].done, true)
  assert.deepEqual(line.mark, { phase: 'rest', at: at + 78234, row: identity(line.next, 1), prev: 0, time: 78.23 })
  assert.equal(valid(line.next, line.mark, at + 80000), true)
  const again = tap(line.next, line.mark, 1, at + 78234 + 91500)
  assert.equal(again.next.reps[0].actualRestSec, 91.5)
  assert.equal(again.next.reps[0].timeSec, 78.23)
  assert.deepEqual(again.mark, { phase: 'run', at: at + 169734, row: identity(again.next, 1) })
})
test('a second touch within 0.35 seconds is not a runner', () => {
  const s = lesson([run(), run()])
  const go = tap(s, null, 0, at)
  assert.equal(tap(s, go.mark, 0, at + 340), null)
  const line = tap(s, go.mark, 0, at + 60000)
  assert.equal(tap(line.next, line.mark, 1, at + 60200), null)
})
test('no interval is measured before strength work, after the last rep, or when one is known', () => {
  const go = (s, i = 0) => tap(s, tap(s, null, i, at).mark, i, at + 60000)
  assert.equal(go(lesson([run(), check()])).mark, null)
  assert.equal(go(lesson([run()])).mark, null)
  assert.equal(go(updateRepResult(lesson([run(), run()]), 0, { actualRestSec: 60 }, now)).mark, null)
})
test('a stopwatch mark counts only for the same rep of the same lesson', () => {
  const s = lesson([run(), run()])
  const { mark } = tap(s, null, 0, at)
  assert.equal(valid(s, mark, at + 5), true)
  assert.equal(rowOf(mark), 0)
  assert.equal(valid(s, null, at), false)
  assert.equal(valid(s, { ...mark, at: at + 9000 }, at), false) // the clock of the iPad was set back
  assert.equal(valid(time(s, 0), mark, at + 5), false)
  assert.equal(valid(lesson([run({ label: '300m' })]), mark, at + 5), false)
  assert.equal(valid(s, { phase: 'run', at, row: '???' }, at + 5), false)
  const line = tap(s, mark, 0, at + 60000)
  assert.equal(valid(time(line.next, 0, 61), line.mark, at + 60005), false)
  assert.equal(valid(updateRepResult(line.next, 0, { actualRestSec: 0 }, now), line.mark, at + 60005), false)
})
test('the mark follows its rep when the lesson changes around it', () => {
  const s = lesson([run(), run(), run()])
  const running = tap(times(s, 0), null, 1, at).mark
  const longer = editRep(times(s, 0), 2, { label: '200m', distanceM: 200 }, now)
  assert.deepEqual(rebase(longer, running, (i) => i), running)
  const edited = editRep(times(s, 0), 1, { label: '300m', distanceM: 300 }, now)
  assert.equal(valid(edited, rebase(edited, running, (i) => i), at + 5), true)
  const moved = addRep(times(s, 0), run(), 0, now)
  assert.equal(rowOf(rebase(moved, running, (i) => i + 1)), 2)
  assert.equal(rebase(removeRep(times(s, 0), 1, now), running, (i) => i), null)
  const rest = tap(s, tap(s, null, 0, at).mark, 0, at + 60000)
  const less = removeRep(rest.next, 1, now)
  const kept = rebase(less, rest.mark, (i) => i)
  assert.equal(rowOf(kept), 2)
  assert.equal(valid(less, kept, at + 60005), true)
})

// ---------- order and additions of a lesson without a plan ----------
test('moving a rep keeps the long rest at the end of the set', () => {
  const s = lesson([run({ label: 'A', setNo: 1, restSec: 45 }), run({ label: 'B', setNo: 1, restSec: 180 }), run({ label: 'C', setNo: 2, restSec: 45 }), run({ label: 'D', setNo: 2, restSec: 0 })], false)
  const { next, indexOf } = moveRep(s, 0, 1, now)
  assert.deepEqual(next.reps.map((r) => [r.label, r.setNo, r.restSec]), [['B', 1, 45], ['A', 1, 180], ['C', 2, 45], ['D', 2, 0]])
  assert.equal(indexOf(0), 1)
  assert.equal(indexOf(1), 0)
  assert.equal(moveRep(s, 0, 4, now), null)
  assert.equal(moveRep(s, 0, -1, now), null)
  assert.equal(moveRep(s, 2, 2, now), null)
})
test('moving reps without sets carries their own rest along', () => {
  const s = lesson([run({ label: 'A', restSec: 60 }), run({ label: 'B', restSec: 90 })], false)
  assert.deepEqual(moveRep(s, 1, 0, now).next.reps.map((r) => [r.label, r.restSec, r.setNo]), [['B', 90, undefined], ['A', 60, undefined]])
})
test('added work goes to the end, sets count on, nothing recorded changes', () => {
  const s = time(lesson([run({ setNo: 1 }), run({ setNo: 2 })]), 0)
  const next = appendRows(s, [run({ label: '200m', distanceM: 200, setNo: 1 }), run({ label: '200m', distanceM: 200, setNo: 2 }), check()], now)
  assert.deepEqual(next.reps.map((r) => r.setNo), [1, 2, 3, 4, undefined])
  assert.deepEqual(next.reps.map((r) => r.change), [null, null, 'added', 'added', 'added'])
  assert.equal(next.reps[0].timeSec, 78.2)
  assert.throws(() => appendRows(s, Array.from({ length: 239 }, () => run()), now), /240/)
  assert.throws(() => appendRows(s, [], now))
})
