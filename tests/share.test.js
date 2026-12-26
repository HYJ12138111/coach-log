import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deliverFile } from '../js/lib/share.js'

const file = { name: 'x.json' }
const err = (name) => Object.assign(new Error(name), { name })
const fakeNav = (shareImpl) => ({ canShare: () => true, share: shareImpl })

test('shared when the share sheet resolves', async () => {
  let downloaded = false
  assert.equal(await deliverFile(file, fakeNav(async () => {}), () => { downloaded = true }), 'shared')
  assert.equal(downloaded, false)
})

test('cancelled when the coach closes the share sheet', async () => {
  assert.equal(await deliverFile(file, fakeNav(async () => { throw err('AbortError') }), () => {}), 'cancelled')
})

test('review: blocked (not a silent download) when the share call is refused', async () => {
  let downloaded = false
  assert.equal(await deliverFile(file, fakeNav(async () => { throw err('NotAllowedError') }), () => { downloaded = true }), 'blocked')
  assert.equal(downloaded, false)
})

test('downloads only where file sharing is not available at all', async () => {
  let downloaded = false
  assert.equal(await deliverFile(file, {}, () => { downloaded = true }), 'downloaded')
  assert.equal(downloaded, true)
})
