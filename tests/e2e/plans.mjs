// 计划页：我的计划、周计划、资料库。node tests/e2e/plans.mjs（SHOTS=<目录> 时存图）
import assert from 'node:assert/strict'
import { start, records, lesson, localDay, SCREENS } from './kit.mjs'
import { build, starter } from '../../js/lib/designer.js'
import { planLessons, readyPlans } from '../../js/lib/plans.js'
import { buildBackup } from '../../js/lib/backup.js'

const LONG = '赛前专项课：先做完整热身，再跑 600 米比赛配速接 200 米冲刺，四大组，大组之间慢走八分钟'
const WEEKLY = '春季 800 米专项提高计划（准备期到赛前）'
const ready = readyPlans[0], readyLessons = planLessons(ready)
const kit = await start()

// ---------- records ----------
const weekly = (id, name, day, design, plan = WEEKLY) => {
  const now = new Date().toISOString(), d = { plan, week: 1, day, sport: '跑步', description: '', load: null, ...design }
  return { id, name, archived: false, createdAt: now, updatedAt: now, design: d, reps: build(d).reps }
}
const plan = (id, name, reps, more = {}) => ({ id, name, reps, archived: false, createdAt: '2026-01-01T08:00:00.000Z', updatedAt: '2026-01-01T08:00:00.000Z', ...more })
const reps = (n, more) => Array.from({ length: n }, () => ({ label: '', distanceM: null, restSec: 60, kind: 'timed', ...more }))
// Names, lengths and contents that broke pages before.
function hard() {
  const data = records()
  data.templates.push(
    plan('long', LONG, reps(3, { label: '600m', distanceM: 600, setNo: 1 })),
    plan('many', '36 × 200 米', reps(36, { label: '200m', distanceM: 200, restSec: 45 })),
    plan('check', '整课打卡', reps(1, { label: '整课打卡', restSec: 0, kind: 'check' }), { courseSet: '40–70 min 连续跑（800 选手 30–50 min）' }),
    plan('free', '越野跑 40 分钟', reps(1, { label: '越野跑 40 分钟', restSec: 0 })),
    plan('dropped', LONG + '（去年的版本）', reps(2, { label: '600m', distanceM: 600 }), { archived: true }),
    weekly('w1', '跑步', 0, { steps: starter('跑步') }),
    weekly('w2', LONG, 1, { load: 86, description: '前 600 米按 800 米比赛配速，不要抢跑，最后 200 米放开。大组之间必须走完，心率降到 120 再开始下一组。',
      steps: [{ type: '热身', unit: '时间', value: '00:15:00' }, { type: '重复', count: 4, skip: true, parts: [{ type: '训练', unit: '距离', value: 0.6 }, { type: '恢复', unit: '时间', value: '00:00:45' }, { type: '训练', unit: '距离', value: 0.2 }, { type: '恢复', unit: '时间', value: '00:08:00' }] }] }),
    weekly('w3', '力量训练', 1, { sport: '力量训练', steps: [{ type: '动作', name: '高脚杯深蹲', unit: '次数', value: 8, weight: 12, sets: 3, rest: 90, exerciseType: '力量训练' }] }),
    weekly('w4', 'Supercalifragilisticexpialidocious-fartlek-session', 4, { steps: [{ type: '训练', unit: '自由', value: '' }] })
  )
  return data
}

// ---------- shared checks ----------
// What a page may never do: overflow, cut text off, or print a missing number.
async function look(t, label, options) {
  await t.shot(label, options)
  // On a phone the strength player hides this label visually and keeps it for VoiceOver.
  assert.deepEqual((await t.overflow()).filter((x) => !x.includes('提示音')), [], label)
  assert.doesNotMatch(await t.page.locator('body').innerText(), /NaN|undefined|Infinity/, label)
}
const tab = (t, name) => t.page.click(`.tabs a:has-text("${name}")`)
const current = (t) => t.page.locator('.tabs [aria-current=page]').innerText()
const said = (t, text) => t.page.waitForFunction((text) => document.querySelector('#toast')?.textContent.includes(text), text)
const editor = (t) => t.page.locator('.pe[open]')
const card = (t, name) => t.page.locator('.plan', { has: t.page.locator('.plan-open strong', { hasText: name }) })
const column = (t, day) => t.page.locator(`[data-col="${day}"] .wk-lesson`)
// Two taps in the same instant, before the page can answer the first.
const twice = (t, selector) => t.page.locator(selector).evaluate((b) => { b.click(); b.click() })
const accept = (t) => t.page.once('dialog', (d) => d.accept())
const live = async (t, name) => (await t.db('templates')).filter((x) => x.name === name && !x.archived)

