import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resultText, sessionStats } from '../js/lib/stats.js'

const rep = (distanceM, timeSec, more = {}) => ({ label: distanceM ? distanceM + 'm' : '热身', distanceM, timeSec, kind: 'timed', change: null, done: timeSec != null, ...more })
const text = (...reps) => resultText({ reps })

test('same distance: the average, one decimal', () => {
  assert.equal(text(rep(400, 78.2), rep(400, 79.41), rep(400, 80)), '平均 1:19.2')
})
test('one run says its distance and exact time, warm-up times stay out', () => {
  assert.equal(text(rep(null, 600), rep(5000, 1185, { label: '5km' }), rep(null, 600)), '5km ' + '19:45.0')
})
test('two distances are never averaged together', () => {
  assert.equal(text(rep(400, 80), rep(400, 78), rep(200, 35)), '400m 1:19.0 · 200m 35.0')
})
test('more distances are cut short, removed reps ignored', () => {
  assert.equal(text(rep(1000, 200, { label: '1km' }), rep(1000, 202, { label: '1km' }), rep(800, 150), rep(600, 110), rep(200, 30, { change: 'removed' })), '1km 3:21.0 · 800m 2:30.0 …')
})
test('without times: how much was done', () => {
  assert.equal(text(rep(null, null, { kind: 'check', done: true }), rep(null, null, { kind: 'check', done: true })), '2 组完成')
  assert.equal(text(rep(400, null)), '没有记录用时')
})
test('extra or changed reps do not move the average of a planned lesson, as on the results page', () => {
  const planned = [0, 1, 2].map((origin) => rep(400, 78, { origin }))
  const extra = rep(400, 95, { origin: null, change: 'added' }), eased = rep(400, 90, { origin: 3, change: 'modified' })
  assert.equal(text(...planned, extra), '平均 1:18.0')
  assert.equal(text(...planned, eased), '平均 1:18.0')
  assert.equal(sessionStats({ reps: [...planned, extra, eased] }).avg, 78)
  // a lesson without a plan counts everything
  assert.equal(text(rep(400, 78, { origin: null, change: 'added' }), rep(400, 80, { origin: null, change: 'added' })), '平均 1:19.0')
})
test('a distance is called what the plan calls it', () => {
  assert.equal(text(rep(1500, 300)), '1500m 5:00.0')
  assert.equal(text(rep(1500, 300, { label: '1.5km' })), '1.5km 5:00.0')
})
