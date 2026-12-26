import { test } from 'node:test'
import assert from 'node:assert/strict'
import { progress, pairs, repChart } from '../js/lib/progress.js'
import { lineChartSVG } from '../js/lib/chart.js'
import { createStudent, createTemplate, startSession, updateRepResult, editRep, addRep, removeRep, finishSession } from '../js/lib/model.js'
import { parseQuickPlan } from '../js/lib/quickgen.js'

const t0 = new Date('2026-12-01T08:00:00Z')
const day = (n) => new Date(t0.getTime() + n * 86400000)
const zhang = createStudent('张三', t0), li = createStudent('李四', t0)
const plan = (text, reps) => createTemplate(text, reps || parseQuickPlan(text), t0)
const four = plan('400m×4 休90s')

// n: day of the lesson. results: a time, or {timeSec, hrEnd, done, laps ...} per rep. change: edits made during the lesson.
function run(template, n, results, { change = (s) => s, student = zhang } = {}) {
  let s = change(startSession({ student, template, now: day(n) }))
  results.forEach((r, i) => { if (r != null) s = updateRepResult(s, i, typeof r === 'number' ? { timeSec: r } : r, day(n)) })
  return finishSession(s, {}, day(n))
}
const heart = (times, hr) => times.map((timeSec) => ({ timeSec, hrEnd: hr }))
const date = (s) => s.date.slice(5).replace('-', '/')
const all = (p) => [p.headline, ...p.facts].join('；')

test('faster, slower and level with last time', () => {
  const first = run(four, 0, [80, 79, 78, 77])
  assert.deepEqual([progress([first, run(four, 7, [79, 78, 77, 75.2])])].map((p) => [p.headline, p.tone]), [['比上次平均快 1.2 秒', 'faster']])
  assert.deepEqual([progress([first, run(four, 7, [80, 80, 79, 77])])].map((p) => [p.headline, p.tone]), [['比上次平均慢 0.5 秒', 'slower']])
  assert.deepEqual([progress([first, run(four, 7, [77, 78, 79, 80])])].map((p) => [p.headline, p.tone]), [['平均用时和上次持平', 'same']])
})

test('the difference is the one a coach gets from the two averages shown', () => {
  // 78.64 and 77.36 on average: shown as 1:18.6 and 1:17.4
  const p = progress([run(four, 0, [78.64, 78.64, 78.64, 78.64]), run(four, 7, [77.36, 77.36, 77.36, 77.36])])
  assert.equal(p.headline, '比上次平均快 1.2 秒')
})

test('the first time says how it went and compares nothing', () => {
  const p = progress([run(four, 0, [80, 79, 78, 77])])
  assert.equal(p.headline, '第一次练，400 米平均 1:18.5')
  assert.equal(p.tone, 'plain')
  assert.equal(p.previous, null)
  assert.doesNotMatch(all(p), /上次|最快/)
})

test('only ticked off: how many were done', () => {
  const body = plan('平板支撑 45秒×3 休30秒')
  const tick = (...done) => done.map((x) => ({ done: x }))
  const whole = run(body, 0, tick(true, true, true))
  assert.equal(progress([whole]).headline, '第一次练，3 组全部完成')
  assert.equal(progress([whole, run(body, 3, tick(true, true, true))]).headline, '3 组全部完成，和上次一样')
  assert.equal(progress([whole, run(body, 3, tick(true, true, false))]).headline, '完成 2 / 3 组，比上次少 1 组')
  assert.equal(progress([run(body, 0, tick(true, false, false)), whole].map((s, i) => ({ ...s, startedAt: day(i).toISOString() }))).headline, '3 组全部完成，比上次多 2 组')
  assert.doesNotMatch(all(progress([whole, run(body, 3, tick(true, true, true))])), /快|慢|用时|NaN/)
})