async function myPlans(t) {
  const { page, step } = t
  await step('三个页面都有标签，当前页有标记', async () => {
    for (const [name, hash, inside] of [['周计划', '#design', '.wk-days'], ['资料库', '#courses', '.lib-shelf'], ['我的计划', '#library', '.plan-cards']]) {
      await tab(t, name)
      await page.waitForSelector(inside)
      assert.equal(await current(t), name)
      assert.equal(new URL(page.url()).hash, hash)
      assert.deepEqual(await page.locator('.tabs a').allInnerTexts(), ['我的计划', '周计划', '资料库'])
    }
    await look(t, 'mine', { fullPage: true })
  })
  await step('新建计划：连点保存只存一份，列表和今天页都有', async () => {
    await page.click('[data-new]')
    await editor(t).waitFor()
    assert.notEqual(await page.evaluate(() => document.activeElement.id), 'pe-name', 'the name box would open the keyboard')
    const suggested = await page.inputValue('#pe-name')
    assert.match(suggested, /400m/)
    await page.click('.pe-cards [data-nudge="1"][aria-label="增加趟数"]')
    assert.notEqual(await page.inputValue('#pe-name'), suggested, 'the name follows the content')
    await look(t, 'new')
    await page.fill('#pe-name', '周三的 400')
    await twice(t, '.pe [type=submit]')
    await card(t, '周三的 400').waitFor()
    await said(t, '已新建「周三的 400」')
    const made = await live(t, '周三的 400')
    assert.equal(made.length, 1)
    assert.equal(made[0].reps.length, 9)
    await page.click('.topbar [data-view=record]')
    await page.waitForSelector('main[data-view=record]')
    await page.locator('main', { hasText: '周三的 400' }).waitFor()
    await page.click('.topbar [data-view=library]')
  })
  await step('框里已经写好的内容，点新建就带进去；内容相同会提醒', async () => {
    await page.fill('#ask', '6×300 休60')
    await page.click('[data-new]')
    await page.locator('.pe-lines', { hasText: '300m × 6' }).waitFor()
    await page.fill('.pe-cards [data-key=meters]', '400')
    await page.fill('.pe-cards [data-key=count]', '8')
    await page.fill('.pe-cards [data-key=rest]', '90')
    assert.match(await page.innerText('.pe-hint'), /已经有内容一样的计划「400 米间歇」/)
    accept(t)
    await page.click('.pe [data-close]')
    await editor(t).waitFor({ state: 'detached' })
    await page.click('.ask-clear')
  })
}

