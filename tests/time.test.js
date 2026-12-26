process.env.TZ = 'Asia/Shanghai'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDuration, formatDuration, localDate, readable } from '../js/lib/time.js'
import { newId } from '../js/lib/ids.js'

test('parseDuration accepts m:ss.s, seconds, comma decimals and h:mm:ss', () => {
  assert.equal(parseDuration('1:18.2'), 78.2)
  assert.equal(parseDuration('78.2'), 78.2)
  assert.equal(parseDuration('78,2'), 78.2)
  assert.equal(parseDuration(' 78 '), 78)
  assert.equal(parseDuration('2:05:00'), 7500)
  assert.equal(parseDuration('0:59.99'), 59.99) // v9 keeps hundredths
  assert.equal(parseDuration('12.345'), 12.35)
})

test('parseDuration returns null for empty or invalid input', () => {
  for (const bad of ['', '  ', 'abc', '-5', '1:75', '1:2:3:4', '7..2', null, undefined]) {
    assert.equal(parseDuration(bad), null, String(bad))
  }
})

test('formatDuration shows seconds under a minute and m:ss.s above', () => {
  assert.equal(formatDuration(58.3), '58.3')
  assert.equal(formatDuration(78.2), '1:18.2')
  assert.equal(formatDuration(60), '1:00.0')
  assert.equal(formatDuration(7500), '2:05:00.0')
  assert.equal(formatDuration(12.34), '12.34')
  assert.equal(formatDuration(78.25), '1:18.25')
  assert.equal(formatDuration(null), '')
})

test('localDate uses device local time, not UTC', () => {
  assert.equal(localDate(new Date('2026-12-11T15:30:00Z')), '2026-12-11')
  assert.equal(localDate(new Date('2026-12-11T16:30:00Z')), '2026-12-12')
})

test('newId returns unique strings', () => {
  const a = newId(), b = newId()
  assert.equal(typeof a, 'string')
  assert.notEqual(a, b)
})

test('review: zero or effectively zero durations are rejected', () => {
  assert.equal(parseDuration('0'), null)
  assert.equal(parseDuration('0:00'), null)
  assert.equal(parseDuration('0.0'), null)
  assert.equal(parseDuration('0.004'), null)
})

test('readable turns stored clock labels into words and leaves the rest alone', () => {
  assert.equal(readable('00:25:00'), '25分')
  assert.equal(readable('半跪髋屈肌拉伸 每侧 00:00:30'), '半跪髋屈肌拉伸 每侧 30秒')
  assert.equal(readable('00:01:30 → 01:05:00'), '1分30秒 → 1小时5分')
  assert.equal(readable('400m'), '400m')
  assert.equal(readable('00:00:00'), '00:00:00')
  assert.equal(readable(null), '')
})
