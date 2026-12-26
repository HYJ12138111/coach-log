import { test } from 'node:test'
import assert from 'node:assert/strict'
import { later, lessonName, totals, weekOf } from '../js/ui/today.js'
import { readTold } from '../js/ui/narrative.js'
import { parseQuickPlan, summarizeReps } from '../js/lib/quickgen.js'
import { createTemplate } from '../js/lib/model.js'

const now = new Date(2026, 11, 25, 9)
const plan = (id, name, text, more = {}) => ({ ...createTemplate(name, parseQuickPlan(text), now), id, ...more })

test('a week runs Monday to Sunday, also across months, years and clock changes', () => {
  assert.deepEqual(weekOf('2026-12-25'), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'])
  assert.equal(weekOf('2026-12-21')[0], '2026-12-21')
  assert.equal(weekOf('2026-12-27')[0], '2026-12-21')
  assert.deepEqual([weekOf('2027-01-01')[0], weekOf('2027-01-01')[6]], ['2026-12-28', '2027-01-03'])
  assert.equal(later('2027-01-01', -7), '2026-12-25')
  assert.equal(later('2026-02-28', 1), '2026-03-01')
  for (let d = '2026-01-01'; d < '2027-01-10'; d = later(d, 1)) assert.equal(later(later(d, 7), -7), d)
})

test('the week adds up what was really done', () => {
  const rep = (distanceM, done, more = {}) => ({ distanceM, done, change: null, ...more })
  const list = [
    { reps: [rep(400, true), rep(400, true), rep(400, false), rep(400, true, { change: 'removed' })] },
    { reps: [rep(null, true, { exerciseType: '力量训练' }), rep(null, false, { exerciseType: '力量训练' }), rep(1250, true)] }
  ]
  assert.deepEqual(totals(list), { km: 2.05, lessons: 2, sets: 1 })
  assert.deepEqual(totals([]), { km: 0, lessons: 0, sets: 0 })
})

test('a practised plan goes by its newest name', () => {
  const all = [plan('a', '间歇课', '400m×8 休90s', { archived: true, supersededBy: 'b' }), plan('b', '间歇课 加量', '400m×10 休90s')]
  assert.equal(lessonName({ templateId: 'a' }, all), '间歇课 加量')
  assert.equal(lessonName({ templateId: 'b' }, all), '间歇课 加量')
})

test('a name that spells out the work never claims work that was not run', () => {
  const v1 = plan('a', summarizeReps(parseQuickPlan('400m×8 休90s')), '400m×8 休90s', { archived: true, supersededBy: 'b' })
  const v2 = plan('b', summarizeReps(parseQuickPlan('400m×10 休90s')), '400m×10 休90s')
  assert.equal(lessonName({ templateId: 'a' }, [v1, v2]), '400m×8 休90s')
  assert.equal(lessonName({ templateId: 'a' }, [v1, { ...v2, name: '周三间歇' }]), '周三间歇')
})

test('deleted plans keep their name, lessons without a plan still have one', () => {
  assert.equal(lessonName({ templateId: 'a' }, [plan('a', '间歇课', '400m', { archived: true })]), '间歇课')
  assert.equal(lessonName({ templateId: null, blankTitle: '后程支撑' }, []), '后程支撑')
  assert.equal(lessonName({ templateId: 'gone' }, []), '自由记录')
})

test('a told result belongs to the chosen day unless the words name another one', () => {
  const read = (text) => readTold(text, { date: '2026-12-20', now }).date
  assert.equal(read('3个400米，65、66、67秒'), '2026-12-20')
  assert.equal(read('昨天跑了3个400米，65、66、67秒'), '2026-12-24')
  assert.equal(read('前天跑了3个400米，65、66、67秒'), '2026-12-23')
  assert.equal(read('今天跑了3个400米，65、66、67秒'), '2026-12-25')
  assert.equal(read('12月18日 3个400米，65、66、67秒'), '2026-12-18')
  assert.equal(read('12月20日 3个400米，65、66、67秒'), '2026-12-20')
  assert.equal(read('3个400米，65、66、67秒，备注昨天没睡好，今天腿酸'), '2026-12-20')
  assert.equal(readTold('3个400米，65、66、67秒', { now }).date, '2026-12-25')
})

test('what was told is read the same with or without a day', () => {
  const text = '3个400米，成绩65秒、66秒、67秒，间歇90秒、85秒，RPE 8，备注最后一组腿酸'
  const a = readTold(text, { date: '2026-12-20', now }), b = readTold(text, { now })
  assert.deepEqual({ ...a, date: '' }, { ...b, date: '' })
  assert.deepEqual(a.rows.map((r) => r.timeSec), [65, 66, 67])
  assert.throws(() => readTold('不知道', { date: '2026-12-20', now }), /还没认出/)
})