async function newVersion(t) {
  const { page, step } = t
  await step('先收藏，再安排到今天', async () => {
    await card(t, '400 米间歇').locator('.plan-open').click()
    await page.click('.plan-sheet [data-pin]')
    await page.click('.plan-sheet .chip:has-text("今天")')
    await said(t, '已安排到今天')
    await page.locator('.plan-sheet').waitFor({ state: 'detached' })
  })
  await step('改练过的计划：旧版归档，三次记录留在旧版', async () => {
    await card(t, '400 米间歇').locator('.plan-open').click()
    await page.click('.plan-sheet [data-edit]')
    await page.fill('.pe-cards [data-key=count]', '10')
    // What was, what it becomes, and what happens to earlier lessons are on screen before saving.
    assert.match(await page.innerText('.pe-was'), /原来：.*× 8/)
    assert.match(await page.innerText('.pe-lines'), /400m × 10/)
    assert.match(await page.innerText('.pe-hint'), /会存成新版。以前 3 次训练留在旧版/)
    await look(t, 'edit')
    await twice(t, '.pe [type=submit]')
    await said(t, '已存成新版')
    const all = await t.db('templates'), old = all.find((x) => x.id === 't400'), next = all.find((x) => x.id === old.supersededBy)
    assert.equal(old.archived, true)
    assert.equal(old.reps.length, 8)
    assert.equal(next.reps.length, 10)
    assert.equal((await live(t, '400 米间歇')).length, 1)
    assert.equal((await t.db('sessions')).filter((s) => s.templateId === 't400').length, 3)
  })
  await step('列表、收藏和今天的安排都跟到新版', async () => {
    const [next] = await live(t, '400 米间歇')
    assert.equal(await card(t, '400 米间歇').count(), 1)
    assert.equal(await page.locator('.plan').first().getAttribute('data-plan'), next.id, 'a favourite stays first')
    assert.match(await card(t, '400 米间歇').innerText(), /新版还没练过 · 旧版最近/)
    await page.click('[data-only-pins]')
    assert.equal(await page.locator('.plan').count(), 1)
    await page.click('[data-only-pins]')
    await card(t, '400 米间歇').locator('.plan-open').click()
    assert.match(await page.innerText('.plan-sheet .chip[aria-pressed=true]'), /今天/)
    await page.click('.plan-sheet [data-close]')
  })
  await step('练过旧版的只有张三，李四的卡片不受影响', async () => {
    await page.click('#people [data-student=li]')
    await page.locator('.plan', { hasText: '400 米间歇' }).waitFor()
    assert.match(await card(t, '400 米间歇').innerText(), /还没练过/)
    assert.doesNotMatch(await card(t, '400 米间歇').innerText(), /旧版最近/)
    assert.match(await card(t, '两大组 300 米').innerText(), /练过 2 次/)
    await page.click('#people [data-student=zhang]')
    await page.locator('.plan', { hasText: '旧版最近' }).waitFor()
  })
  await step('删除后在底部恢复', async () => {
    accept(t)
    await card(t, '节奏跑 5 公里').locator('.plan-open').click()
    await page.click('.plan-sheet [data-delete]')
    await said(t, '计划已删除')
    assert.equal(await card(t, '节奏跑 5 公里').count(), 0)
    assert.match(await page.innerText('.lib-gone summary'), /已删除和旧版（3）/)
    await page.click('.lib-gone summary')
    await look(t, 'gone')
    await page.locator('.lib-gone li', { hasText: '节奏跑 5 公里' }).locator('button').click()
    await said(t, '已恢复「节奏跑 5 公里」')
    await card(t, '节奏跑 5 公里').waitFor()
    assert.equal((await live(t, '节奏跑 5 公里')).length, 1)
    assert.match(await card(t, '节奏跑 5 公里').innerText(), /上次/)
  })
}

async function fromCourse(t) {
  const { page, step } = t
  const openCourse = async (n) => {
    await tab(t, '资料库')
    await page.click('.lib-entry:has-text("中长跑课程")')
    await page.locator('.run-guide .card').nth(n).click()
    const [name, set] = await page.locator('#mask').evaluate((d) => [d.querySelector('h2').textContent, d.querySelector('.box').textContent])
    await page.click('.course-plan')
    await editor(t).waitFor()
    return { name, set }
  }
  await step('从课程新建：名称和原课要求已带入，保存 courseSet', async () => {
    const { name, set } = await openCourse(0)
    assert.equal(await page.inputValue('#pe-name'), name)
    const required = await page.innerText('.lib-course')
    assert.ok(set.includes(required))
    assert.equal(await page.isDisabled('.pe [type=submit]'), true, 'nothing to save yet')
    await look(t, 'from-course')
    await page.click('.pe-add [data-add=run]')
    await twice(t, '.pe [type=submit]')
    await card(t, name).waitFor()
    const made = await live(t, name)
    assert.equal(made.length, 1)
    assert.equal(made[0].courseSet, required)
    await card(t, name).locator('.plan-open').click()
    await page.click('.plan-sheet summary')
    assert.ok((await page.innerText('.plan-sheet')).includes(required))
    await page.click('.plan-sheet [data-close]')
  })
  await step('整节课只打一次卡：可以反悔，存下来只有一条', async () => {
    const { name } = await openCourse(2)
    await page.click('.pe-add [data-add=run]')
    await page.check('#lib-whole')
    assert.equal(await page.isVisible('.pe-cards'), false)
    await look(t, 'whole-course')
    await page.uncheck('#lib-whole')
    assert.equal(await page.locator('.pe-cards .pe-card').count(), 1, 'the draft comes back')
    await page.check('#lib-whole')
    await page.click('.pe [type=submit]')
    await card(t, name).waitFor()
    const [made] = await live(t, name)
    assert.deepEqual(made.reps.map((r) => [r.kind, r.distanceM]), [['check', null]])
    assert.ok(made.courseSet)
  })
  await step('别的页面带课程过来也一样', async () => {
    await page.evaluate(async () => (await import('./js/ui/app.js')).showView('library', { course: { n: '坡道跑', set: '8 × 200 m 上坡' } }))
    await editor(t).waitFor()
    assert.equal(await page.inputValue('#pe-name'), '坡道跑')
    assert.equal(await page.innerText('.lib-course'), '8 × 200 m 上坡')
    await page.click('.pe [data-close]') // nothing typed, so nothing to confirm
    await editor(t).waitFor({ state: 'detached' })
  })
}

