// The results: node tests/e2e/results.mjs   (SHOTS=<dir> saves pictures)
import assert from 'node:assert/strict'
import { start, records, lesson, SCREENS } from './kit.mjs'

const kit = await start()
const jobs = []
const on = (screen, hash, fn, data = records()) => jobs.push(() => kit.device(screen, fn, { data, hash }))
const part = (page, name) => page.locator(`[data-part=${name}]`)
const says = (page, words) => page.waitForFunction((x) => new RegExp(x).test(document.querySelector('[data-part=say]')?.innerText || ''), words.source)
const accept = (page) => page.once('dialog', (d) => d.accept())
const openAll = (page) => page.evaluate(() => { for (const d of document.querySelectorAll('main details.fold')) d.open = true })

// many reps, many lessons, changed lessons, long words
function heavy() {
  const data = records(), at = new Date().toISOString()
  const reps = (n) => Array.from({ length: n }, () => ({ label: '200m', distanceM: 200, restSec: 60, kind: 'timed' }))
  const name = '冬训第三周周四下午操场速度耐力综合训练课（含热身和放松，按体感调整）'
  data.templates.push({ id: 'long', name, reps: reps(30), archived: false, createdAt: at, updatedAt: at }, { id: 'one', name: '一公里测验', reps: [{ label: '1000m', distanceM: 1000, restSec: 0, kind: 'timed' }], archived: false, createdAt: at, updatedAt: at })
  const make = (id, templateId, daysAgo, list, time) => ({ ...lesson({ id, student: 'zhang', plan: 't400', daysAgo, note: '风很大，后半程调整了节奏，注意跟腱反应并在下次热身时多做十分钟动态拉伸' }), templateId, reps: list.map((r, i) => ({ ...r, origin: i, change: null, original: { ...r }, timeSec: time(i), hrEnd: 170, hrRecover: 130, actualRestSec: 61, laps: null, note: '', done: true })) })
  for (let i = 0; i < 9; i++) data.sessions.push(make('long' + i, 'long', 30 - i * 3, reps(30), (n) => 36 + (n % 4) / 10 - i / 5))
  data.sessions.push(make('one1', 'one', 1, data.templates.at(-1).reps, () => 201.3))
  return data
}

for (const screen of Object.keys(SCREENS)) on(screen, 'compare', async (t) => {
  const { page, step } = t
  await step('the last lesson opens first; every fold and page fits', async () => {
    await t.shot('1-body'); assert.deepEqual(await t.overflow(), [])
    assert.match(await part(page, 'say').innerText(), /核心力量/)
    assert.equal(await part(page, 'chart').isVisible(), false)
  })
  await step('400s: one sentence, one chart, rep by rep', async () => {
    await page.locator('.rs-plans [data-plan=t400]').click(); await says(page, /400 米间歇/)
    const text = await page.locator('main').innerText()
    assert.match(text, /快 1\.2 秒/); assert.match(text, /逐组对比/)
    assert.equal(await part(page, 'reps').locator('tbody tr[data-origin]').count(), 8)
    await t.shot('2-400', { fullPage: true }); assert.deepEqual(await t.overflow(), [])
    await page.locator('[data-metric=heart]').click()
    assert.match(await part(page, 'reps').innerText(), /即刻心率/)
    await t.shot('3-heart'); assert.deepEqual(await t.overflow(), [])
    await page.locator('[data-metric=time]').click()
  })
  await step('touching the chart reads the numbers of that rep', async () => {
    await page.locator('.rs-plot').evaluate((x) => x.scrollIntoView({ block: 'center' }))
    const box = await page.locator('.rs-plot').boundingBox()
    await page.mouse.click(box.x + box.width - 20, box.y + box.height / 2)
    assert.match(await page.locator('.rs-read').innerText(), /第 8 组 · 400m[\s\S]*本次 1:16\.2[\s\S]*对比 1:17\.4[\s\S]*快 1\.2/)
  })
  await step('all folds', async () => {
    await openAll(page); await page.waitForTimeout(150)
    for (const words of [/分段对比/, /没有记间歇和整课用时/, /掉速/]) assert.match(await page.locator('main').innerText(), words)
    await t.shot('4-folds', { fullPage: true }); assert.deepEqual(await t.overflow(), [])
  })
  await step('训练记录', async () => {
    await page.locator('.page-head a[href="#overview"]').click(); await page.waitForSelector('main[data-view=overview] .journal')
    const text = await page.locator('main').innerText()
    for (const words of [/近四周/, /全部训练\s*5 节/, /最后两组明显吃力/, /各计划进展/]) assert.match(text, words)
    await openAll(page); await page.waitForTimeout(100)
    await t.shot('5-records', { fullPage: true }); assert.deepEqual(await t.overflow(), [])
    await page.locator('[data-correct=s3]').click(); await page.waitForSelector('.correction[open]')
    await t.shot('6-correct'); assert.deepEqual(await t.overflow(), [])
  })
})

