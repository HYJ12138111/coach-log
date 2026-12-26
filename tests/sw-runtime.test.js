// Runs sw.js in a sandbox with fake caches/fetch to check its behaviour, not its wording.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const SRC = readFileSync(new URL('../sw.js', import.meta.url), 'utf8')
const SCOPE = 'https://coach.example/coach-log/'
const RELEASE = SRC.match(/const RELEASE = '(\d+)'/)[1]

function load({ fetchImpl, cacheNames = [], fastTimers = true } = {}) {
  const handlers = {}
  const stores = new Map(cacheNames.map((n) => [n, new Map()]))
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map())
      const m = stores.get(name)
      return { async addAll(reqs) { for (const r of reqs) m.set(r.url, new Response('cached ' + r.url)) }, async put(k, v) { m.set(k, v) } }
    },
    async keys() { return [...stores.keys()] },
    async delete(name) { return stores.delete(name) },
    async match(url, { cacheName } = {}) {
      const names = cacheName ? [cacheName] : [...stores.keys()]
      for (const n of names) { const hit = stores.get(n)?.get(url); if (hit) return hit.clone() }
      return undefined
    }
  }
  const self = {
    registration: { scope: SCOPE },
    addEventListener: (type, fn) => { handlers[type] = fn },
    skipWaiting: async () => {},
    clients: { claim: async () => {} }
  }
  const ctx = {
    self, caches, fetch: fetchImpl, URL, Request, Response, AbortController, Promise,
    setTimeout: fastTimers ? (fn) => setTimeout(fn, 5) : setTimeout, clearTimeout
  }
  vm.runInNewContext(SRC, ctx)
  const run = async (type, event) => {
    let waited, responded
    const ev = { ...event, waitUntil: (p) => { waited = p }, respondWith: (p) => { responded = p } }
    handlers[type](ev)
    if (waited) await waited
    return responded
  }
  return { run, stores }
}

const navigate = (url) => ({ request: { method: 'GET', url, mode: 'navigate' } })

test('a hanging network on navigation falls back to the cached app instead of waiting forever', async () => {
  const hang = (req, init) => new Promise((resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
  })
  const sw = load({ fetchImpl: hang })
  await sw.run('install', {})
  const res = await Promise.race([
    sw.run('fetch', navigate(SCOPE)),
    new Promise((r) => setTimeout(() => r('still waiting'), 1500))
  ])
  assert.notEqual(res, 'still waiting', 'navigation never gave up on the network')
  assert.equal(await (await res).text(), `cached ${SCOPE}index.html?v=${RELEASE}`)
})

test('a working network still serves the live page', async () => {
  const sw = load({ fetchImpl: async () => new Response('live page') })
  await sw.run('install', {})
  const res = await sw.run('fetch', navigate(SCOPE))
  assert.equal(await res.text(), 'live page')
})

test('offline navigation to start.html serves the cached start page, not the app', async () => {
  const sw = load({ fetchImpl: async () => { throw new TypeError('offline') } })
  await sw.run('install', {})
  const res = await sw.run('fetch', navigate(SCOPE + 'start.html'))
  assert.equal(await res.text(), `cached ${SCOPE}start.html?v=${RELEASE}`)
})

test('activate removes every older coach-log cache and keeps unrelated ones', async () => {
  const sw = load({
    fetchImpl: async () => new Response(''),
    cacheNames: ['coach-log-v1', 'coach-log-v8-navigation', 'coach-log-v99-future-name', 'someone-else']
  })
  await sw.run('install', {})
  await sw.run('activate', {})
  const left = [...sw.stores.keys()].sort()
  assert.equal(left.filter((k) => k.startsWith('coach-log-')).length, 1, `left: ${left}`)
  assert.ok(left.includes('someone-else'))
})