test('best of three or more, never claimed for two', () => {
  const a = run(four, 0, [80, 80, 80, 80]), b = run(four, 7, [79, 79, 79, 79]), c = run(four, 14, [78, 78, 78, 78])
  assert.doesNotMatch(all(progress([a, b])), /最快|一直|越来越/)
  assert.ok(progress([a, b, c]).facts.includes('3 次里最快的一次'))
  // better than last time, not the best
  const p = progress([c, a, b].map((s, i) => ({ ...s, startedAt: day(i).toISOString() })))
  assert.equal(p.headline, '比上次平均快 1.0 秒')
  assert.ok(p.facts.includes(`最快的是 ${date(c)} 那次，平均 1:18.0`), all(p))
  // slower than last time needs no word about the best
  assert.doesNotMatch(all(progress([a, c, b].map((s, i) => ({ ...s, startedAt: day(i).toISOString() })))), /最快/)
  assert.ok(progress([c, a, run(four, 21, [78, 78, 78, 78])].map((s, i) => ({ ...s, startedAt: day(i).toISOString() }))).facts.includes('追平最快的一次'))
})

test('a short record does not count as the best', () => {
  // Only one fast rep was noted on the first day.
  const p = progress([run(four, 0, [70]), run(four, 7, [80, 80, 80, 80]), run(four, 14, [79, 79, 79, 79]), run(four, 21, [78, 78, 78, 78])])
  assert.ok(p.facts.includes('成绩完整的 3 次里最快的一次'), all(p))
})

test('a lesson cut short is never called the best', () => {
  const before = [run(four, 0, [80, 80, 80, 80]), run(four, 7, [79, 79, 79, 79])]
  assert.doesNotMatch(all(progress([...before, run(four, 14, [70, 70])])), /最快/)
  assert.doesNotMatch(all(progress([...before, run(four, 14, [70, 70, 70], { change: (s) => removeRep(s, 3, t0) })])), /最快/)
})

test('a lesson from another year is named with its year', () => {
  const old = run(four, -400, [77, 77, 77, 77])
  const p = progress([old, run(four, 0, [80, 80, 80, 80]), run(four, 7, [79, 79, 79, 79])])
  assert.ok(p.facts.includes(`最快的是 ${old.date.replaceAll('-', '/')} 那次，平均 1:17.0`), all(p))
  assert.equal(progress([old, run(four, 7, [79, 79, 79, 79])], { against: old }).headline, '比上次平均慢 2.0 秒')
})

test('second half against first half, over one distance', () => {
  assert.ok(progress([run(four, 0, [77, 77, 79, 79])]).facts.includes('后半程比前半程平均慢 2.0 秒'))
  assert.ok(progress([run(four, 0, [79, 79, 77, 77])]).facts.includes('后半程比前半程平均快 2.0 秒'))
  assert.ok(progress([run(four, 0, [78, 79, 78, 79])]).facts.includes('前后半程一样快'))
  // an odd one in the middle is left out
  assert.ok(progress([run(plan('400m×5 休90s'), 0, [78, 78, 90, 79, 79])]).facts.includes('后半程比前半程平均慢 1.0 秒'))
  assert.doesNotMatch(all(progress([run(plan('1km×1 + 400m×1'), 0, [200, 70])])), /半程/)
  // two times out of four say nothing about the second half
  assert.doesNotMatch(all(progress([run(four, 0, [77, 79])])), /半程/)
})

test('heart rate is compared over the same reps, and only when both days have it', () => {
  const a = run(four, 0, heart([80, 79, 78, 77], 180)), b = run(four, 7, heart([79, 78, 77, 76], 176))
  assert.ok(progress([a, b]).facts.includes('即刻心率平均 176，比上次低 4'))
  assert.ok(progress([b, a].map((s, i) => ({ ...s, startedAt: day(i).toISOString() }))).facts.includes('即刻心率平均 180，比上次高 4'))
  assert.ok(progress([a, run(four, 7, heart([79, 78, 77, 76], 180))]).facts.includes('即刻心率平均 180，和上次一样'))
  assert.ok(progress([run(four, 0, [80, 79, 78, 77]), b]).facts.includes('即刻心率平均 176'))
  assert.doesNotMatch(all(progress([a, run(four, 7, [79, 78, 77, 76])])), /心率/)
  // the last rep, the hardest one, was not measured today
  const c = run(four, 7, [{ timeSec: 79, hrEnd: 170 }, { timeSec: 78, hrEnd: 180 }, 77, 76])
  const d = run(four, 0, [{ timeSec: 79, hrEnd: 172 }, { timeSec: 78, hrEnd: 182 }, { timeSec: 77, hrEnd: 190 }, { timeSec: 76, hrEnd: 192 }])
  assert.ok(progress([d, c]).facts.includes('2 组的即刻心率平均 175，比上次低 2'), all(progress([d, c])))
})

