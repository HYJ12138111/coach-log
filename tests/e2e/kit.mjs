// Shared by the page tests: a static server, one browser, seeded records, and common checks.
//   const kit = await start(); await kit.device('ipad', async (t) => { ... }); await kit.end()
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright')
const root = fileURLToPath(new URL('../../', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
export const SCREENS = {
  ipad: { width: 1194, height: 834 }, 'ipad-big': { width: 1366, height: 1024 }, 'ipad-tall': { width: 834, height: 1194 }, phone: { width: 390, height: 844 }
}

// ---------- records ----------
const iso = (daysAgo, hour = 16, min = 0) => { const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(hour, min, 0, 0); return d }
export const localDay = (daysAgo = 0) => { const d = iso(daysAgo); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') }
const run = (label, distanceM, restSec, more = {}) => ({ label, distanceM, restSec, kind: 'timed', ...more })
const same = (n, rep) => Array.from({ length: n }, () => ({ ...rep }))
export const plans = {
  t400: { name: '400 米间歇', reps: same(8, run('400m', 400, 90)) },
  sets: { name: '两大组 300 米', reps: [1, 2].flatMap((setNo) => same(4, run('300m', 300, 45, { setNo })).map((r, i) => (i === 3 && setNo === 1 ? { ...r, restSec: 180 } : r))) },
  tempo: { name: '节奏跑 5 公里', reps: [run('热身 10 分钟', null, 60), run('5km', 5000, 120), run('放松 10 分钟', null, 0)] },
  body: { name: '核心力量', reps: same(3, { label: '平板支撑 45秒', distanceM: null, restSec: 30, kind: 'check', exerciseType: '力量训练' }) }
}
const times = { t400: [79.4, 78.9, 80.1, 79.6, 80.3, 79.9, 80.5, 78.2], sets: [52.1, 51.8, 52.6, 53, 52.2, 52.9, 53.4, 51.5], tempo: [600, 1185, 600] }

export function lesson({ id, student, plan, daysAgo, gain = 0, status = 'done', done = Infinity, hr = false, rpe = 7, stars = 4, note = '' }) {
  const start = iso(daysAgo), t = plans[plan]
  return {
    id, studentId: student, templateId: plan, date: localDay(daysAgo), startedAt: start.toISOString(), updatedAt: start.toISOString(), status,
    rpe: status === 'done' ? rpe : null, stars: status === 'done' ? stars : null, note, elapsedSec: null, cue: '',
    reps: t.reps.map((r, i) => {
      const ok = i < done, timed = r.kind === 'timed'
      return { ...r, origin: i, change: null, original: { label: r.label, distanceM: r.distanceM, restSec: r.restSec, kind: r.kind, ...(r.setNo ? { setNo: r.setNo } : {}), ...(r.exerciseType ? { exerciseType: r.exerciseType } : {}) }, timeSec: ok && timed ? Math.round((times[plan][i] - gain) * 10) / 10 : null, hrEnd: ok && hr ? 172 + (i % 5) : null, hrRecover: ok && hr ? 126 + (i % 6) : null, actualRestSec: null, laps: null, note: '', done: ok }
    })
  }
}
// Two students, four plans, five weeks of lessons. 李四 only ran the 300s, so mixing would show at once.
export function records({ active = null, lessons = {} } = {}) {
  const at = (n) => iso(60 - n).toISOString()
  return {
    students: [
      { id: 'zhang', name: '张三', archived: false, createdAt: at(0), updatedAt: at(0), lessons },
      { id: 'li', name: '李四', archived: false, createdAt: at(1), updatedAt: at(1) }
    ],
    templates: Object.entries(plans).map(([id, t], i) => ({ id, name: t.name, reps: t.reps, archived: false, createdAt: at(i), updatedAt: at(i) })),
    sessions: [
      lesson({ id: 's1', student: 'zhang', plan: 't400', daysAgo: 28, hr: true }), lesson({ id: 's2', student: 'zhang', plan: 't400', daysAgo: 21, gain: 0.8, hr: true, rpe: 8 }),
      lesson({ id: 's3', student: 'zhang', plan: 't400', daysAgo: 9, gain: 2, hr: true, note: '最后两组明显吃力' }), lesson({ id: 's4', student: 'zhang', plan: 'tempo', daysAgo: 5 }),
      lesson({ id: 's5', student: 'zhang', plan: 'body', daysAgo: 2, rpe: 5 }),
      lesson({ id: 's6', student: 'li', plan: 'sets', daysAgo: 12 }), lesson({ id: 's7', student: 'li', plan: 'sets', daysAgo: 3, gain: 1.1 }),
      ...(active ? [active] : [])
    ],
    settings: [{ id: 'settings', lastBackupAt: new Date().toISOString() }]
  }
}

// ---------- browser ----------
export async function start() {
  const server = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (p.endsWith('/')) p += 'index.html'
    const file = normalize(join(root, p))
    if (!file.startsWith(root)) { res.writeHead(403); return res.end() }
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body) } catch { res.writeHead(404); res.end() }
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://localhost:${server.address().port}/`
  const browser = await chromium.launch()
  const SHOTS = process.env.SHOTS || ''
  if (SHOTS) await mkdir(SHOTS, { recursive: true })

  /* Runs fn on one screen with its own storage. data: records() or null for a first visit.
     t: { page, base, step, shot, read, db, overflow, errors } */
  async function device(screen, fn, { data = records(), hash = '', worker = false } = {}) {
    const name = typeof screen === 'string' ? screen : `${screen.width}x${screen.height}`
    const context = await browser.newContext({ viewport: SCREENS[screen] || screen, hasTouch: true, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', acceptDownloads: true, serviceWorkers: worker ? 'allow' : 'block' })
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    const shot = async (label, options = {}) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${label}.png`, ...options }) }
    const read = () => page.locator('main').innerText()
    // Everything stored, straight from IndexedDB.
    const db = (store) => page.evaluate((name) => new Promise((resolve, reject) => {
      const open = indexedDB.open('coach-log')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => { const get = open.result.transaction(name).objectStore(name).getAll(); get.onsuccess = () => { open.result.close(); resolve(get.result) } }
    }), store)
    const step = async (label, run) => {
      try { await run(); console.log(`ok - ${name}: ${label}`) } catch (e) {
        console.log(`not ok - ${name}: ${label}`)
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-FAIL.png` }).catch(() => {})
        throw e
      }
    }
    // Elements wider than the screen, text cut off in its box, and buttons too small for a finger.
    const overflow = () => page.evaluate(() => {
      const out = [], wide = document.documentElement.clientWidth
      if (document.documentElement.scrollWidth > wide + 1) out.push('page scrolls sideways: ' + document.documentElement.scrollWidth + ' > ' + wide)
      for (const e of document.querySelectorAll('main *, .topbar *, dialog[open] *')) {
        const r = e.getBoundingClientRect(), s = getComputedStyle(e)
        if (!r.width || !r.height || s.visibility === 'hidden' || e.closest('svg') && e.tagName !== 'svg') continue
        const label = e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ').join('.') : '') + ' "' + (e.textContent || '').trim().slice(0, 24) + '"'
        if (s.overflowX === 'hidden' && s.textOverflow !== 'ellipsis' && s.webkitLineClamp === 'none' && s.clip === 'auto' && !e.classList.contains('lane') && e.scrollWidth > e.clientWidth + 2) out.push('cut off: ' + label)
        if ((e.matches('button,summary,select,textarea,a.btn,.tabs a') || e.matches('input') && !/checkbox|radio|file|range/.test(e.type)) && !e.disabled && (r.height < 43.5 || r.width < 43.5)) out.push(`small ${e.tagName.toLowerCase()} ${Math.round(r.width)}×${Math.round(r.height)}: ` + label)
      }
      return [...new Set(out)]
    })
    try {
      await page.goto(base)
      await page.waitForSelector('main[data-view]')
      if (data) {
        await page.evaluate((data) => new Promise((resolve, reject) => {
          const open = indexedDB.open('coach-log')
          open.onsuccess = () => {
            const tx = open.result.transaction(Object.keys(data), 'readwrite')
            for (const [store, rows] of Object.entries(data)) for (const row of rows) tx.objectStore(store).put(row)
            tx.oncomplete = () => { open.result.close(); localStorage.setItem('coach-log:student', data.students[0].id); resolve() }
            tx.onerror = () => reject(tx.error)
          }
        }), data)
      }
      await page.goto(base + (hash ? '#' + hash : ''))
      if (data || hash) await page.reload()
      await page.waitForSelector('main[data-view]')
      await page.waitForFunction(() => document.querySelector('main').childElementCount > 0)
      await fn({ page, base, step, shot, read, db, overflow, errors, context })
      if (errors.length) throw new Error(`${name}: console errors: ` + errors.join(' | '))
    } finally { await context.close() }
  }
  return { device, base, browser, end: async () => { await browser.close(); server.close() } }
}
