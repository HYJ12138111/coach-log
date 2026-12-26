import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sessionStats, compareData } from '../js/lib/stats.js'
import { createStudent, createTemplate, startSession, updateRepResult, editRep, removeRep, finishSession } from '../js/lib/model.js'
import { parseQuickPlan } from '../js/lib/quickgen.js'

const t0 = new Date('2026-12-01T08:00:00Z')
const day = (n) => new Date(t0.getTime() + n * 86400000)
const st = createStudent('张三', t0)
const tpl = createTemplate('400', parseQuickPlan('400m×4 休90s'), t0)

function run(n, times, extra = (s) => s) {
  let s = startSession({ student: st, template: tpl, now: day(n) })
  times.forEach((t, i) => { s = updateRepResult(s, i, { timeSec: t, hrEnd: t == null ? null : 180, hrRecover: t == null ? null : 130 }, day(n)) })
  return finishSession(extra(s), { rpe: 7 }, day(n))
}

const noNaN = (obj) => !JSON.stringify(obj, (k, v) => (typeof v === 'number' && Number.isNaN(v) ? 'NaN!' : v)).includes('NaN!')

test('sessionStats basic figures', () => {
  const s = sessionStats(run(0, [80, 79, 78, 77]))
  assert.equal(s.count, 4)
  assert.equal(s.avg, 78.5)
  assert.equal(s.best, 77)
  assert.equal(s.worst, 80)
  assert.equal(s.fade, -2)
  assert.equal(s.avgHrEnd, 180)
  assert.equal(s.avgRecovery, 50)
})

test('sessionStats ignores empty, removed and modified reps', () => {
  const s = sessionStats(run(0, [80, null, 78, 77], (x) => editRep(removeRep(x, 3, t0), 2, { label: '300m', distanceM: 300 }, t0)))
  assert.equal(s.count, 1)
  assert.equal(s.avg, 80)
  assert.equal(s.fade, null)
})

test('sessionStats with nothing filled has nulls and no NaN', () => {
  const s = sessionStats(run(0, []))
  const { actual, ...main } = s
  assert.equal(actual.restAvg, null)
  assert.deepEqual(main, { count: 0, avg: null, best: null, worst: null, fade: null, avgHrEnd: null, avgRecovery: null })
  assert.ok(noNaN(s))
})

test('compareData aligns reps by template position and flags changes', () => {
  const a = run(0, [80, 79, 78, 77])
  const b = run(1, [79, 78, 77, 76], (x) => editRep(removeRep(x, 3, t0), 1, { restSec: 60 }, t0))
  const d = compareData([a, b])
  assert.equal(d.series.length, 2)
  assert.equal(d.series[1].points.length, 4)
  assert.equal(d.series[1].points[3].y, null)
  assert.equal(d.series[1].points[1].changed, true)
  assert.equal(d.series[0].label, '第1次 12-01')
  assert.deepEqual(d.rows[1].changes, ['第2组 休息90s→60s', '少跑1组：第4组 400m'])
  assert.ok(noNaN(d))
})

test('compareData keeps only the latest N and numbers them from the full history', () => {
  const all = Array.from({ length: 8 }, (_, i) => run(i, [80 - i]))
  const d = compareData(all, { limit: 6 })
  assert.deepEqual(d.rows.map((r) => r.number), [3, 4, 5, 6, 7, 8])
  assert.equal(d.series.length, 6)
  assert.equal(compareData(all, { limit: Infinity }).rows.length, 8)
})

test('compareData leaves added reps out of the series', () => {
  const s = run(0, [80])
  const withAdded = { ...s, reps: [...s.reps, { ...s.reps[0], origin: null, change: 'added', timeSec: 30 }] }
  assert.equal(compareData([withAdded]).series[0].points.length, 4)
})

import { addRep } from '../js/lib/model.js'
test('review: reps added in-session (多跑一组, other distance) are left out of the stats', () => {
  const s = run(0, [78, 79, 80, 81], (x) => addRep(addRep(x, { label: '200m', distanceM: 200, restSec: 60, kind: 'timed' }, 4, t0), { label: '200m', distanceM: 200, restSec: 60, kind: 'timed' }, 5, t0))
  const withTimes = { ...s, reps: s.reps.map((r, i) => (i >= 4 ? { ...r, timeSec: 34 + i - 4 } : r)) }
  const st = sessionStats(withTimes)
  assert.equal(st.count, 4)
  assert.equal(st.avg, 79.5)
  assert.equal(st.best, 78)
})