async function weekPlan(t) {
  const { page, step } = t
  const before = (await t.db('sessions')).length
  const weekOf = async () => (await page.innerText('.wk-week b')).split('\n')[0]
  await step('加入现成计划，连点只加一次', async () => {
    await tab(t, '周计划')
    await page.click('.wk-more summary')
    await page.click('.wk-more [data-ready]')
    await page.waitForSelector('.wk-ready[open]')
    assert.equal(await page.locator('.wk-ready article').count(), readyPlans.length)
    assert.match(await page.innerText('.wk-ready'), /同一时间只练一份[^]*出现疼痛就停练/)
    await look(t, 'ready')
    await twice(t, `[data-add-plan=${ready.key}]`)
    await said(t, `已加入 ${readyLessons.length} 节课`)
    await page.locator('.wk-ready').waitFor({ state: 'detached' })
    assert.equal((await t.db('templates')).filter((x) => x.design?.plan === ready.name).length, readyLessons.length)
    assert.equal(await page.inputValue('#ds-plan'), ready.name)
    assert.equal(await page.locator('.wk-lesson').count(), readyLessons.filter((x) => x.design.week === 1).length)
  })
  await step('换周；重新打开还在这一周', async () => {
    await page.click('[data-week="1"]')
    assert.equal(await weekOf(), '第 2 周')
    await page.reload()
    await page.waitForSelector('.wk-lesson')
    assert.equal(await weekOf(), '第 2 周')
    assert.equal(await page.inputValue('#ds-plan'), ready.name)
  })
  await step('加一节课，在编辑页里改训练日', async () => {
    const at = await column(t, 3).count()
    await page.click('.wk-add[data-day="3"]')
    await page.fill('#pe-name', '测试 3000 米')
    await twice(t, '.pe [type=submit]')
    await said(t, '已保存')
    await column(t, 3).filter({ hasText: '测试 3000 米' }).waitFor()
    assert.equal(await column(t, 3).count(), at + 1)
    await page.click('.wk-open:has-text("测试 3000 米")')
    await page.click('.pe-settings summary')
    await page.selectOption('#ds-day', '周日')
    await page.click('.pe [type=submit]')
    await column(t, 6).filter({ hasText: '测试 3000 米' }).waitFor()
    const [made] = await live(t, '测试 3000 米')
    assert.deepEqual([made.design.week, made.design.day], [2, 6])
  })
  await step('拖着换天', async () => {
    const grip = page.locator('.wk-lesson', { hasText: '测试 3000 米' }).locator('.wk-grip')
    const saturday = page.locator('[data-col="5"] h2')
    await saturday.evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - 150)) // both days on screen, clear of the bars
    const from = await grip.boundingBox(), to = await saturday.boundingBox()
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 6 })
    assert.equal(await page.locator('[data-col="5"].drop-here').count(), 1)
    await page.mouse.up()
    await column(t, 5).filter({ hasText: '测试 3000 米' }).waitFor()
    await said(t, '已移到周六')
    assert.equal((await live(t, '测试 3000 米'))[0].design.day, 5)
  })
  await step('另存副本，原来那节不变', async () => {
    const [first] = await live(t, '测试 3000 米')
    await page.click('.wk-open:has-text("测试 3000 米")')
    await page.fill('#pe-name', '测试 1500 米')
    await twice(t, '.pe [data-save=copy]')
    await column(t, 5).filter({ hasText: '测试 1500 米' }).waitFor()
    assert.equal((await live(t, '测试 1500 米')).length, 1)
    assert.deepEqual(await live(t, '测试 3000 米'), [first])
  })
  await step('练过的周课改了内容，也留旧版', async () => {
    const id = readyLessons[0].id
    await page.click('[data-week="-1"]')
    await page.locator(`[data-open="${id}"]`).click()
    await page.locator('.pe-cards [data-key=sec]').first().fill('35分')
    assert.match(await page.innerText('.pe-hint'), /以前 1 次训练留在旧版/)
    await page.click('.pe [type=submit]')
    await said(t, '已保存')
    const all = await t.db('templates'), old = all.find((x) => x.id === id)
    assert.equal(old.archived, true)
    assert.deepEqual(all.find((x) => x.id === old.supersededBy).design.day, old.design.day)
    assert.equal(await page.locator('.wk-lesson').count(), readyLessons.filter((x) => x.design.week === 1).length)
  })
  await step('导入课表，再导一次不重复', async () => {
    const templates = [weekly('in1', '导入的第一节', 0, { steps: starter('跑步') }, '导入的课表'), weekly('in2', '导入的第二节', 2, { steps: starter('跑步') }, '导入的课表')]
    const file = { name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(buildBackup({ students: [], templates, sessions: [], settings: {} }, new Date()))) }
    await page.setInputFiles('#ds-file', file)
    await said(t, '已导入 2 节课')
    await page.locator('.wk-lesson', { hasText: '导入的第一节' }).waitFor()
    assert.equal(await page.inputValue('#ds-plan'), '导入的课表')
    await page.setInputFiles('#ds-file', file)
    await said(t, '不重复添加')
    assert.equal((await t.db('templates')).filter((x) => x.design?.plan === '导入的课表').length, 2)
    await page.setInputFiles('#ds-file', { ...file, buffer: Buffer.from('{}') })
    await said(t, '课表导入失败')
  })
  await step('新建一份周计划，名字已经备好', async () => {
    page.once('dialog', (d) => d.accept(d.defaultValue()))
    await page.click('.wk-more summary')
    await page.click('[data-create]')
    await page.click('.pe [type=submit]')
    await said(t, '已保存')
    assert.match(await page.inputValue('#ds-plan'), /月周计划$/)
    assert.equal(await column(t, 0).count(), 1)
  })
  await step('移出现成计划，练过的记录都在', async () => {
    await page.click('.wk-more summary')
    await page.click('.wk-more [data-ready]')
    accept(t)
    await page.click(`[data-drop=${ready.key}]`)
    await said(t, '已移出')
    const all = await t.db('templates'), sessions = await t.db('sessions')
    assert.equal(all.filter((x) => x.design?.plan === ready.name && !x.archived).length, 0)
    assert.equal(sessions.length, before)
    assert.ok(all.some((x) => x.id === sessions.find((s) => s.id === 's8').templateId), 'the plan behind a record is kept')
  })
  await step('保存并开始：课已存好，学生的这节课也开了', async () => {
    await page.selectOption('#ds-plan', '导入的课表')
    await page.click('.wk-open:has-text("导入的第一节")')
    await twice(t, '.pe [data-save=start]')
    await page.waitForSelector('main[data-view=record]')
    await page.waitForFunction((n) => new Promise((done) => {
      const open = indexedDB.open('coach-log')
      open.onsuccess = () => { const get = open.result.transaction('sessions').objectStore('sessions').getAll(); get.onsuccess = () => { open.result.close(); done(get.result.length === n) } }
    }), before + 1)
    const active = (await t.db('sessions')).filter((s) => s.status === 'active')
    assert.deepEqual(active.map((s) => [s.studentId, s.templateId]), [['zhang', 'in1']])
  })
}