test('longer or shorter breaks than last time are stated', () => {
  const rest = (sec, gaps) => sec.map((timeSec, i) => ({ timeSec, actualRestSec: gaps[i] }))
  const a = run(four, 0, rest([80, 80, 80, 80], [90, 90, 90])), b = run(four, 7, rest([79, 79, 79, 79], [110, 115, 105]))
  assert.ok(progress([a, b]).facts.includes('实际间歇平均比上次长 20 秒'), all(progress([a, b])))
  // a few seconds are the hand on the watch; one break missing and the averages do not compare
  assert.doesNotMatch(all(progress([a, run(four, 7, rest([79, 79, 79, 79], [92, 91, 93]))])), /间歇/)
  assert.doesNotMatch(all(progress([a, run(four, 7, rest([79, 79, 79, 79], [130, 130]))])), /间歇/)
})

test('a rep changed during the lesson stays out of the average and is named', () => {
  const a = run(four, 0, [80, 80, 80, 80])
  const b = run(four, 7, [79, 60, 79, 79], { change: (s) => editRep(s, 1, { restSec: 30 }, t0) })
  const p = progress([a, b])
  assert.equal(p.headline, '比上次平均快 1.0 秒')
  assert.ok(p.facts.includes('第 2 组有改动，没有计入'), all(p))
  // the same when it was the earlier lesson that changed
  const q = progress([{ ...b, startedAt: day(0).toISOString() }, { ...a, startedAt: day(7).toISOString() }])
  assert.equal(q.headline, '比上次平均慢 1.0 秒')
  assert.ok(q.facts.includes('只比两次都有成绩、没改动的 3 组'), all(q))
})

test('reps added or dropped today are said, not averaged', () => {
  const a = run(four, 0, [80, 80, 80, 80])
  const more = run(four, 7, [79, 79, 79, 79, 60], { change: (s) => addRep(s, { label: '400m', distanceM: 400, restSec: 0, kind: 'timed' }, 4, t0) })
  assert.equal(progress([a, more]).headline, '比上次平均快 1.0 秒')
  assert.ok(progress([a, more]).facts.includes('多跑的 1 组没有计入'))
  const less = run(four, 7, [79, 79, 79], { change: (s) => removeRep(s, 3, t0) })
  assert.equal(progress([a, less]).headline, '比上次平均快 1.0 秒')
  assert.ok(progress([a, less]).facts.includes('少跑 1 组'))
})

test('missing times: only reps timed on both days are compared', () => {
  // The first two are always quicker: averaging four against two would invent progress.
  const p = progress([run(four, 0, [76, 76, 84, 84]), run(four, 7, [77, 77])])
  assert.equal(p.headline, '比上次平均慢 1.0 秒')
  assert.ok(p.facts.includes('只比两次都有成绩、没改动的 2 组'), all(p))
})

test('no times on one of the two days', () => {
  const a = run(four, 0, [80, 80, 80, 80]), none = run(four, 7, [])
  const p = progress([a, none])
  assert.deepEqual([p.headline, p.tone], ['这次没有记录用时', 'plain'])
  assert.ok(p.facts.includes('上次 400 米平均 1:20.0'), all(p))
  const q = progress([{ ...none, startedAt: day(0).toISOString() }, { ...a, startedAt: day(7).toISOString() }])
  assert.equal(q.headline, '400 米平均 1:20.0')
  assert.ok(q.facts.includes('上次没有记录用时'), all(q))
  assert.equal(progress([none]).headline, '第一次练，没有记录用时')
})

