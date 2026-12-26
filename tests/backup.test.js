process.env.TZ = 'Asia/Shanghai'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildBackup, validateBackup, mergeBackup, sessionsToCSV, backupFileName } from '../js/lib/backup.js'
import { createStudent, createTemplate, startSession, updateRepResult, removeRep, finishSession } from '../js/lib/model.js'
import { parseQuickPlan } from '../js/lib/quickgen.js'

const t0 = new Date('2026-12-11T08:00:00Z')
const t1 = new Date('2026-12-12T08:00:00Z')
const st = createStudent('张三', t0)
const tpl = createTemplate('400', parseQuickPlan('400m×2 休90s'), t0)
let s = startSession({ student: st, template: tpl, now: t0 })
s = updateRepResult(s, 0, { timeSec: 78.2, hrEnd: 182, hrRecover: 128 }, t0)
s = removeRep(s, 1, t0)
s = finishSession(s, { rpe: 7, stars: 4, note: '前程快,后程稳 "好"' }, t0)
const data = { students: [st], templates: [tpl], sessions: [s], settings: { id: 'settings', lastBackupAt: null } }

test('buildBackup tags app and version', () => {
  const b = buildBackup(data, t1)
  assert.equal(b.app, 'coach-log')
  assert.equal(b.version, 1)
  assert.equal(b.exportedAt, t1.toISOString())
  assert.equal(b.sessions.length, 1)
})

test('validateBackup rejects foreign or newer files', () => {
  assert.throws(() => validateBackup({}), /不是本应用的备份文件/)
  assert.throws(() => validateBackup({ app: 'coach-log', version: 1, students: [] }), /不是本应用的备份文件/)
  assert.throws(() => validateBackup({ ...buildBackup(data, t1), version: 2 }), /备份版本过新/)
  validateBackup(JSON.parse(JSON.stringify(buildBackup(data, t1))))
})

test('merging the same backup twice adds nothing the second time', () => {
  const empty = { students: [], templates: [], sessions: [], settings: { id: 'settings', lastBackupAt: null } }
  const first = mergeBackup(empty, buildBackup(data, t1))
  assert.equal(first.added, 3)
  const second = mergeBackup(first.merged, buildBackup(data, t1))
  assert.equal(second.added, 0)
  assert.equal(second.updated, 0)
  assert.equal(second.skipped, 3)
  assert.equal(second.merged.sessions.length, 1)
})

test('older incoming records do not overwrite newer local ones', () => {
  const newer = { ...s, note: '本地新', updatedAt: t1.toISOString() }
  const local = { ...data, sessions: [newer] }
  const r = mergeBackup(local, buildBackup(data, t0))
  assert.equal(r.merged.sessions[0].note, '本地新')
  const r2 = mergeBackup(data, buildBackup({ ...data, sessions: [newer] }, t1))
  assert.equal(r2.updated, 1)
  assert.equal(r2.merged.sessions[0].note, '本地新')
})

test('lastBackupAt keeps the newer value', () => {
  const local = { ...data, settings: { id: 'settings', lastBackupAt: t0.toISOString() } }
  const inc = buildBackup({ ...data, settings: { id: 'settings', lastBackupAt: t1.toISOString() } }, t1)
  assert.equal(mergeBackup(local, inc).merged.settings.lastBackupAt, t1.toISOString())
})

test('CSV has BOM, one row per rep, quoting and change column', () => {
  const csv = sessionsToCSV([s], [st], [tpl])
  assert.equal(csv[0], '﻿')
  const lines = csv.slice(1).trim().split('\r\n')
  assert.equal(lines[0], '日期,学生,计划,第几组,内容,距离m,计划休息s,用时s,实际间歇s,整课用时s,即刻心率,休息末心率,改动,RPE,状态星级,本课备注')
  assert.equal(lines.length, 3)
  assert.ok(lines[1].startsWith('2026-12-11,张三,400,1,400m,400,90,78.2,,78.2,182,128,,7,4,'))
  assert.ok(lines[1].endsWith('"前程快,后程稳 ""好"""'))
  assert.match(lines[2], /,删除,/)
})

test('backupFileName uses local time', () => {
  assert.equal(backupFileName(new Date('2026-12-11T15:45:00Z')), 'coach-log-backup-20261211-2345.json')
})
