import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readTime } from '../js/lib/readtime.js'
import { formatDuration } from '../js/lib/time.js'

const at = (distanceM, text, refSec) => { const r = readTime(text, { distanceM, refSec }); return r && formatDuration(r.sec) + (r.odd ? '?' : '') }

test('digits without a colon are read the way this distance is run', () => {
  const table = {
    50: { 72: '7.2', 720: '7.2', 85: '8.5' },
    100: { 13: '13.0', 135: '13.5', 1352: '13.52', 162: '16.2' },
    200: { 40: '40.0', 312: '31.2', 405: '40.5', 3123: '31.23' },
    300: { 482: '48.2', 552: '55.2', 58: '58.0', 110: '1:10.0', 1102: '1:10.2' },
    400: { 65: '1:05.0', 78: '1:18.0', 105: '1:05.0', 118: '1:18.0', 782: '1:18.2', 1182: '1:18.2', 650: '1:05.0', 659: '1:05.9', 6523: '1:05.23', 10523: '1:05.23', 200: '2:00.0', 1000: '1:00.0' },
    600: { 145: '1:45.0', 958: '1:35.8', 1458: '1:45.8' },
    800: { 235: '2:35.0', 2352: '2:35.2', 1582: '1:58.2', 159: '1:59.0' },
    1000: { 304: '3:04.0', 3042: '3:04.2', 30421: '3:04.21', 415: '4:15.0', 2598: '2:59.8' },
    1500: { 512: '5:12.0', 5121: '5:12.1' },
    3000: { 955: '9:55.0', 1053: '10:53.0', 10532: '10:53.2', 10: '10:00.0' },
    5000: { 1930: '19:30.0', 19304: '19:30.4', 20: '20:00.0' },
    10000: { 4230: '42:30.0', 10530: '1:05:30.0' },
    21097: { 14530: '1:45:30.0' }
  }
  for (const [distance, cases] of Object.entries(table)) {
    for (const [typed, want] of Object.entries(cases)) assert.equal(at(Number(distance), typed), want, `${distance}m ${typed}`)
  }
})

test('the last time for the same rep decides between two possible readings', () => {
  // 3:52 is a slow walk over 300 m and 35.2 is a fast run: both exist
  assert.equal(at(300, '352', 44), '35.2')
  assert.equal(at(300, '352', 220), '3:52.0')
  // no distance, only a previous result
  assert.equal(at(null, '1182', 80), '1:18.2')
  assert.equal(at(null, '230', 140), '2:30.0')
})

test('a colon or a decimal point is always taken literally', () => {
  for (const [typed, want] of [['1:18.2', '1:18.2'], ['78,2', '1:18.2'], ['78.2', '1:18.2'], ['1：18', '1:18.0'], ['0:59.99', '59.99'], ['118.0', '1:58.0']]) assert.equal(at(400, typed), want, typed)
})

test('without anything to compare with, digits are a clock and must be checked', () => {
  assert.equal(at(null, '90'), '1:30.0')
  assert.equal(at(undefined, '45'), '45.0')
  assert.equal(at(undefined, '130'), '1:30.0?')
  assert.equal(at(undefined, '3000'), '30:00.0?')
  assert.equal(at(undefined, '165'), '2:45.0?')
})

test('whole seconds are understood when the last time says so', () => {
  assert.equal(at(800, '159', 160), '2:39.0')
  assert.equal(at(800, '161', 160), '2:41.0')
  assert.equal(at(1000, '199', 200), '3:19.0')
  assert.equal(at(1000, '200', 200), '3:20.0')
  assert.equal(at(null, '130', 130), '2:10.0')
  // the usual way of typing still wins for the usual runner
  assert.equal(at(800, '159', 121), '1:59.0')
  assert.equal(at(400, '118', 79), '1:18.0')
})

test('two readings that fit about as well are shown for checking', () => {
  assert.equal(at(800, '159', 138), '1:59.0?')
  assert.equal(at(400, '125', 105), '1:25.0?')
})

test('far from the last time is shown for checking', () => {
  assert.equal(at(400, '55', 80), '55.0?')
  assert.equal(at(400, '85', 80), '1:25.0')
})

test('faster than anybody runs this distance is never the reading', () => {
  assert.equal(at(400, '400'), '4:00.0?')
  assert.equal(at(800, '728'), '7:28.0?')
  assert.equal(at(200, '205'), '20.5')
})

test('over an hour can be typed in minutes', () => {
  assert.equal(at(10000, '6612', 3960), '1:06:12.0')
  assert.equal(at(10000, '7030'), '1:10:30.0')
})

test('raw seconds are still understood when no clock reading fits', () => {
  assert.equal(at(1000, '190'), '3:10.0') // 1:90 does not exist, 19.0 is impossible
  assert.equal(at(800, '165'), '2:45.0') // 1:65 does not exist, 16.5 is impossible
})

test('an impossible time is reported, not hidden', () => {
  assert.equal(at(400, '9'), '9.0?')
  assert.equal(at(400, '11'), '11.0?')
  assert.equal(at(400, '9:59.0'), '9:59.0?')
  assert.equal(readTime('78', { distanceM: 400 }).odd, false)
})

test('nothing usable gives null', () => {
  for (const t of ['', '  ', 'abc', '0', '000', '1:75', '1:2:3:4', null, undefined, '123456789']) assert.equal(readTime(t, { distanceM: 400 }), null, String(t))
})