for (const screen of ['ipad', 'phone']) on(screen, 'compare', async (t) => {
  const { page, step } = t
  await step('one run, 30 reps, nine lessons and a very long name do not break it', async () => {
    assert.match(await part(page, 'say').innerText(), /3:21\.3|第一次/)
    await t.shot('one'); assert.deepEqual(await t.overflow(), [])
    await page.locator('.rs-plans [data-plan=long]').click(); await says(page, /冬训/)
    assert.equal(await part(page, 'reps').locator('tbody tr[data-origin]').count(), 10)
    await page.locator('[data-more]').click()
    assert.equal(await part(page, 'reps').locator('tbody tr[data-origin]').count(), 30)
    await openAll(page); await page.waitForTimeout(200)
    await t.shot('long', { fullPage: true }); assert.deepEqual(await t.overflow(), [])
    await page.goto(page.url().replace('#compare', '#overview')); await page.waitForSelector('.journal')
    assert.equal(await page.locator('.jr-list [data-match]:visible').count(), 8)
    await page.locator('#more-history').click()
    assert.equal(await page.locator('#journal [data-match]:visible').count(), 15)
    await page.locator('#journal-filter').fill('测验'); assert.equal(await page.locator('#journal [data-match]:visible').count(), 1)
    await page.locator('#journal-filter').fill('没有这个'); assert.match(await page.locator('.journal').innerText(), /没有匹配/)
    await t.shot('long-records'); assert.deepEqual(await t.overflow(), [])
  })
}, heavy())

