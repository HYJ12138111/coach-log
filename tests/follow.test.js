import test from 'node:test'
import assert from 'node:assert/strict'
import { latestPlan, followPlans, lastTimes } from '../js/lib/follow.js'
import { applyLesson } from '../js/lib/adjust.js'
import { startSession, createTemplate } from '../js/lib/model.js'

const now = new Date('2026-12-22T10:00:00Z')
const rep = (label, distanceM, restSec) => ({ label, distanceM, restSec, kind: 'timed' })
const v = (id, reps, extra = {}) => ({ ...createTemplate('间歇课', reps, now), id, ...extra })
const four = rep('400m', 400, 90), two = rep('200m', 200, 60)
const v1 = v('a', [four, four, two], { archived: true, supersededBy: 'b' })
const v2 = v('b', [four, four, four, two], { archived: true, supersededBy: 'c' })
const v3 = v('c', [four, four, four, four, two])

test('a plan id leads to its newest version', () => {
  assert.equal(latestPlan('a', [v1, v2, v3]), 'c')
  assert.equal(latestPlan('c', [v1, v2, v3]), 'c')
})

test('deleted, unknown and restored plans are left alone, and a loop ends', () => {
  assert.equal(latestPlan('x', [v1]), 'x')
  assert.equal(latestPlan('a', [v1]), 'a')
  assert.equal(latestPlan('a', [{ ...v1, archived: false }, v3]), 'a')
  assert.equal(latestPlan('a', [v1, v2, { ...v3, archived: true }]), 'a')
  assert.equal(latestPlan('a', [v1, { ...v2, supersededBy: 'a' }]), 'a')
})

test('scheduled lessons follow the new version and keep the cue', () => {
  const student = { id: 's', lessons: { '2026-12-22': { id: 'a', cue: '放松' }, '2026-12-23': { id: 'x', cue: '' } } }
  const next = followPlans(student, [v1, v2, v3])
  assert.deepEqual(next.lessons, { '2026-12-22': { id: 'c', cue: '放松' }, '2026-12-23': { id: 'x', cue: '' } })
  assert.equal(student.lessons['2026-12-22'].id, 'a')
  assert.equal(followPlans({ id: 's' }, []).lessons, undefined)
})

test('a lesson adjusted by hand keeps exactly the work set for that day', () => {
  const rows = [{ ...four, origin: 0 }, { ...four, origin: 1, skip: true }, { ...rep('300m', 300, 75), origin: 2 }, { ...two, origin: null }]
  const next = followPlans({ id: 's', lessons: { d: { id: 'a', cue: '', rows } } }, [v1, v2, v3])
  const s = applyLesson(startSession({ student: next, template: v3, now }), next.lessons.d, now)
  const run = s.reps.filter((r) => r.change !== 'removed')
  assert.deepEqual(run.map((r) => [r.label, r.restSec]), [['400m', 90], ['300m', 75], ['200m', 60]])
  assert.deepEqual(run.map((r) => r.origin), [0, null, 4])
  assert.equal(s.reps.filter((r) => r.change === 'removed').length, 3)
})

test('a plan shows its own lessons, newest first, and only finished ones', () => {
  const done = (id, templateId, startedAt, status = 'done') => ({ id, templateId, startedAt, status })
  const mine = [done('1', 'c', '2026-12-01'), done('3', 'c', '2026-12-09'), done('2', 'c', '2026-12-05'), done('4', 'c', '2026-12-20', 'active'), done('5', 'c', '2026-12-21', 'deleted'), done('6', 'x', '2026-12-22')]
  const { own, old } = lastTimes('c', mine, [v1, v2, v3])
  assert.deepEqual(own.map((s) => s.id), ['3', '2', '1'])
  assert.deepEqual(old, [])
  assert.deepEqual(mine.map((s) => s.id), ['1', '3', '2', '4', '5', '6'], 'the list handed in keeps its order')
})

test('a new version without lessons points at those of its older versions, until it has its own', () => {
  const done = (id, templateId, startedAt) => ({ id, templateId, startedAt, status: 'done' })
  const mine = [done('1', 'a', '2026-12-01'), done('2', 'b', '2026-12-05')], all = [v1, v2, v3]
  assert.deepEqual(lastTimes('c', mine, all).old.map((s) => s.id), ['2', '1'])
  assert.deepEqual(lastTimes('c', mine, all).own, [])
  // A fresh list or other plans must never answer with the grouping made for the former ones.
  assert.deepEqual(lastTimes('c', [...mine, done('3', 'c', '2026-12-09')], all).own.map((s) => s.id), ['3'])
  assert.deepEqual(lastTimes('c', [...mine, done('3', 'c', '2026-12-09')], all).old, [])
  assert.deepEqual(lastTimes('c', mine, [v3]).old, [])
})
