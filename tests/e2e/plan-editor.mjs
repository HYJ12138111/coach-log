// The one editor for every plan, iPad and phone at once: node tests/e2e/plan-editor.mjs  (SHOTS=<dir> to save screenshots)
// Favourites, arrangements and the 今天 page after an edit are in plans.mjs and today.mjs; fast entry in class is in live.mjs.
import assert from 'node:assert/strict'
import { start, records, SCREENS } from './kit.mjs'

const kit = await start()

const flow = (device) => kit.device(device, async ({ page, step, shot, db, overflow }) => {
  const viewport = SCREENS[device]
  const templates = () => db('templates')
  const live = async (name) => (await templates()).find((t) => t.name === name && !t.archived)
  const item = (name) => page.locator('.plan', { has: page.locator('.plan-open strong', { hasText: name }) })
  const card = (i) => page.locator('.pe-cards>.pe-card').nth(i)
  const field = (c, key) => c.locator(`[data-key="${key}"]`).first()
  const plus = (c, key) => c.locator('.pe-step', { has: page.locator(`[data-key="${key}"]`) }).first().locator('[data-nudge="1"]')
  const openEdit = async (name) => { await item(name).locator('.plan-open').click(); await page.click('.plan-sheet [data-edit]'); await page.waitForSelector('.pe[open]') }
  const save = async () => { await page.click('.pe [type=submit]'); await page.waitForSelector('.pe', { state: 'detached' }) }
  const library = async () => { await page.click('.topbar [data-view="library"]'); await page.click('.tabs a:has-text("我的计划")'); await page.waitForSelector('.plan-cards') }
  // The box takes the whole workout as one sentence; the editor opens with it.
  const addPlan = async (name, reps) => {
    await page.fill('#ask', reps); await page.click('[data-new]'); await page.waitForSelector('.pe[open]')
    await page.fill('#pe-name', name); await save(); await item(name).waitFor()
    await page.fill('#ask', '')
  }

  await step('library cards show sets and rests without opening anything', async () => {
    await library()
    await addPlan('间歇课', '热身10分 + 400m×8 休90s + 200m×4 休60s')
    await addPlan('两大组', '2大组，每组4个300米，组内休45秒，大组间休3分')
    const t = await item('两大组').innerText()
    assert.match(t, /2 大组/); assert.match(t, /大组间歇? ?3 ?分/); assert.match(t, /300m × 4/)
    await shot('1-library')
  })

  await step('buttons and typing change the plan, and the result shows at once', async () => {
    await openEdit('间歇课')
    await plus(card(1), 'count').click(); await plus(card(1), 'count').click()
    assert.equal(await field(card(1), 'count').inputValue(), '10')
    await field(card(1), 'rest').fill('75'); await field(card(1), 'rest').press('Enter')
    assert.equal(await field(card(1), 'rest').inputValue(), '75秒')
    assert.match(await card(1).locator('.pe-was').innerText(), /原来：400m × 8，间歇 90秒/)
    const r = await page.locator('.pe-result').innerText()
    assert.match(r, /共 15 组 · 4\.8 公里（\+0\.8 公里）/); assert.match(r, /400m × 10/); assert.match(r, /改了 1 处/)
    assert.match(r, /8趟 → 10趟/)
    assert.equal(await page.locator('.pe-lines .plus').count(), 2)
    await shot('2-edit')
    if (viewport.width < 700) { await page.click('[data-jump]'); await page.waitForTimeout(500); await shot('3-result') }
  })

  await step('bad input is flagged and cannot be saved', async () => {
    await field(card(1), 'count').fill('')
    assert.match(await page.locator('.pe [role=alert]').innerText(), /趟数/)
    assert.ok(await page.locator('.pe [type=submit]').isDisabled())
    await field(card(1), 'count').fill('10')
    assert.ok(await page.locator('.pe [type=submit]').isEnabled())
  })

  await step('closing asks first; undo restores; a double tap saves once', async () => {
    let asked = 0
    page.once('dialog', (d) => { asked++; d.dismiss() })
    await page.click('.pe [data-close]')
    assert.equal(asked, 1); assert.ok(await page.locator('.pe[open]').count())
    await page.click('.pe [data-reset]')
    assert.equal(await field(card(1), 'count').inputValue(), '8')
    await plus(card(1), 'count').click()
    const n = (await templates()).length
    await page.locator('.pe [type=submit]').dblclick(); await page.waitForSelector('.pe', { state: 'detached' })
    assert.equal((await templates()).length, n)
    assert.equal((await live('间歇课')).reps.length, 14)
  })

  await step('more menu: copy, move, remove, sets, add, drag', async () => {
    await openEdit('间歇课')
    await card(2).locator('[data-more]').click(); await card(2).locator('[data-op=sets]').click()
    assert.match(await page.locator('.pe-lines').innerText(), /2 大组/)
    await card(2).locator('[data-more]').first().click(); await card(2).locator('[data-op=unset]').click()
    await card(1).locator('[data-more]').click(); await shot('4-more')
    await card(1).locator('[data-op=copy]').click()
    assert.equal(await page.locator('.pe-cards>.pe-card').count(), 4)
    await card(1).locator('[data-op=remove]').click()
    await page.click('[data-add=cool]'); await page.click('[data-add=run]')
    assert.match(await card(4).innerText(), /放松/)
    const a = await card(3).locator('.pe-grip').boundingBox()
    await card(3).locator('.pe-grip').scrollIntoViewIfNeeded()
    const g = await card(3).locator('.pe-grip').boundingBox(), over = await card(2).boundingBox()
    assert.ok(a)
    await page.mouse.move(g.x + 9, g.y + 9); await page.mouse.down(); await page.mouse.move(over.x + 60, over.y + over.height - 12, { steps: 6 }); await page.mouse.up()
    assert.match(await page.locator('.pe-lines .pe-row').nth(2).innerText(), /400m × 4/)
    page.once('dialog', (d) => d.accept()); await page.click('.pe [data-close]'); await page.waitForSelector('.pe', { state: 'detached' })
  })

  await step('strength in a running plan keeps its type when the run changes', async () => {
    await openEdit('两大组')
    await page.click('.pe [data-physical="1"]'); await page.click('.phys-picker [type=submit]'); await page.waitForSelector('.phys-picker', { state: 'detached' })
    await save()
    const before = (await live('两大组')).reps.filter((r) => r.exerciseType)
    assert.ok(before.length)
    await openEdit('两大组')
    await plus(card(0).locator('.pe-parts .pe-card').first(), 'count').click()
    await save()
    const after = (await live('两大组')).reps
    assert.deepEqual(after.filter((r) => r.exerciseType), before)
    assert.equal(after.filter((r) => r.setNo).length, 10)
  })

  await step('a practised plan becomes a new version, and the button row says so', async () => {
    await item('间歇课').locator('[data-go]').click(); await page.waitForSelector('.live')
    await library(); await item('间歇课').waitFor()
    await openEdit('间歇课')
    await plus(card(1), 'meters').click()
    assert.match(await page.locator('.pe-hint').innerText(), /会存成新版。以前 1 次训练留在旧版/)
    const old = await live('间歇课')
    await save()
    const all = await templates(), now = all.find((t) => t.name === '间歇课' && !t.archived)
    assert.notEqual(now.id, old.id)
    assert.equal(all.find((t) => t.id === old.id).supersededBy, now.id)
    assert.deepEqual(all.find((t) => t.id === old.id).reps, old.reps)
    assert.equal(now.reps[1].label, '500m')
  })

  await step('text entry still works', async () => {
    await openEdit('间歇课')
    await page.click('.pe [data-text]')
    assert.match(await page.locator('.pe-text textarea').inputValue(), /500m×9/)
    await page.fill('.pe-text textarea', '热身10分 + 500m×6 休90s'); await page.click('.pe [data-parse]')
    assert.match(await page.locator('.pe-changes').innerText(), /9趟 → 6趟/)
    await page.click('.pe [data-reset]'); await page.click('.pe [data-close]')
    await page.waitForSelector('.pe', { state: 'detached' })
  })

  await step('designed lessons use the same editor and keep week, day and targets', async () => {
    await page.evaluate(() => { location.hash = '#design' }); await page.reload()
    await page.waitForSelector('.wk')
    await page.click('.wk-more summary'); await page.click('.wk-more [data-ready]'); await page.locator('[data-add-plan]').nth(2).click()
    await page.waitForSelector('.wk-lesson')
    const id = await page.locator('.wk-open').nth(1).getAttribute('data-open')
    const get = async () => (await templates()).find((t) => t.id === id)
    const was = await get()
    await page.locator(`[data-open="${id}"]`).click(); await page.waitForSelector('.pe[open]')
    assert.match(await page.locator('.pe-settings summary').innerText(), /第 1 周/)
    await shot('5-designed')
    await plus(card(0), 'sec').click()
    await save()
    const now = await get()
    assert.deepEqual([now.design.week, now.design.day, now.design.plan, now.design.description], [was.design.week, was.design.day, was.design.plan, was.design.description])
    assert.equal(now.design.steps[0].metric, was.design.steps[0].metric)
    assert.notEqual(now.design.steps[0].value, was.design.steps[0].value)
    assert.equal(now.reps.length, was.reps.length)
  })

  await step('a new lesson can be built from the week board', async () => {
    const n = (await templates()).length
    await page.locator('.wk-top [data-day]').click(); await page.waitForSelector('.pe[open]')
    await page.fill('#pe-name', '周一新课'); await shot('6-new')
    await save()
    assert.equal((await templates()).length, n + 1)
    assert.equal((await live('周一新课')).reps.length, 6)
  })

  await step('a weekly lesson edited from my plans returns to my plans', async () => {
    await library(); await item('周一新课').waitFor()
    await openEdit('周一新课')
    await plus(card(1), 'count').click(); await save()
    await item('周一新课').waitFor()
    assert.equal((await live('周一新课')).design.steps[1].count, 5)
  })

  assert.deepEqual(await overflow(), [])
}, { data: { ...records(), templates: [], sessions: [] } })

const done = await Promise.allSettled([flow('ipad'), flow('phone')])
await kit.end()
for (const d of done) if (d.status === 'rejected') { console.error(String(d.reason.stack || d.reason).slice(0, 900)); process.exitCode = 1 }
if (!process.exitCode) console.log('PLAN EDITOR OK')
