import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseQuickPlan } from '../js/lib/quickgen.js'

const rep400 = { label: '400m', distanceM: 400, restSec: 90, kind: 'timed' }

test('400m×8 休90s expands to eight reps', () => {
  assert.deepEqual(parseQuickPlan('400m×8 休90s'), Array(8).fill(rep400))
})

test('accepts x X * × and several rest notations', () => {
  for (const t of ['400mx8 休90', '400米X8 休1:30', '400m*8休1分30', '400m×8 休90秒']) {
    assert.deepEqual(parseQuickPlan(t), Array(8).fill(rep400), t)
  }
})

test('combines segments with + , ， and newlines', () => {
  const reps = parseQuickPlan('200m×4 休60s + 400m×2 休120s')
  assert.equal(reps.length, 6)
  assert.equal(reps[4].restSec, 120)
  assert.equal(reps[0].distanceM, 200)
  assert.equal(parseQuickPlan('200m×2，300m\n100m').length, 4)
})

test('single rep without count or rest', () => {
  assert.deepEqual(parseQuickPlan('1000m')[0], { label: '1000m', distanceM: 1000, restSec: 0, kind: 'timed' })
})

test('km distances convert to metres', () => {
  const r = parseQuickPlan('1.2km×3 休3分')
  assert.equal(r[0].distanceM, 1200)
  assert.equal(r[0].label, '1.2km')
  assert.equal(r[0].restSec, 180)
  assert.equal(parseQuickPlan('3公里')[0].distanceM, 3000)
})

test('items without distance become check reps', () => {
  assert.deepEqual(parseQuickPlan('高抬腿×3 休30s')[0], { label: '高抬腿', distanceM: null, restSec: 30, kind: 'check' })
})

test('rejects empty, zero count and over 50', () => {
  assert.throws(() => parseQuickPlan(''), /无法识别/)
  assert.throws(() => parseQuickPlan('400m×0'), /无法识别/)
  assert.throws(() => parseQuickPlan('400m×51'), /无法识别/)
})

import { summarizeReps } from '../js/lib/quickgen.js'
test('summarizeReps round-trips quick plan text', () => {
  assert.equal(summarizeReps(parseQuickPlan('400m×8 休90s + 200m')), '400m×8 休90s + 200m')
  assert.equal(summarizeReps([]), '')
})