test('every rep changed: nothing is compared', () => {
  const shorter = (s) => s.reps.reduce((x, _, i) => editRep(x, i, { label: '300m', distanceM: 300 }, t0), s)
  const p = progress([run(four, 0, [80, 80, 80, 80]), run(four, 7, [58, 58, 58, 58], { change: shorter })])
  assert.equal(p.headline, '有成绩的组都和计划不同，不和上次比快慢')
  assert.equal(p.tone, 'plain')
  assert.doesNotMatch(all(p), /秒/)
  // and the lesson after it has nothing to be measured against
  const q = progress([run(four, 0, [58, 58, 58, 58], { change: shorter }), run(four, 7, [80, 80, 80, 80])])
  assert.equal(q.headline, '400 米平均 1:20.0')
  assert.ok(q.facts.includes('和上次没有相同的组可比'), all(q))
})

test('no rep timed on both days', () => {
  const p = progress([run(four, 0, [80, 80]), run(four, 7, [null, null, 78, 78])])
  assert.equal(p.headline, '400 米平均 1:18.0')
  assert.ok(p.facts.includes('和上次没有相同的组可比'), all(p))
})

test('runs ticked off without a time say so', () => {
  const p = progress([run(four, 0, [80, 80, 80, 80]), run(four, 7, [{ done: true }, { done: true }, { done: true }, { done: true }])])
  assert.equal(p.headline, '4 组全部完成，没有记录用时')
  assert.ok(p.facts.includes('上次 400 米平均 1:20.0'), all(p))
})

test('runs and exercises in one lesson: the exercises are counted, not timed', () => {
  const t = plan('课', [...parseQuickPlan('400m×2 休90s'), ...parseQuickPlan('平板支撑 45秒×3 休30秒')])
  const p = progress([run(t, 0, [80, 78, { done: true }, { done: true }])])
  assert.equal(p.headline, '第一次练，400 米平均 1:19.0')
  assert.ok(p.facts.includes('练习完成 2 / 3 组'), all(p))
})

test('the first lesson of an edited plan says that the older version is kept apart', () => {
  const p = progress([run(four, 7, [79, 79, 79, 79])], { old: 3 })
  assert.equal(p.headline, '改版后第一次练，400 米平均 1:19.0')
  assert.ok(p.facts.includes('改版前练过 3 次，不混在一起比'), all(p))
  // from the second lesson on there is something to compare, so nothing about it
  assert.doesNotMatch(all(progress([run(four, 7, [79, 79, 79, 79]), run(four, 14, [78, 78, 78, 78])], { old: 3 })), /改版/)
})

test('the averages behind the sentence are handed over with it', () => {
  const show = (p) => p.sums.map((x) => [x.name, x.count, x.now, x.last])
  const a = run(four, 0, [80, 79, 78, 77]), b = run(four, 7, [79, 78, 77, 75.2])
  assert.deepEqual(show(progress([a])), [['400 米', 4, 78.5, null]])
  assert.deepEqual(show(progress([a, b])), [['400 米', 4, 77.3, 78.5]])
  const ladder = plan('800m休2分+600m休2分+400m')
  assert.deepEqual(show(progress([run(ladder, 0, [150, 108, 68]), run(ladder, 7, [146, 107, 69])])), [['', 3, 322, 326]])
  assert.deepEqual(progress([run(four, 0, [])]).sums, [])
})

test('rep by rep: by its place in the plan, never against other work', () => {
  const a = run(four, 0, [80, 81, 82, 83])
  const b = run(four, 7, [90, 79, 58, 78], { change: (s) => editRep(addRep(s, { label: '400m', distanceM: 400, kind: 'timed' }, 0, t0), 2, { label: '300m', distanceM: 300 }, t0) })
  assert.deepEqual(pairs(b, a).map((x) => x.last?.timeSec ?? null), [null, 80, null, 82, 83])
  assert.deepEqual(pairs(b, null).map((x) => x.last), [null, null, null, null, null])
})

