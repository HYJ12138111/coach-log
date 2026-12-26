import 'fake-indexeddb/auto'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDB, requestPersist } from '../js/store/db.js'

let n = 0
const fresh = () => openDB(`test-${++n}`)

test('put/get round trip and getAll', async () => {
  const db = await fresh()
  await db.put('students', { id: 'a', name: '张三', updatedAt: '1' })
  assert.equal((await db.get('students', 'a')).name, '张三')
  assert.equal((await db.getAll('students')).length, 1)
  assert.equal(await db.get('students', 'missing'), null)
  await db.delete('students', 'a')
  assert.equal((await db.getAll('students')).length, 0)
})

test('sessionsByStudent and activeSession keep students apart', async () => {
  const db = await fresh()
  await db.put('sessions', { id: 's1', studentId: 'a', templateId: 't', status: 'done', startedAt: '1' })
  await db.put('sessions', { id: 's2', studentId: 'a', templateId: null, status: 'active', startedAt: '2' })
  await db.put('sessions', { id: 's3', studentId: 'b', templateId: 't', status: 'active', startedAt: '3' })
  assert.deepEqual((await db.sessionsByStudent('a')).map((s) => s.id).sort(), ['s1', 's2'])
  assert.equal((await db.activeSession('a')).id, 's2')
  assert.equal((await db.activeSession('b')).id, 's3')
  assert.equal(await db.activeSession('c'), null)
})

test('getSettings has defaults', async () => {
  const db = await fresh()
  assert.deepEqual(await db.getSettings(), { id: 'settings', lastBackupAt: null })
  await db.put('settings', { id: 'settings', lastBackupAt: 'x' })
  assert.equal((await db.getSettings()).lastBackupAt, 'x')
})

test('importAll then exportAll returns the same data', async () => {
  const db = await fresh()
  const data = {
    students: [{ id: 'a', name: '张三' }],
    templates: [{ id: 't', name: '400', reps: [] }],
    sessions: [{ id: 's', studentId: 'a', templateId: 't', status: 'done', reps: [] }],
    settings: { id: 'settings', lastBackupAt: '2026' }
  }
  await db.importAll(data)
  assert.deepEqual(await db.exportAll(), data)
})

test('data survives reopening the database', async () => {
  const name = `persist-${++n}`
  const db1 = await openDB(name)
  await db1.put('students', { id: 'a', name: '张三' })
  db1.close()
  const db2 = await openDB(name)
  assert.equal((await db2.get('students', 'a')).name, '张三')
})

test('requestPersist is false without navigator.storage', async () => {
  assert.equal(await requestPersist(), false)
})

test('starting a lesson twice at once gives one lesson per student', async () => {
  const db = await fresh(), lesson = (id, studentId) => ({ id, studentId, status: 'active', startedAt: '2026-12-25T0' + id.length, reps: [] })
  const [a, b, other] = await Promise.all([db.begin(lesson('s', 'a')), db.begin(lesson('ss', 'a')), db.begin(lesson('x', 'b'))])
  assert.equal(a.id, 's')
  assert.equal(b.id, 's')
  assert.equal(other.id, 'x')
  assert.equal((await db.sessionsByStudent('a')).length, 1)
})