const practised = () => {
  const data = records()
  data.sessions.push({ ...lesson({ id: 's8', student: 'zhang', plan: 'body', daysAgo: 1 }), templateId: readyLessons[0].id })
  data.templates.push({ ...plan('dropped', '去年的计划', reps(2, { label: '600m', distanceM: 600 })), archived: true })
  return data
}
const everything = async (t) => { await myPlans(t); await newVersion(t); await fromCourse(t); await weekPlan(t) }

// ---------- every page on every screen ----------
async function tour(t) {
  const { page, step } = t
  await step('我的计划：很长的名字、36 组、只打卡、没有距离', async () => {
    await page.locator('.plan').nth(8).waitFor()
    await look(t, 'mine-hard', { fullPage: true })
    await card(t, '36 × 200 米').locator('.plan-open').click()
    await look(t, 'sheet-many')
    await page.click('.plan-sheet [data-close]')
    await card(t, LONG).first().locator('.plan-open').click()
    await look(t, 'sheet-long')
    await page.click('.plan-sheet [data-edit]')
    await editor(t).waitFor()
    await look(t, 'edit-week-long')
    await page.click('.pe [data-close]')
  })
  await step('周计划：长名字完整显示', async () => {
    await tab(t, '周计划')
    await page.waitForSelector('.wk-lesson')
    await look(t, 'week-hard', { fullPage: true })
    await readableNames(page)
    await page.click('.wk-total summary')
    for (const key of ['load', 'km', 'time']) await page.click(`[data-metric=${key}]`)
    await look(t, 'week-chart')
    await page.click('.wk-more summary')
    await look(t, 'week-more')
    await page.click('.wk-top h1 select', { position: { x: 5, y: 5 }, trial: true })
    await page.click('[data-week="1"]')
    await look(t, 'week-empty', { fullPage: true })
    await page.click('.wk-top [data-day]')
    await editor(t).waitFor()
    await look(t, 'week-add')
    await page.click('.pe [data-close]')
  })
  await step('旧网址都直接进对应内容，标题看得见', async () => {
    for (const [hash, heading, inside] of [['library', '我的计划', '.plan'], ['design', '', '.wk-days'], ['courses', '中长跑课程', '.run-guide .card'],
      ['technique', '技术纠正', '.run-guide .card'], ['strength', '力量训练', '.st-title'], ['pace', '配速计算', '#pace-panel input']]) {
      await page.goto('about:blank')
      await page.goto(t.base + '#' + hash) // a bookmark
      await page.waitForSelector(inside)
      if (heading) assert.ok((await page.locator('h1').first().innerText()).startsWith(heading), hash)
      assert.equal(await page.locator('h1').first().evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }), true, hash)
      await look(t, 'old-' + hash)
    }
  })
  await step('资料库：四个入口都能进去，也都能回来', async () => {
    await tab(t, '资料库')
    await page.waitForSelector('.lib-shelf')
    assert.match((await page.innerText('.lib-shelf')).replace(/\s+/g, ' '), /中长跑课程 64 节.*力量训练 117 项.*技术纠正 46 个.*配速计算/)
    await look(t, 'shelf')
    for (const [name, inside] of [['中长跑课程', '.run-guide.courses .card'], ['力量训练', '.st-title'], ['技术纠正', '.run-guide.technique .card'], ['配速计算', '#pace-panel input']]) {
      await page.click(`.lib-entry:has-text("${name}")`)
      await page.waitForSelector(inside)
      assert.equal(await current(t), '资料库')
      await page.click('.lib-back')
      await page.waitForSelector('.lib-shelf')
    }
  })
  await step('课程和练习的详情', async () => {
    await page.click('.lib-entry:has-text("中长跑课程")')
    await page.click('#filter')
    await look(t, 'courses-filter')
    await page.locator('.run-guide .card').first().click()
    await page.waitForSelector('#mask[open]')
    await look(t, 'course')
    await page.click('#close')
    await page.click('.lib-back')
    await page.click('.lib-entry:has-text("技术纠正")')
    await page.locator('.run-guide .card').first().click()
    await page.waitForSelector('#mask[open]')
    await look(t, 'drill')
    await page.click('#close')
  })
}
// v32 squeezed names into a column of single characters between 761 and 1100 px.
async function readableNames(page) {
  const names = await page.$$eval('.wk-open strong', (list) => list.map((e) => ({ text: e.textContent, wide: e.clientWidth, cut: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1, size: parseFloat(getComputedStyle(e).fontSize) })))
  assert.ok(names.some((n) => n.text === LONG))
  for (const n of names) assert.ok(!n.cut && n.wide >= n.size * 6, JSON.stringify(n))
}