test('two distances are never averaged together', () => {
  const mixed = plan('1km×2 休2分 + 400m×2 休60s')
  const a = run(mixed, 0, [200, 202, 74, 74]), b = run(mixed, 7, [198, 200, 74.5, 74.5])
  const p = progress([a, b])
  assert.deepEqual([p.headline, p.tone], ['1 公里平均比上次快 2.0 秒，400 米平均慢 0.5 秒', 'plain'])
  assert.equal(progress([a]).headline, '第一次练，1 公里平均 3:21.0，400 米平均 1:14.0')
  assert.equal(progress([a, run(mixed, 7, [198, 200, 73, 73])]).tone, 'faster')
  assert.equal(progress([a, run(mixed, 7, [198, 200, 74, 74])]).headline, '1 公里平均比上次快 2.0 秒，400 米平均持平')
})

test('three distances or more: the same runs added up', () => {
  const ladder = plan('800m休2分+600m休2分+400m')
  const p = progress([run(ladder, 0, [150, 108, 68]), run(ladder, 7, [146, 107, 69])])
  assert.equal(p.headline, '相同的 3 组合计比上次快 4.0 秒')
  assert.ok(p.facts.includes('3 组里 2 组更快'), all(p))
})

test('one long run: its own time, the warm-up never counts', () => {
  const rep = (label, distanceM) => ({ label, distanceM, restSec: 0, kind: 'timed' })
  const tempo = plan('节奏跑', [rep('热身 10 分钟', null), rep('5km', 5000), rep('放松 10 分钟', null)])
  const a = run(tempo, 0, [600, 1197.25, 600])
  assert.equal(progress([a]).headline, '第一次练，5 公里 19:57.25')
  assert.equal(progress([a, run(tempo, 7, [900, 1185, 300])]).headline, '5 公里比上次快 12.25 秒')
  assert.equal(progress([a, run(tempo, 7, [600, 1125.25, 600])]).headline, '5 公里比上次快 1 分 12.0 秒')
  assert.equal(progress([a, run(tempo, 7, [660, 1197.25, 600])]).headline, '5 公里用时和上次持平')
})

test('without a distance a shorter time is not called faster', () => {
  const hill = plan('冲坡', Array.from({ length: 3 }, () => ({ label: '冲坡', distanceM: null, restSec: 90, kind: 'timed' })))
  const p = progress([run(hill, 0, [23, 23, 23]), run(hill, 7, [22, 22.1, 22.2])])
  assert.deepEqual([p.headline, p.tone], ['每组平均用时比上次少 0.9 秒', 'plain'])
  assert.doesNotMatch(all(p), /快|慢/)
  assert.equal(progress([run(hill, 0, [23, 23, 23])]).headline, '第一次练，每组平均 23.0 秒')
})

test('a run by time with kilometre splits is compared by pace', () => {
  const easy = plan('轻松跑', [{ label: '25分', distanceM: null, restSec: 0, kind: 'timed' }])
  const laps = (...sec) => sec.map((timeSec, i) => ({ distanceM: i === 5 ? 200 : 1000, timeSec }))
  const a = run(easy, 0, [{ timeSec: 1500, laps: laps(300, 300, 300, 300, 300) }])
  const b = run(easy, 7, [{ timeSec: 1500, laps: laps(288, 288, 288, 289, 289, 58) }])
  const p = progress([a, b])
  assert.deepEqual([p.headline, p.tone], ['每公里比上次快 11.5 秒', 'faster'])
  assert.ok(p.facts.includes('这次 5.2 公里，上次 5 公里'), all(p))
  assert.ok(p.facts.includes('后半程每公里比前半程慢 1.0 秒'), all(p))
})

test('the coach can choose both lessons', () => {
  const s = [run(four, 0, [80, 80, 80, 80]), run(four, 7, [79, 79, 79, 79]), run(four, 14, [77, 77, 77, 77])]
  assert.equal(progress(s, { against: s[0] }).headline, `比 ${date(s[0])} 那次平均快 3.0 秒`)
  assert.equal(progress(s, { id: s[1].id }).headline, '比上次平均快 1.0 秒')
  assert.equal(progress(s, { id: s[0].id }).headline, '第一次练，400 米平均 1:20.0')
  const p = progress(s, { id: s[2].id, against: s[1] })
  assert.deepEqual([p.current.id, p.previous.id, p.number, p.total], [s[2].id, s[1].id, 3, 3])
})