on('ipad', 'compare', async (t) => {
  const { page, step } = t, sessions = () => t.db('sessions')
  await step('students are never mixed', async () => {
    await page.locator('#people [data-student=li]').click()
    await page.waitForFunction(() => /两大组/.test(document.querySelector('main')?.innerText))
    const text = await page.locator('main').innerText()
    assert.match(text, /两大组 300 米/); assert.doesNotMatch(text, /400 米间歇|核心力量|节奏跑/)
    await page.goto(page.url().replace('#compare', '#overview')); await page.waitForSelector('.journal')
    assert.match(await page.locator('.journal').innerText(), /2 节/); assert.doesNotMatch(await page.locator('main').innerText(), /400 米间歇|核心力量/)
    await page.locator('#people [data-student=zhang]').click(); await page.waitForFunction(() => /5 节/.test(document.querySelector('main')?.innerText))
  })
  await step('any two lessons can be held against each other', async () => {
    await page.locator('[data-inspect=s3]').click(); await page.waitForSelector('#match-prior')
    assert.match(await part(page, 'say').innerText(), /快 1\.2 秒/)
    await page.locator('#match-prior').selectOption('s1')
    assert.match(await part(page, 'say').innerText(), /快 2\.0 秒/)
    await page.locator('#match-current').selectOption('s1')
    assert.match(await part(page, 'say').innerText(), /第一次/)
  })
  await step('a correction changes the sentence, the chart and the records', async () => {
    await page.locator('#match-current').selectOption('s3')
    await part(page, 'say').locator('[data-correct]').click()
    for (let i = 0; i < 8; i++) await page.locator('.past-rep [name=time]').nth(i).fill('1:20')
    await page.locator('.correction [type=submit]').click(); await page.waitForSelector('.correction', { state: 'detached' })
    await page.waitForFunction(() => /慢/.test(document.querySelector('[data-part=say]')?.innerText))
    assert.match(await part(page, 'reps').innerText(), /1:20\.0/)
    await page.goto(page.url().replace('#compare', '#overview')); await page.waitForSelector('.journal')
    assert.match(await page.locator('.jr-list li', { hasText: '最后两组' }).innerText(), /平均 1:20\.0/)
  })
  await step('a changed and an added rep are marked and stay out of the average', async () => {
    await page.locator('[data-correct=s3]').click()
    await page.locator('.past-rep').nth(7).locator('summary').first().click()
    await page.locator('.past-rep').nth(7).locator('[name=label]').fill('300m')
    await page.locator('.past-rep').nth(7).locator('[name=time]').fill('50')
    await page.locator('.correction [data-add]').click()
    await page.locator('.past-rep').nth(8).locator('[name=time]').fill('1:40')
    await page.locator('.correction [type=submit]').click(); await page.waitForSelector('.correction', { state: 'detached' })
    await page.waitForSelector('main[data-view=overview]')
    await page.locator('[data-inspect=s3]').click(); await page.waitForSelector('.rs-table')
    const table = await part(page, 'reps').innerText()
    assert.match(table, /改动/); assert.match(table, /原计划 400m/); assert.match(table, /计划外加的/)
    assert.match(table, /平均[\s\S]*1:20\.0/)
    assert.equal(JSON.stringify((await t.db('templates')).find((x) => x.id === 't400').reps.map((r) => r.label)), JSON.stringify(Array(8).fill('400m')))
    await t.shot('changed', { fullPage: true })
  })
  await step('delete, find it in the bin, restore', async () => {
    await page.goto(page.url().replace('#compare', '#overview')); await page.waitForSelector('.journal')
    page.once('dialog', (d) => { assert.match(d.message(), /成绩 → 训练记录 → 回收站/); d.dismiss() })
    await page.locator('[data-trash-session=s4]').click()
    assert.equal((await sessions()).find((s) => s.id === 's4').status, 'done')
    accept(page); await page.locator('[data-trash-session=s4]').click()
    await page.waitForFunction(() => /4 节/.test(document.querySelector('.journal')?.innerText))
    await page.locator('[data-trash="1"]').click(); await page.waitForSelector('[data-restore=s4]')
    await t.shot('bin'); assert.deepEqual(await t.overflow(), [])
    await page.locator('[data-restore=s4]').click(); await page.waitForFunction(() => /5 节/.test(document.querySelector('.journal')?.innerText))
  })
  await step('moving a lesson to another student moves it everywhere', async () => {
    await page.locator('[data-correct=s4]').click(); await page.locator('#past-student').selectOption('li')
    accept(page); await page.locator('.correction [type=submit]').click(); await page.waitForSelector('.correction', { state: 'detached' })
    await page.waitForFunction(() => /4 节/.test(document.querySelector('.journal')?.innerText))
    await page.locator('#people [data-student=li]').click(); await page.waitForFunction(() => /3 节/.test(document.querySelector('main')?.innerText))
    assert.match(await page.locator('.journal').innerText(), /节奏跑/)
  })
  await step('a new name makes a plan of its own; unsaved changes ask first', async () => {
    await page.locator('[data-correct=s4]').click()
    await page.locator('#past-fork').check(); await page.locator('#past-plan').fill('李四的节奏跑'); await page.locator('.correction [type=submit]').click()
    await page.waitForSelector('.correction', { state: 'detached' })
    assert.ok((await t.db('templates')).some((x) => x.name === '李四的节奏跑'))
    await page.locator('[data-correct=s6]').click(); await page.locator('#past-note').fill('x')
    page.once('dialog', (d) => d.dismiss()); await page.locator('.correction [data-cancel]').click()
    assert.equal(await page.locator('.correction[open]').count(), 1)
    accept(page); await page.locator('.correction [data-cancel]').click(); await page.waitForSelector('.correction', { state: 'detached' })
    assert.equal((await sessions()).find((s) => s.id === 's6').note, '')
  })
  await step('a wrong value is named and nothing is stored', async () => {
    await page.locator('[data-correct=s6]').click(); await page.locator('.past-rep [name=hrEnd]').first().fill('400')
    await page.locator('.correction [type=submit]').click()
    assert.match(await page.locator('.correction [role=alert]').innerText(), /第 1 组心率请填 30–240/)
    assert.equal((await sessions()).find((s) => s.id === 's6').reps[0].hrEnd, null)
  })
})

on('ipad', 'compare', async ({ page, step, overflow, shot }) => {
  await step('nothing yet: says what will be here and leads to the lesson', async () => {
    assert.match(await page.locator('main').innerText(), /还没有成绩/); await shot('empty'); assert.deepEqual(await overflow(), [])
    await page.goto(page.url().replace('#compare', '#overview')); await page.waitForSelector('.journal'); await shot('empty-records'); assert.deepEqual(await overflow(), [])
  })
}, { ...records(), sessions: [] })

try {
  const errors = []
  await Promise.all(Array.from({ length: 3 }, async () => { for (let job; (job = jobs.shift());) await job().catch((e) => errors.push(e)) }))
  if (errors.length) { for (const e of errors) console.error(e.stack?.slice(0, 1200) || e); process.exitCode = 1 } else console.log('RESULTS OK')
} finally { await kit.end() }
