// The published version first, then this one, on one address and one browser: node tests/e2e/upgrade.mjs <folder of the old version>
// A lesson is in progress while the app updates. Nothing may be lost.
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const { chromium } = createRequire(import.meta.url)('playwright')
const next = fileURLToPath(new URL('../../', import.meta.url))
const old = process.argv[2]
if (!old || !existsSync(join(old, 'sw.js'))) { console.log('usage: node tests/e2e/upgrade.mjs <folder of the old version>'); process.exit(2) }
const release = async (dir) => (await readFile(join(dir, 'sw.js'), 'utf8')).match(/RELEASE = '(\d+)'/)[1]
const [from, to] = [await release(old), await release(next)]
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }

let root = normalize(old + '/'), online = true
const server = createServer(async (req, res) => {
  if (!online) return req.socket.destroy()
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (p.endsWith('/')) p += 'index.html'
  const file = normalize(join(root, p))
  if (!file.startsWith(root)) { res.writeHead(403); return res.end() }
  try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); res.end(body) } catch { res.writeHead(404); res.end() }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://localhost:${server.address().port}/`
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1194, height: 834 }, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai' })
const page = await context.newPage()
page.setDefaultTimeout(20000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()) })
const step = async (name, fn) => { try { await fn(); console.log('ok - ' + name) } catch (e) { console.log('not ok - ' + name); throw e } }
const db = (store) => page.evaluate((name) => new Promise((resolve) => {
  const open = indexedDB.open('coach-log')
  open.onsuccess = () => { const get = open.result.transaction(name).objectStore(name).getAll(); get.onsuccess = () => { open.result.close(); resolve(get.result) } }
}), store)
// Words on the page and what stands in its boxes.
const shown = () => page.evaluate(() => { const main = document.querySelector('main'); return main.innerText + '\n' + [...main.querySelectorAll('input, textarea')].map((i) => i.value).join('\n') })
const sees = async (words) => {
  for (let i = 0; i < 100; i++) { if (words.test(await shown())) return; await page.waitForTimeout(50) }
  assert.match(await shown(), words)
}
const version = () => page.getAttribute('meta[name=app-version]', 'content')

try {
  let before
  await step(`v${from}: a lesson with two times, a running rest and a favourite`, async () => {
    await page.goto(base)
    await page.waitForSelector('#new-student')
    assert.equal(await version(), from)
    for (const name of ['张三', '李四']) {
      if (!(await page.locator('#new-student').count())) { await page.goto(base + '#settings'); await page.waitForSelector('#new-student') }
      await page.fill('#new-student', name)
      await page.click('[data-form="add-student"] button[type=submit]')
      await page.waitForFunction((n) => [...document.querySelectorAll('#student option')].some((o) => o.textContent === n), name)
    }
    await page.selectOption('#student', { label: '张三' })
    await page.goto(base + '#library')
    await page.fill('#new-plan-name', '老计划')
    await page.fill('#new-plan-reps', '400m×5 休120s')
    await page.click('[data-form="new-plan"] [type=submit]')
    await page.locator('[data-library-start]').click()
    await page.waitForSelector('tr.rep')
    for (const [i, time] of ['78.2', '79'].entries()) {
      await page.fill(`tr.rep[data-index="${i}"] input.time`, time)
      await page.press(`tr.rep[data-index="${i}"] input.time`, 'Enter')
      await page.waitForFunction((n) => document.querySelector('.session-head .num')?.textContent.startsWith(n + ' /'), String(i + 1))
    }
    before = await db('sessions')
    assert.equal(before.length, 1)
    assert.equal(before[0].status, 'active')
    const [t] = await db('templates')
    await page.evaluate(([s, t]) => localStorage.setItem('coach-log:pins:' + s, JSON.stringify([t])), [before[0].studentId, t.id])
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.waitForFunction(async () => (await caches.keys()).length > 0)
  })

  await step(`opening the app again moves to v${to}, without clearing anything`, async () => {
    root = next
    await page.goto(base + 'start.html')
    await page.waitForFunction((v) => document.querySelector('meta[name=app-version]')?.content === v, to)
    await page.waitForSelector('main[data-view]')
    await page.waitForFunction(async (v) => { const keys = await caches.keys(); return keys.length === 1 && keys[0].includes('v' + v) }, to)
    assert.deepEqual(await db('sessions'), before)
    assert.equal((await db('students')).length, 2)
  })

  await step('the lesson goes on: both times and the running rest are there', async () => {
    await page.waitForSelector('.live')
    const text = await shown()
    assert.match(text, /老计划/)
    assert.match(text, /1:18\.2/)
    assert.match(await page.locator('#people [data-student][aria-pressed=true]').innerText(), /张三[\s\S]*[01]:\d\d/)
    assert.doesNotMatch(await page.locator('#people [data-student]:not([aria-pressed=true])').innerText(), /\d:\d\d|上课中/)
  })

  await step('the new version works without a connection', async () => {
    online = false
    await page.goto(base)
    await page.waitForSelector('.live')
    assert.equal(await version(), to)
    assert.deepEqual(await db('sessions'), before)
    for (const [view, words] of [['library', /老计划/], ['compare', /成绩|进步|还没有/], ['settings', /张三|备份/]]) {
      await page.click(`.topbar [data-view=${view}]`)
      await page.waitForSelector(`main[data-view=${view}]`)
      await sees(words)
    }
    online = true
  })
  assert.deepEqual(errors, [])
  console.log(`UPGRADE v${from} → v${to} OK`)
} finally { await browser.close(); server.close() }
