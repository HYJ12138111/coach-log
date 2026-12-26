// One coach, two students, from the first visit to the third lesson, without test records:
//   node tests/e2e/smoke.mjs   (SHOTS=<dir> saves pictures)
// Each page has its own suite (today, live, closing, plans, results, settings, plan-editor); this one walks across them.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { start } from './kit.mjs'

const kit = await start()

async function walk(screen) {
  await kit.device(screen, async (t) => {
    const { page, step, context } = t
    const text = () => page.locator('main').innerText()
    const to = async (view) => { await page.click(`.topbar [data-view="${view}"]`); await page.waitForSelector(`main[data-view="${view}"]`) }
    const person = (name) => page.locator('#people [data-student]', { hasText: name })
    const now = () => page.locator('#people [aria-pressed=true]').innerText()
    const sessions = () => t.db('sessions'), active = async () => (await sessions()).find((s) => s.status === 'active')
    const row = (i) => page.locator(`[data-row="${i}"]`)
    const go = page.locator('.lv-go')
    const until = async (test, what) => {
      for (let i = 0; i < 100; i++) { const s = await active(); if (s && test(s)) return s; await page.waitForTimeout(30) }
      assert.fail(`never stored: ${what} ${JSON.stringify((await active())?.reps.map((r) => r.timeSec))}`)
    }
    // Digits on the pad and one tap, the way a result is entered beside the track.
    const record = async (i, digits, seconds) => {
      for (const k of digits) await page.locator(`.lv-pad [data-key="${k}"]`).click()
      await go.click()
      await until((s) => s.reps[i].timeSec === seconds, `${digits} → ${seconds}`)
      await page.waitForTimeout(430)
    }
    const startPlan = async (name) => { await to('record'); await page.locator('.plan', { hasText: name }).locator('[data-go]').click(); await page.waitForSelector('.live') }
    const finish = async ({ rpe, stars, name }) => {
      await page.locator('.lv-head [data-do=finish]').click()
      await page.waitForSelector('.closing[open]')
      await page.click(`.closing [data-rpe="${rpe}"]`); await page.click(`.closing [data-stars="${stars}"]`)
      if (name) { await page.click('.closing-plan summary'); await page.fill('#plan-name', name) }
      await page.locator('.closing [data-action="confirm-finish"]').dblclick()
      await page.waitForSelector('.closing', { state: 'detached' })
    }

    // ---------- students, offline ----------
    await step('the first visit asks for a student and nothing else', async () => {
      assert.match(await text(), /场边训练记录/)
      await page.fill('#new-student', '张三'); await page.click('[data-form="add-student"] button[type=submit]')
      await page.waitForSelector('main[data-view="record"]')
      await page.click('.topbar [data-view="settings"]'); await page.waitForSelector('#new-student')
      await page.fill('#new-student', '李四'); await page.click('[data-form="add-student"] button[type=submit]')
      await person('李四').waitFor()
      assert.equal(await page.locator('#people [data-student]').count(), 2)
    })
    await step('a reload keeps the students and the one who was chosen', async () => {
      await person('李四').click(); await page.waitForFunction(() => /李四/.test(document.querySelector('#people [aria-pressed=true]')?.textContent))
      await page.reload(); await page.waitForSelector('main[data-view]')
      assert.equal(await page.locator('#people [data-student]').count(), 2)
      assert.match(await now(), /李四/)
      await person('张三').click(); await page.waitForFunction(() => /张三/.test(document.querySelector('#people [aria-pressed=true]')?.textContent))
    })
    await step('after one visit it opens without a connection', async () => {
      await page.evaluate(() => navigator.serviceWorker.ready)
      await page.reload(); await page.evaluate(() => navigator.serviceWorker.ready)
      await context.setOffline(true)
      await page.reload(); await page.waitForSelector('main[data-view]')
      assert.equal(await page.locator('#people [data-student]').count(), 2)
    })

    // ---------- first lesson, still offline ----------
    await step('one sentence starts a lesson', async () => {
      await to('record')
      await page.fill('#ask', '400m×3 休60s'); await page.click('[data-ask-start]'); await page.waitForSelector('.live')
      assert.deepEqual((await active()).reps.map((r) => [r.label, r.restSec]), Array(3).fill(['400m', 60]))
    })
    await step('it is named at the end and becomes a plan that can be used again', async () => {
      await record(0, '800', 80)
      await finish({ rpe: 6, stars: 3, name: '测试400' })
      const all = await t.db('templates')
      assert.deepEqual(all.map((x) => [x.name, x.reps.length]), [['测试400', 3]])
      await to('record'); assert.match(await page.locator('.plan').innerText(), /测试400/)
      await context.setOffline(false)
    })

    // ---------- second lesson, with changes ----------
    await step('the second time shows the last time, and a comma is a decimal point', async () => {
      await startPlan('测试400')
      assert.match(await page.locator('.live').innerText(), /第 2 次[\s\S]*上次\s*1:20\.0/)
      await page.keyboard.type('78,2'); await page.keyboard.press('Enter')
      await until((s) => s.reps[0].timeSec === 78.2, '78,2')
      assert.match(await page.locator('.lv-face').innerText(), /休息/)
      assert.equal(await page.locator('[role=timer]').count(), 1)
      await page.waitForTimeout(430)
    })
    await step('letters are never a result', async () => {
      await page.keyboard.type('abc'); await page.keyboard.press('Enter'); await page.waitForTimeout(150)
      const s = await active()
      assert.deepEqual(s.reps.map((r) => r.timeSec), [78.2, null, null])
      const running = page.locator('[data-do=cancel]')
      if (await running.count()) { page.once('dialog', (d) => d.accept()); await running.click(); await page.waitForTimeout(430) }
    })
    await step('a changed rep is marked, and everything survives another student and a reload', async () => {
      await row(2).click(); await page.locator('[data-do=edit]').click()
      await page.locator('dialog [name=label]').fill('300m'); await page.locator('dialog [type=submit]').click()
      await page.waitForSelector('dialog', { state: 'detached' })
      await until((s) => s.reps[2].change === 'modified', '300m')
      await person('李四').click(); await page.waitForSelector('#ask')
      assert.doesNotMatch(await text(), /张三|1:18/)
      await person('张三').click(); await page.waitForSelector('.live')
      await page.reload(); await page.waitForSelector('.live')
      const list = await page.locator('.lv-list').innerText()
      assert.match(list, /1:18\.2/); assert.match(list, /原 400m/)
      assert.deepEqual((await active()).reps.map((r) => r.timeSec), [78.2, null, null])
      await t.shot('live')
    })
    await step('small changes leave the plan as it was', async () => {
      await finish({ rpe: 7, stars: 4 })
      const all = await t.db('templates')
      assert.equal(all.length, 1)
      assert.deepEqual([all[0].name, all[0].reps.map((r) => r.label)], ['测试400', ['400m', '400m', '400m']])
    })

    // ---------- third lesson, and the other student ----------
    await step('a third lesson with one rep left out', async () => {
      await to('library'); await page.locator('.plan [data-go]').click(); await page.waitForSelector('.live')
      await row(2).click(); await page.locator('[data-do=edit]').click(); await page.locator('dialog [data-act=remove]').click()
      await page.waitForSelector('dialog', { state: 'detached' })
      await record(0, '775', 77.5); await record(1, '781', 78.1)
      await finish({ rpe: 8, stars: 4 })
      await page.waitForSelector('main[data-view="compare"]')
      assert.match(await page.locator('main').innerText(), /3 次/)
    })
    await step('李四 runs the same plan and starts at the first time', async () => {
      await person('李四').click(); await page.waitForTimeout(200)
      await startPlan('测试400')
      assert.doesNotMatch(await page.locator('.live').innerText(), /上次|1:1\d|1:20/)
      await record(0, '850', 85); await record(1, '860', 86); await record(2, '870', 87)
      await finish({ rpe: 8, stars: 4 }); await page.waitForSelector('main[data-view="compare"]')
      assert.match(await text(), /第一次练/)
    })
    await step('results keep the students apart, without a missing number', async () => {
      assert.doesNotMatch(await text(), /1:18|1:17|NaN|undefined/)
      await person('张三').click(); await page.waitForFunction(() => /3 次/.test(document.querySelector('main')?.innerText))
      const mine = await text()
      assert.doesNotMatch(mine, /1:25|1:26|NaN|undefined/); assert.match(mine, /1:17\.5/)
      assert.ok(await page.locator('main svg polyline').count() >= 1)
      await page.click('main a:has-text("训练记录")'); await page.waitForSelector('.journal')
      const journal = await page.locator('.journal').innerText()
      assert.match(journal, /3 节/); assert.match(journal, /测试400/); assert.doesNotMatch(journal, /NaN|undefined/)
      await t.shot('results')
    })
    await step('two taps start one lesson, and digits still being typed survive the app being closed', async () => {
      await to('record'); const before = (await sessions()).length
      await page.locator('.plan [data-go]').first().dblclick(); await page.waitForSelector('.live'); await page.waitForTimeout(300)
      assert.equal((await sessions()).length, before + 1)
      for (const k of '764') await page.locator(`.lv-pad [data-key="${k}"]`).click()
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
      await page.reload(); await page.waitForSelector('.live')
      assert.match(await page.locator('.lv-face').innerText(), /1:16\.4/)
    })
    await step('a backup is a file with everything and clears the reminder', async () => {
      await to('settings')
      assert.equal(await page.locator('[data-banner="backup"]').count(), 1)
      const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.setup-backup [data-action="backup-json"]').click()])
      assert.match(file.suggestedFilename(), /^coach-log-backup-\d{8}-\d{4}\.json$/)
      const body = JSON.parse(await readFile(await file.path(), 'utf8'))
      assert.deepEqual([body.app, body.students.length, body.templates.length, body.sessions.length], ['coach-log', 2, 1, 5])
      await page.waitForFunction(() => !document.querySelector('[data-banner="backup"]'))
    })
  }, { data: null, worker: true })
}

// The strength player asks for the screen again after the system takes it back (iPadOS does so in the background).
const awake = () => kit.device('ipad', (t) => t.step('the strength player takes the screen wake lock back', async () => {
  const { page } = t
  await page.evaluate(() => {
    window.__locks = 0
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
      window.__locks++
      const lock = new EventTarget()
      lock.release = async () => { lock.dispatchEvent(new Event('release')) }
      return (window.__lock = lock)
    } } })
  })
  await page.waitForSelector('#st-main'); await page.click('#st-main')
  await page.waitForFunction(() => window.__locks === 1)
  await page.evaluate(() => window.__lock.release())
  await page.waitForFunction(() => window.__locks === 2, null, { timeout: 5000 })
  await page.click('#st-main')
}), { hash: 'strength' })

const done = await Promise.allSettled([walk('ipad'), walk('phone'), awake()])
await kit.end()
for (const d of done) if (d.status === 'rejected') { console.error(String(d.reason.stack || d.reason).slice(0, 900)); process.exitCode = 1 }
if (!process.exitCode) console.log('SMOKE OK')