test('another plan with the same runs is compared only on request, and says so', () => {
  const faster = plan('400m×4 休60s')
  const old = run(four, 0, [80, 80, 80, 80]), now = run(faster, 7, [79, 79, 79, 79])
  assert.equal(progress([old, now], { id: now.id }).headline, '第一次练，400 米平均 1:19.0')
  const p = progress([now], { against: old, name: '「旧版」' })
  assert.equal(p.headline, `比「旧版」${date(old)} 那次平均快 1.0 秒`)
  assert.ok(p.facts.includes('两份计划的间歇不一样'), all(p))
})

test('two students are never compared, even when both are handed in', () => {
  const mine = run(four, 0, [80, 80, 80, 80]), his = run(four, 3, [70, 70, 70, 70], { student: li })
  const now = run(four, 7, [79, 79, 79, 79])
  assert.equal(progress([mine, his, now]).headline, '比上次平均快 1.0 秒')
  assert.equal(progress([mine, his, now]).total, 2)
  assert.equal(progress([mine, now], { against: his }).headline, '比上次平均快 1.0 秒')
})

test('empty and damaged lessons never show NaN', () => {
  assert.equal(progress([]), null)
  const s = run(four, 0, [80, 80, 80, 80])
  for (const reps of [[], [{ label: '', kind: 'timed', change: null, origin: 0 }], s.reps.map((r) => ({ ...r, origin: null, change: 'added' }))]) {
    const p = progress([s, { ...s, id: 'x', startedAt: day(1).toISOString(), reps }])
    assert.doesNotMatch(all(p), /NaN|undefined|null|Infinity/)
    assert.ok(p.headline)
  }
})

test('chart: one place per run of the plan, warm-up and exercises left out', () => {
  const rep = (label, distanceM, more) => ({ label, distanceM, restSec: 60, kind: 'timed', ...more })
  const t = plan('课', [rep('热身', null), rep('400m', 400), rep('400m', 400), rep('平板支撑', null, { kind: 'check', exerciseType: '力量训练' })])
  const a = run(t, 0, [600, 80, 79]), b = run(t, 7, [600, 78, 77])
  const c = repChart([a, b], b, a, 'time')
  assert.equal(c.axis, 'rep')
  assert.deepEqual(c.places.map((p) => p.no), [2, 3])
  assert.deepEqual(c.lines.map((l) => [l.role, l.points.map((p) => p.y)]), [['last', [80, 79]], ['now', [78, 77]]])
})

test('chart: a changed rep is marked; another distance is not drawn as a time', () => {
  const a = run(four, 0, [80, 80, 80, 80])
  const b = run(four, 7, [79, 58, 79], { change: (s) => removeRep(editRep(editRep(s, 1, { label: '300m', distanceM: 300 }, t0), 2, { restSec: 30 }, t0), 3, t0) })
  const now = repChart([a, b], b, a, 'time').lines.at(-1)
  assert.deepEqual(now.points.map((p) => [p.y, p.changed]), [[79, false], [null, true], [79, true], [null, true]])
})

test('chart: distances mixed in one plan are drawn as pace', () => {
  const mixed = plan('1km×2 休2分 + 400m×2 休60s')
  const c = repChart([run(mixed, 0, [200, 202, 72, 74])], null, null, 'time')
  assert.equal(c.measure, 'pace')
  assert.deepEqual(c.lines[0].points.map((p) => p.y), [200, 202, 180, 185])
  assert.deepEqual(c.bands.map((b) => [b.from, b.to, b.label]), [[1, 2, '1 公里'], [3, 4, '400 米']])
})

test('chart: a plan with one run is drawn over the days it was run', () => {
  const t = plan('5km×1')
  const s = [1200, 1190, null, 1180].map((sec, i) => run(t, i * 7, [sec]))
  const c = repChart(s, s[3], s[1], 'time')
  assert.equal(c.axis, 'day')
  assert.deepEqual(c.lines.map((l) => l.points.map((p) => p.y)), [[1200, 1190, null, 1180]])
  assert.deepEqual(c.places.map((p) => p.id), s.map((x) => x.id))
})

