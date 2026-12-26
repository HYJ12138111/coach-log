import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lane, parts } from '../js/ui/lane.js'
import { parseQuickPlan } from '../js/lib/quickgen.js'

test('a lane has one block per rep, longer work is wider and longer rest leaves a wider gap', () => {
  const p = parts(parseQuickPlan('热身10分 + 400m×2 休90s + 200m×2 休30s + 深蹲×2'))
  assert.equal(p.length, 7)
  assert.ok(p[0].size > p[1].size)
  assert.ok(p[1].size > p[3].size)
  assert.ok(p[1].gap > p[3].gap)
  assert.deepEqual(p.map((x) => x.kind), ['easy', 'run', 'run', 'run', 'run', 'body', 'body'])
})

test('dropped reps are left out, finished and current ones are marked', () => {
  const reps = parseQuickPlan('400m×3 休60s').map((r, i) => ({ ...r, done: i === 0, timeSec: i === 0 ? 80 : null, change: i === 1 ? 'removed' : null }))
  const html = lane(reps, { current: 2 })
  assert.equal((html.match(/<i /g) || []).length, 2)
  assert.equal((html.match(/data-done/g) || []).length, 1)
  assert.equal((html.match(/data-now/g) || []).length, 1)
})

test('unusual input never breaks the drawing', () => {
  assert.equal(lane([]), '')
  const html = lane([{ label: '<b>', distanceM: null, restSec: 0, kind: 'check' }, { label: '42.195km', distanceM: 42195, restSec: 0, kind: 'timed' }])
  assert.ok(!html.includes('<b>'))
  assert.ok(!/NaN|Infinity|undefined/.test(html))
  const many = lane(parseQuickPlan(Array(5).fill('100m×50 休10s').join('+')))
  assert.ok((many.match(/<i /g) || []).length <= 120)
})

test('with many reps the rests never crowd out the reps', () => {
  const total = (n) => parts(parseQuickPlan(`400m×${n} 休90s`)).reduce((sum, p) => sum + p.gap, 0)
  assert.ok(total(50) <= 95, String(total(50)))
  assert.equal(parts(parseQuickPlan('400m×8 休90s'))[0].gap, 8)
})