for (const name of Object.keys(SCREENS)) await kit.device(name, tour, { data: hard(), hash: 'library' })
await kit.device('ipad-tall', async (t) => {
  await t.step('周计划在 700 到 1101 像素宽都不挤', async () => {
    for (const width of [700, 701, 761, 820, 980, 1024, 1100, 1101]) {
      await t.page.setViewportSize({ width, height: 900 })
      await t.page.waitForSelector('.wk-lesson')
      await look(t, 'week-' + width)
      await readableNames(t.page)
    }
  })
}, { data: hard(), hash: 'design' })
await kit.device('ipad', everything, { data: practised(), hash: 'library' })
await kit.device('phone', everything, { data: practised(), hash: 'library' })
await kit.device('ipad', async (t) => {
  await t.step('第一次打开：没有学生和计划也说得清楚', async () => {
    await tab(t, '我的计划')
    await t.page.waitForSelector('.lib-empty')
    await look(t, 'first-mine')
    await t.page.click('[data-ready-plans]')
    await t.page.waitForSelector('.wk-ready[open]')
    await t.page.click('.wk-ready [data-close]')
    await look(t, 'first-week')
    assert.match(await t.read(), /还没有周计划/)
  })
}, { data: null, hash: 'library' })
await kit.end()
console.log('计划页全部通过', localDay())