test('chart: heart rate, and the older lessons behind', () => {
  const s = [0, 7, 14].map((n, i) => run(four, n, heart([80, 80, 80, 80], 170 + i)))
  const c = repChart(s, s[2], s[1], 'heart')
  assert.deepEqual(c.lines.map((l) => [l.role, l.points[0].y]), [['past', 170], ['last', 171], ['now', 172]])
  assert.equal(repChart(s, s[2], s[1], 'time', { limit: 2 }).lines.length, 2)
  // the two lessons being compared are always drawn
  assert.deepEqual(repChart(s, s[1], s[0], 'time', { limit: 1 }).lines.map((l) => l.role), ['last', 'now'])
})

test('chart: nothing timed, nothing drawn', () => {
  const body = plan('平板支撑 45秒×3 休30秒')
  assert.equal(repChart([run(body, 0, [{ done: true }])], null, null, 'time').lines.length, 0)
})

const spots = (svg) => [...svg.matchAll(/<circle[^>]*cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map((m) => m.slice(1).map(Number))
const texts = (svg) => [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)</g)].map((m) => ({ x: +m[1], y: +m[2], text: m[3] }))
const line = (ys, role = 'now') => ({ label: role, role, points: ys.map((y, i) => ({ x: i + 1, y })) })

test('drawing: the shorter time is the higher point, and the axis says so', () => {
  const svg = lineChartSVG([line([80, 78, 82])], { time: true, ends: ['快', '慢'] })
  const [a, b, c] = spots(svg).map((p) => p[1])
  assert.ok(b < a && a < c, `${b} < ${a} < ${c}`)
  const at = (word) => texts(svg).find((t) => t.text.includes(word)).y
  assert.ok(at('快') < at('慢'))
  // beats per minute go the ordinary way
  const [d, e] = spots(lineChartSVG([line([170, 180])], { ends: ['高', '低'] })).map((p) => p[1])
  assert.ok(e < d)
})

test('drawing: a tenth of a second does not look like a cliff', () => {
  const [a, b] = spots(lineChartSVG([line([78, 78.1])], { time: true, height: 300 })).map((p) => p[1])
  assert.ok(Math.abs(a - b) < 15, `${a} ${b}`)
})

test('drawing: today on top, last time under it, older lessons without dots', () => {
  const svg = lineChartSVG([line([81, 81], 'past'), line([80, 80], 'last'), line([79, 79], 'now')], { time: true })
  assert.equal((svg.match(/<polyline/g) || []).length, 3)
  assert.equal(spots(svg).length, 4)
  assert.ok(svg.lastIndexOf('<polyline') > svg.indexOf('<circle'))
})

test('drawing: thirty places on a phone and a single one', () => {
  const svg = lineChartSVG([line(Array.from({ length: 30 }, (_, i) => 78 + i / 10))], { time: true, width: 330, height: 230 })
  const bottom = Math.max(...texts(svg).map((t) => t.y))
  const numbers = texts(svg).filter((t) => t.y === bottom && /^\d+$/.test(t.text))
  assert.ok(numbers.length > 5 && numbers.every((t, i) => !i || t.x - numbers[i - 1].x >= 18), JSON.stringify(numbers))
  assert.equal(numbers.at(-1).text, '30')
  assert.ok(spots(svg).every(([x, , r]) => x + r <= 330 && x - r >= 0))
  const one = lineChartSVG([line([78])], { time: true, width: 330, height: 230 })
  assert.equal(spots(one).length, 1)
  assert.doesNotMatch(svg + one, /NaN|Infinity|undefined/)
})

test('drawing: distances under the numbers, only where they fit', () => {
  const bands = [{ from: 1, to: 2, label: '1 公里' }, { from: 3, to: 4, label: '<400 米>' }]
  const wide = lineChartSVG([line([200, 202, 180, 185])], { time: true, bands, width: 600 })
  assert.match(wide, /1 公里/)
  assert.match(wide, /&lt;400 米&gt;/)
  assert.doesNotMatch(lineChartSVG([line(Array(30).fill(200))], { time: true, width: 330, bands: [{ from: 1, to: 1, label: '1 公里' }, { from: 2, to: 30, label: '400 米' }] }), /1 公里/)
})
