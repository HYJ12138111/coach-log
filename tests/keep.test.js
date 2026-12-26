import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { recall, remember, forget, sweep } from '../js/lib/keep.js'

// Object.keys() of a real Storage lists its entries; do the same here.
class Store {
  getItem(k) { return Object.hasOwn(this, k) ? this[k] : null }
  setItem(k, v) { this[k] = String(v) }
  removeItem(k) { delete this[k] }
}
beforeEach(() => { globalThis.localStorage = new Store(); globalThis.sessionStorage = new Store() })

test('marks written by the former version are still read', () => {
  sessionStorage.setItem('coach-log:rest:a', JSON.stringify({ index: 1, endAt: 5 }))
  assert.deepEqual(recall('rest', 'a'), { index: 1, endAt: 5 })
  assert.equal(recall('rest', 'b'), null)
})
test('a new mark replaces the former one, clearing removes both', () => {
  sessionStorage.setItem('coach-log:rest:a', JSON.stringify({ index: 1, endAt: 5 }))
  remember('rest', 'a', { index: 2, endAt: 9 })
  assert.deepEqual(recall('rest', 'a'), { index: 2, endAt: 9 })
  assert.equal(sessionStorage.getItem('coach-log:rest:a'), null)
  remember('rest', 'a', null)
  assert.equal(recall('rest', 'a'), null)
})
test('forget clears one lesson only', () => {
  for (const id of ['a', 'b']) for (const kind of ['rest', 'watch', 'typed']) remember(kind, id, { x: id })
  forget('a')
  assert.equal(recall('watch', 'a'), null)
  assert.deepEqual(recall('watch', 'b'), { x: 'b' })
})
test('sweep drops marks of lessons that no longer run and nothing else', () => {
  localStorage.setItem('coach-log:student', 'zhang')
  localStorage.setItem('coach-log:pins:zhang', '[]')
  remember('rest', 'gone', { x: 1 }); remember('typed', 'on', { x: 2 })
  sweep(['on'])
  assert.equal(recall('rest', 'gone'), null)
  assert.deepEqual(recall('typed', 'on'), { x: 2 })
  assert.equal(localStorage.getItem('coach-log:student'), 'zhang')
  assert.equal(localStorage.getItem('coach-log:pins:zhang'), '[]')
})
test('damaged or blocked storage never throws', () => {
  localStorage.setItem('coach-log:rest:a', '{oops')
  assert.equal(recall('rest', 'a'), null)
  delete globalThis.localStorage; delete globalThis.sessionStorage
  assert.equal(recall('rest', 'a'), null)
  remember('rest', 'a', { x: 1 })
  sweep([])
})
