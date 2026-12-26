process.env.TZ = 'Asia/Shanghai'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createStudent, createTemplate, startSession, updateRepResult, editRep, addRep, removeRep, restoreRep,
  listChanges, finishSession, saveAsNewTemplate, sessionsFor, sessionNumber
} from '../js/lib/model.js'
import { parseQuickPlan } from '../js/lib/quickgen.js'

const now = new Date('2026-12-11T08:30:00Z')
const later = (min) => new Date(now.getTime() + min * 60000)
const zhang = createStudent('张三', now)
const li = createStudent('李四', now)
const tpl = createTemplate('400m×8', parseQuickPlan('400m×8 休90s'), now)
const tplSnapshot = structuredClone(tpl)

test('createStudent trims and rejects blank names', () => {
  assert.equal(createStudent('  王五 ', now).name, '王五')
  assert.throws(() => createStudent('   ', now))
})

test('startSession copies template reps without changes and leaves the template untouched', () => {
  const s = startSession({ student: zhang, template: tpl, now })
  assert.equal(s.reps.length, 8)
  assert.ok(s.reps.every((r, i) => r.change === null && r.origin === i && r.timeSec === null))
  assert.equal(s.status, 'active')
  assert.equal(s.studentId, zhang.id)
  assert.equal(s.templateId, tpl.id)
  assert.equal(s.date, '2026-12-11')
  assert.deepEqual(listChanges(s), [])
  editRep(s, 0, { label: '300m', distanceM: 300 }, now)
  assert.deepEqual(tpl, tplSnapshot)
})

test('startSession uses the local calendar date', () => {
  const s = startSession({ student: zhang, template: tpl, now: new Date('2026-12-11T16:10:00Z') })
  assert.equal(s.date, '2026-12-12')
})

test('blank start has no template and no reps', () => {
  const s = startSession({ student: zhang, template: null, now })
  assert.equal(s.templateId, null)
  assert.deepEqual(s.reps, [])
})

test('editRep marks modification and reverting clears it', () => {
  let s = startSession({ student: zhang, template: tpl, now })
  s = editRep(s, 2, { label: '300m', distanceM: 300 }, now)
  assert.equal(s.reps[2].change, 'modified')
  assert.equal(s.reps[2].original.label, '400m')
  assert.deepEqual(listChanges(s), ['第3组 400m→300m'])
  s = editRep(s, 3, { restSec: 60 }, now)
  assert.deepEqual(listChanges(s), ['第3组 400m→300m', '第4组 休息90s→60s'])
  s = editRep(s, 2, { label: '400m', distanceM: 400 }, now)
  assert.equal(s.reps[2].change, null)
  assert.deepEqual(listChanges(s), ['第4组 休息90s→60s'])
})

test('removeRep keeps template reps as removed; added reps are dropped', () => {
  let s = startSession({ student: zhang, template: tpl, now })
  s = removeRep(s, 7, now)
  assert.equal(s.reps.length, 8)
  assert.equal(s.reps[7].change, 'removed')
  assert.deepEqual(listChanges(s), ['少跑1组：第8组 400m'])
  s = restoreRep(s, 7, now)
  assert.equal(s.reps[7].change, null)
  s = addRep(s, { label: '200m', distanceM: 200, restSec: 60, kind: 'timed' }, 8, now)
  assert.equal(s.reps.length, 9)
  assert.equal(s.reps[8].change, 'added')
  assert.equal(s.reps[8].origin, null)
  assert.deepEqual(listChanges(s), ['加1组：200m'])
  s = removeRep(s, 8, now)
  assert.equal(s.reps.length, 8)
  assert.deepEqual(listChanges(s), [])
})

test('updateRepResult records results without marking changes', () => {
  let s = startSession({ student: zhang, template: tpl, now })
  s = updateRepResult(s, 0, { timeSec: 78.2, hrEnd: 182, hrRecover: 128 }, later(5))
  assert.equal(s.reps[0].timeSec, 78.2)
  assert.equal(s.reps[0].done, true)
  assert.equal(s.reps[0].change, null)
  assert.equal(s.updatedAt, later(5).toISOString())
  assert.deepEqual(listChanges(s), [])
})

test('functions do not mutate their input session', () => {
  const s = startSession({ student: zhang, template: tpl, now })
  const snap = structuredClone(s)
  updateRepResult(s, 0, { timeSec: 70 }, now)
  editRep(s, 1, { restSec: 30 }, now)
  removeRep(s, 2, now)
  assert.deepEqual(s, snap)
})

test('finishSession stores evaluation and marks done', () => {
  const s = finishSession(startSession({ student: zhang, template: tpl, now }), { rpe: 7, stars: 4, note: '后程稳' }, later(60))
  assert.equal(s.status, 'done')
  assert.equal(s.rpe, 7)
  assert.equal(s.stars, 4)
  assert.equal(s.note, '后程稳')
})

test('saveAsNewTemplate moves the session to a new template and leaves the old one alone', () => {
  let s = startSession({ student: zhang, template: tpl, now })
  s = updateRepResult(s, 0, { timeSec: 78 }, now)
  s = removeRep(s, 7, now)
  s = editRep(s, 0, { label: '300m', distanceM: 300 }, now)
  const res = saveAsNewTemplate(s, '300+400×6', now)
  assert.equal(res.template.reps.length, 7)
  assert.equal(res.template.reps[0].label, '300m')
  assert.equal('timeSec' in res.template.reps[0], false)
  assert.equal(res.session.templateId, res.template.id)
  assert.ok(res.session.reps.every((r, i) => r.change === null && r.origin === i))
  assert.equal(res.session.reps[0].timeSec, 78)
  assert.deepEqual(tpl, tplSnapshot)
  const done = finishSession(res.session, {}, now)
  assert.deepEqual(sessionsFor([done], zhang.id, tpl.id), [])
  assert.equal(sessionsFor([done], zhang.id, res.template.id).length, 1)
})

test('sessionsFor keeps students apart and sorts by start time', () => {
  const mk = (st, min) => finishSession(startSession({ student: st, template: tpl, now: later(min) }), {}, later(min + 60))
  const all = [mk(zhang, 300), mk(li, 10), mk(zhang, 10), mk(li, 400), startSession({ student: zhang, template: tpl, now: later(900) })]
  const z = sessionsFor(all, zhang.id, tpl.id)
  assert.equal(z.length, 2)
  assert.ok(z.every((s) => s.studentId === zhang.id))
  assert.ok(z[0].startedAt < z[1].startedAt)
  assert.equal(sessionsFor(all, li.id, tpl.id).length, 2)
  assert.equal(sessionNumber(all, z[1]), 2)
  assert.equal(sessionNumber(all, all[4]), 3)
})
