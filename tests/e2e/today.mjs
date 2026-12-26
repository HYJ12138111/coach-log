// 今天: a week, the chosen day, one box, four small buttons, and the two sheets. node tests/e2e/today.mjs   (SHOTS=<folder> keeps pictures)
import assert from 'node:assert/strict'
import { cleanRep } from '../../js/lib/model.js'
import { lesson, localDay, plans, records, SCREENS, start } from './kit.mjs'

// The browser lives on Shanghai time, and the seeded days have to be its days.
process.env.TZ = 'Asia/Shanghai'
const [today, yesterday, tomorrow] = [localDay(0), localDay(1), localDay(-1)]
const LONG = '赛前三周专项耐力课：热身后 6×800 米（前三趟节奏、后三趟比赛配速）接 4×200 米冲刺，间歇走慢跑交替'
const words = (date) => date.slice(5).replace('-', '/')

const text = (t, q) => t.page.locator(q).innerText()
const strip = (day) => `.today-days [data-day="${day}"]`
async function go(t, day) {
  while (!(await t.page.locator(strip(day)).count())) {
    const first = await t.page.locator('.today-days button').first().getAttribute('data-day')
    await t.page.click(`[data-shift="${day < first ? -7 : 7}"]`)
  }
  await t.page.locator(strip(day)).click()
  await t.page.waitForSelector(`${strip(day)}[aria-pressed=true]`)
}
// Answers every confirm() and remembers what it asked.
function answers(t) {
  const said = { list: [], yes: true }
  t.page.on('dialog', (d) => { said.list.push(d.message()); return said.yes ? d.accept() : d.dismiss() })
  return said
}
const inLesson = async (t) => {
  await t.page.waitForSelector('.live')
  const active = (await t.db('sessions')).filter((s) => s.status === 'active')
  assert.equal(active.length, 1)
  return active[0]
}
const twice = (t, q) => t.page.evaluate((q) => { const b = document.querySelector(q); b.click(); b.click() }, q)
const seeded = (change, lessons = {}) => { const d = records({ lessons }); change(d); return d }
// Stored lessons keep the planned row beside each rep; correcting one needs it.
const withOriginals = (d) => { for (const s of d.sessions) for (const r of s.reps) r.original = cleanRep(r) }

const kit = await start()

await kit.device('ipad', async (t) => {
  const { page, step } = t
  await step('nothing arranged: one question, no big block', async () => {
    assert.match(await text(t, 'main'), /今天练什么？/)
    assert.equal(await page.locator('.today-hero').count(), 0)
    assert.equal(await page.getAttribute(strip(today), 'aria-pressed'), 'true')
    assert.equal(await page.locator('.today-days button').count(), 7)
    assert.equal(await page.getByText('回到本周').count(), 0)
  })
  await step('arrange a plan for tomorrow, with a cue', async () => {
    await go(t, tomorrow)
    await page.click('.today-day [data-arrange]')
    assert.equal(await page.getAttribute(`.arrange-sheet [data-date="${tomorrow}"]`, 'aria-pressed'), 'true')
    assert.equal(await page.inputValue('.arrange-sheet input[type=date]'), tomorrow)
    assert.equal(await page.locator('.arrange-sheet [name=start]').isVisible(), false)
    await page.selectOption('.arrange-sheet select', 'sets')
    await page.fill('.arrange-sheet textarea', '第二大组控制摆臂')
    await page.click('.arrange-sheet [data-save]')
    await page.waitForSelector(`${strip(tomorrow)}[aria-pressed=true] i:not(.did)`)
    assert.match(await text(t, '.today-day'), /明天[\s\S]*两大组 300 米[\s\S]*第二大组控制摆臂/)
    assert.deepEqual((await t.db('students')).find((s) => s.id === 'zhang').lessons, { [tomorrow]: { id: 'sets', cue: '第二大组控制摆臂' } })
  })
  await step('from a plan card to today, then into the lesson, pressed twice', async () => {
    await go(t, today)
    await page.click('[data-open-plan=t400]')
    await page.click(`.plan-sheet [data-arrange="${today}"]`)
    await page.waitForSelector('.today-hero')
    assert.equal(await text(t, '.today-hero h1'), '400 米间歇')
    await page.click('.today-hero [data-arrange]')
    await page.fill('.arrange-sheet textarea', '前两趟控制节奏')
    await page.click('.arrange-sheet [data-save]')
    await page.waitForSelector('.today-cue')
    assert.equal(await text(t, '.today-cue'), '前两趟控制节奏')
    await twice(t, '[data-start]')
    const s = await inLesson(t)
    assert.deepEqual([s.templateId, s.studentId, s.cue, s.reps.length], ['t400', 'zhang', '前两趟控制节奏', 8])
    assert.equal((await t.db('sessions')).length, 8)
  })
})

await kit.device('ipad', async (t) => {
  const { page, step } = t
  await step('a revised plan is the new one in the week, the panel, the cards and the results', async () => {
    assert.match(await page.getAttribute(strip(today), 'aria-label'), /安排了 400 米间歇 加量/)
    assert.match(await text(t, strip(today)), /400 米间歇 加量/)
    assert.equal(await text(t, '.today-hero h1'), '400 米间歇 加量')
    assert.match(await text(t, '.today-hero'), /400m × 10/)
    const cards = await page.locator('.plan-cards .plan-open strong').allInnerTexts()
    assert.ok(cards.includes('400 米间歇 加量') && !cards.includes('400 米间歇'), cards.join())
    await go(t, localDay(9))
    assert.match(await text(t, strip(localDay(9))), /400 米间歇 加量/)
    assert.match(await text(t, '.today-list'), /400 米间歇 加量[\s\S]*平均 1:17\.6/)
  })
  await step('telling a result files it under the new version, never the old one', async () => {
    await page.click('[data-tell]')
    await page.fill('#draft-text', '10个400米，79、78、80、79、80、81、80、77、78、76秒')
    await page.click('#draft-parse')
    assert.equal(await page.inputValue('#draft-link'), 't400b')
    assert.deepEqual(await page.locator('#draft-link option').evaluateAll((o) => o.map((x) => x.value)), ['t400b', ''])
    page.once('dialog', (d) => d.accept())
    await page.click('#draft-cancel')
  })
  await step('its results open on that lesson', async () => {
    await page.click('[data-results=s3]')
    await page.waitForSelector('main[data-view=compare]')
    assert.equal(await page.evaluate(() => import('./js/ui/app.js').then((m) => m.state.params.sessionId)), 's3')
  })
  await step('and the lesson starts with the new content', async () => {
    await page.click('.topbar [data-view=record]')
    await page.click('[data-start]')
    const s = await inLesson(t)
    assert.deepEqual([s.templateId, s.reps.length], ['t400b', 10])
  })
}, { data: seeded((d) => {
  const [old] = d.templates
  d.templates.push({ ...old, id: 't400b', name: '400 米间歇 加量', reps: [...old.reps, ...old.reps.slice(0, 2)] })
  Object.assign(old, { archived: true, supersededBy: 't400b' })
}, { [today]: { id: 't400', cue: '' } }) })

await kit.device('ipad', async (t) => {
  const { page, step } = t, said = answers(t)
  await step('a past day shows its result, which can be corrected', async () => {
    await go(t, localDay(5))
    assert.match(await text(t, '.today-list'), /节奏跑 5 公里[\s\S]*16:00 · RPE 7[\s\S]*5km 19:45\.0/)
    await page.click('.today-list [data-correct=s4]')
    await page.locator('dialog[open] [name=time]').nth(1).fill('19:30')
    await page.click('dialog[open] [type=submit]')
    await page.waitForFunction(() => /19:30\.0/.test(document.querySelector('.today-list')?.innerText))
    assert.equal(await page.getAttribute(strip(localDay(5)), 'aria-pressed'), 'true')
    assert.equal((await t.db('sessions')).find((s) => s.id === 's4').reps[1].timeSec, 1170)
  })
  await step('telling a result defaults to the chosen day and is saved once', async () => {
    await go(t, yesterday)
    assert.match(await text(t, '.today-day'), /昨天[\s\S]*没有训练记录/)
    await page.click('[data-tell]')
    assert.match(await text(t, '#draft-title'), new RegExp('张三 · ' + words(yesterday)))
    await page.fill('#draft-text', '3个200米，30、31、32秒，间歇60秒，备注今天腿酸')
    await page.click('#draft-parse')
    assert.equal(await page.inputValue('#draft-date'), yesterday)
    await twice(t, '#narrative [type=submit]')
    await page.waitForSelector('.today-list')
    assert.equal(await page.getAttribute(strip(yesterday), 'aria-pressed'), 'true')
    assert.match(await text(t, '.today-list'), /200m×3[\s\S]*平均 31\.0/)
    const saved = (await t.db('sessions')).filter((s) => s.date === yesterday)
    assert.deepEqual([saved.length, saved[0].studentId, saved[0].status, saved[0].note], [1, 'zhang', 'done', '今天腿酸'])
  })
  await step('a day named in the words wins over the chosen one', async () => {
    await go(t, localDay(3))
    await page.click('[data-tell]')
    await page.fill('#draft-text', '昨天跑了3个200米，33、34、35秒，间歇60秒')
    await page.click('#draft-parse')
    assert.equal(await page.inputValue('#draft-date'), yesterday)
    await page.click('#narrative [type=submit]')
    await page.waitForSelector(`${strip(yesterday)}[aria-pressed=true]`)
    assert.equal(await page.locator('.today-list li').count(), 2)
    assert.match(await text(t, strip(yesterday)), /\+1/)
  })
  await step('a result typed in the box on a past day belongs to that day', async () => {
    await go(t, localDay(4))
    await page.fill('#ask', '5个100米，15、15、15、16、15秒')
    await page.click('[data-ask-told]')
    assert.equal(await page.inputValue('#draft-date'), localDay(4))
    assert.match(await text(t, '.draft-sum'), /5 组 · 认出 5 个用时/)
  })
  await step('no time, or a day that is still to come, is asked about before saving', async () => {
    await page.fill('#draft-date', tomorrow)
    await page.click('#narrative [type=submit]')
    assert.match(await text(t, '#narrative [role=alert]'), /今天之后/)
    said.list = []
    said.yes = false
    await page.fill('#draft-text', '5个100米')
    await page.click('#draft-parse')
    assert.match(said.list[0], /重新识别会换掉/)
    assert.equal(await page.inputValue('#draft-text'), '5个100米，15、15、15、16、15秒')
    assert.equal(await page.inputValue('#draft-date'), tomorrow)
    said.yes = true
    await page.click('#draft-cancel')
    assert.match(said.list[1], /放弃/)
    await page.waitForSelector('#narrative', { state: 'detached' })
  })
  await step('only the plan can be kept', async () => {
    await page.fill('#ask', '')
    await page.click('[data-tell]')
    await page.fill('#draft-text', '8个300米，分两大组，每组4趟，组内休45秒，大组间休3分钟。')
    await page.click('#draft-parse')
    assert.equal(await page.getAttribute('[data-kind=done]', 'aria-pressed'), 'true')
    await page.click('[data-kind=plan]')
    await page.fill('#draft-name', '两组三百')
    await page.click('#narrative [type=submit]')
    await page.waitForSelector('#narrative', { state: 'detached' })
    const t2 = (await t.db('templates')).find((x) => x.name === '两组三百')
    assert.deepEqual([t2.reps.length, t2.reps[3].restSec, t2.reps[7].setNo], [8, 180, 2])
    assert.match(t2.courseSet, /大组间休3分钟/)
    assert.equal(await page.getAttribute(strip(localDay(4)), 'aria-pressed'), 'true')
  })
}, { data: seeded(withOriginals) })

await kit.device('ipad', async (t) => {
  const { page, step } = t
  await step('weeks turn with the arrows, and there is one way back', async () => {
    const range = await text(t, '.today-bar>b')
    await page.click('[data-shift="-7"]')
    await page.click('[data-shift="-7"]')
    assert.notEqual(await text(t, '.today-bar>b'), range)
    assert.equal(await page.getAttribute(strip(localDay(14)), 'aria-pressed'), 'true')
    await page.getByText('回到本周').click()
    assert.equal(await text(t, '.today-bar>b'), range)
    assert.equal(await page.getAttribute(strip(today), 'aria-pressed'), 'true')
  })
  await step('typed words stay when another day is looked at', async () => {
    await page.fill('#ask', '400×8 休90')
    await go(t, yesterday)
    assert.equal(await page.inputValue('#ask'), '400×8 休90')
    assert.match(await text(t, '.answer'), /和「400 米间歇」一样/)
    await go(t, today)
  })
  await step('a known workout starts the saved plan', async () => {
    await twice(t, '[data-ask-start]')
    assert.equal((await inLesson(t)).templateId, 't400')
  })
})

await kit.device('ipad', async (t) => {
  const { page, step } = t
  await step('a result for yesterday is checked, then saved to yesterday', async () => {
    await page.fill('#ask', '昨天跑了3个400米，65、66、67秒，间歇90秒')
    await page.click('[data-ask-told]')
    assert.equal(await page.inputValue('#draft-date'), yesterday)
    await page.fill('[data-row="2"] .draft-time', '1:08')
    await page.click('#narrative [type=submit]')
    await page.waitForSelector(`${strip(yesterday)}[aria-pressed=true] .did`)
    const s = (await t.db('sessions')).find((x) => x.date === yesterday)
    assert.deepEqual(s.reps.map((r) => r.timeSec), [65, 66, 68])
  })
  await step('a new workout starts right away', async () => {
    await go(t, today)
    await page.fill('#ask', '300×5 休60')
    assert.match(await text(t, '.answer'), /新的一节课/)
    await page.click('[data-ask-start]')
    const s = await inLesson(t)
    assert.deepEqual([s.templateId, s.reps.map((r) => r.distanceM + '/' + r.restSec).join()], [null, Array(5).fill('300/60').join()])
  })
})

await kit.device('ipad', async (t) => {
  const { page, step } = t
  await step('nothing of 张三 is left on the page of 李四', async () => {
    assert.match(await text(t, 'main'), /只给张三的要求/)
    await go(t, localDay(5))
    assert.match(await text(t, '.today-list'), /节奏跑/)
    await page.click('#people [data-student=li]')
    await page.waitForFunction(() => /今天练什么/.test(document.querySelector('main')?.innerText))
    assert.equal(await page.getAttribute(strip(today), 'aria-pressed'), 'true')
    assert.equal(await page.locator('.today-hero, .today-list, .today-card, .today-note').count(), 0)
    const page4 = await text(t, 'main')
    assert.doesNotMatch(page4, /张三|只给|19:45|1:17|RPE/)
    assert.match(page4, /两大组 300 米[\s\S]*平均 51\.3[\s\S]*练过 2 次/)
    for (const [day, name] of [[localDay(5), ''], [localDay(2), ''], [tomorrow, ''], [localDay(3), '两大组 300 米']]) {
      await go(t, day)
      assert.equal(await page.locator(strip(day) + ' i').count(), name ? 1 : 0, day)
      if (name) assert.match(await text(t, '.today-list'), new RegExp(name))
    }
  })
  await step('and arranging for 李四 leaves 张三 alone', async () => {
    await go(t, tomorrow)
    await page.click('.today-day [data-arrange]')
    await page.selectOption('.arrange-sheet select', 'body')
    await page.click('.arrange-sheet [data-save]')
    await page.waitForSelector(strip(tomorrow) + ' i')
    const [li, zhang] = (await t.db('students')).sort((a, b) => a.id.localeCompare(b.id))
    assert.deepEqual(li.lessons, { [tomorrow]: { id: 'body', cue: '' } })
    assert.deepEqual(Object.keys(zhang.lessons).sort(), [today, tomorrow])
    assert.equal(zhang.lessons[tomorrow].id, 'tempo')
  })
}, { data: records({ lessons: { [today]: { id: 't400', cue: '只给张三的要求' }, [tomorrow]: { id: 'tempo', cue: '' } } }) })

await kit.device('ipad', async (t) => {
  const { page, step } = t, said = answers(t)
  await step('an unsaved cue is not lost by accident, and replacing a plan is asked first', async () => {
    await page.click('.today-hero [data-arrange]')
    await page.fill('.arrange-sheet textarea', '还没保存')
    said.yes = false
    await page.click('.arrange-sheet [data-close]')
    await page.mouse.click(8, 400)
    await page.keyboard.press('Escape')
    assert.equal(said.list.length, 3)
    assert.equal(await page.inputValue('.arrange-sheet textarea'), '还没保存')
    await page.selectOption('.arrange-sheet select', 'tempo')
    assert.equal(await page.inputValue('.arrange-sheet textarea'), '')
    assert.match(await text(t, '.lesson-info'), /原来安排的是「400 米间歇」/)
    await page.click('.arrange-sheet [data-save]')
    assert.match(said.list[3], /已经安排了「400 米间歇」，换成「节奏跑 5 公里」/)
    assert.equal((await t.db('students')).find((s) => s.id === 'zhang').lessons[today].id, 't400')
    await page.selectOption('.arrange-sheet select', 't400')
    assert.equal(await page.inputValue('.arrange-sheet textarea'), '还没保存')
  })
  await step('a change made elsewhere is reported, and the words stay', async () => {
    await page.evaluate(() => new Promise((resolve) => {
      const open = indexedDB.open('coach-log')
      open.onsuccess = () => {
        const tx = open.result.transaction('students', 'readwrite'), store = tx.objectStore('students')
        store.get('zhang').onsuccess = (e) => store.put({ ...e.target.result, name: '张三丰', updatedAt: new Date().toISOString() })
        tx.oncomplete = () => { open.result.close(); resolve() }
      }
    }))
    await page.click('.arrange-sheet [data-save]')
    await page.waitForFunction(() => document.querySelector('.arrange-sheet [role=alert]')?.textContent)
    assert.equal(await page.inputValue('.arrange-sheet textarea'), '还没保存')
    assert.equal((await t.db('students')).find((s) => s.id === 'zhang').name, '张三丰')
    said.yes = true
    await page.click('.arrange-sheet [data-close]')
    await page.reload()
    await page.waitForSelector('.today-hero')
  })
  await step('an arrangement can be taken back', async () => {
    await page.click('.today-hero [data-arrange]')
    await page.click('.arrange-sheet [data-unplan]')
    await page.waitForFunction(() => /今天练什么/.test(document.querySelector('main')?.innerText))
    assert.deepEqual((await t.db('students')).find((s) => s.id === 'zhang').lessons, {})
  })
  await step('save and start goes straight into the lesson', async () => {
    await go(t, tomorrow)
    await page.click('.today-day [data-arrange]')
    await page.click(`.arrange-sheet [data-date="${today}"]`)
    await page.selectOption('.arrange-sheet select', 'body')
    await twice(t, '.arrange-sheet [name=start]')
    assert.equal((await inLesson(t)).templateId, 'body')
  })
}, { data: records({ lessons: { [today]: { id: 't400', cue: '' } } }) })

await kit.device('ipad', async (t) => {
  const { page, step } = t
  await step('a deleted plan that is still arranged says so and can come back', async () => {
    assert.match(await text(t, '.today-note'), /安排的「400 米间歇」已经删除/)
    assert.equal(await page.locator('[data-start]').count(), 0)
    await go(t, tomorrow)
    await page.click('[data-clear]')
    await page.waitForSelector('.today-day [data-arrange]')
    assert.deepEqual(Object.keys((await t.db('students')).find((s) => s.id === 'zhang').lessons), [today])
    await go(t, today)
    await page.click('[data-undelete]')
    await page.waitForSelector('.today-hero [data-start]')
    assert.equal((await t.db('templates')).find((x) => x.id === 't400').archived, false)
  })
}, { data: seeded((d) => { d.templates[0].archived = true }, { [today]: { id: 't400', cue: '' }, [tomorrow]: { id: 't400', cue: '' } }) })

await kit.device('ipad', async (t) => {
  const { page, step } = t
  await step('changes for today only are what is shown and what starts', async () => {
    assert.match(await text(t, '.today-hero'), /有调整[\s\S]*400m × 5[\s\S]*200m/)
    assert.equal(await page.getAttribute('.today-hero .lane', 'aria-label'), '共 6 组')
    assert.match(await text(t, '.plan-cards [data-plan=t400]'), /400m × 8/)
    await page.click('[data-start]')
    const s = await inLesson(t)
    assert.equal(s.reps.filter((r) => r.change !== 'removed').map((r) => r.distanceM).join(), '400,400,400,400,400,200')
  })
}, { data: records({ lessons: { [today]: { id: 't400', cue: '', rows: plans.t400.reps.map((r, i) => ({ ...r, origin: i, ...(i === 5 ? { label: '200m', distanceM: 200 } : i > 5 ? { skip: true } : {}) })) } } }) })

await kit.device('ipad', async (t) => {
  const { page, step } = t
  await step('already practised and still arranged: the result, and once more', async () => {
    assert.match(await text(t, '.today-hero'), /今天已练[\s\S]*再练一次/)
    assert.match(await text(t, '.today-list'), /400 米间歇[\s\S]*平均 1:16\.6/)
    assert.match(await text(t, strip(today)), /400 米间歇/)
    assert.equal(await page.locator(strip(today) + ' .did').count(), 1)
  })
  await step('a day of three lessons, one of them only ticked off, and a plan that was not run', async () => {
    await go(t, localDay(2))
    assert.equal(await page.locator('.today-list li').count(), 3)
    const all = await text(t, '.today-day')
    assert.match(all, /3 组完成/)
    assert.match(all, /安排了「400 米间歇」，没有练/)
    assert.doesNotMatch(all, /NaN|undefined|null/)
    const [more, cell] = [await page.locator(strip(localDay(2)) + ' u').boundingBox(), await page.locator(strip(localDay(2))).boundingBox()]
    assert.equal(await text(t, strip(localDay(2)) + ' u'), '+2')
    assert.ok(more.width > 10 && more.x + more.width <= cell.x + cell.width)
  })
}, { data: seeded((d) => d.sessions.push(lesson({ id: 'x0', student: 'zhang', plan: 't400', daysAgo: 0, gain: 3 }), lesson({ id: 'x1', student: 'zhang', plan: 'sets', daysAgo: 2 }), lesson({ id: 'x2', student: 'zhang', plan: 'tempo', daysAgo: 2 })),
  { [today]: { id: 't400', cue: '' }, [localDay(2)]: { id: 't400', cue: '' } }) })

const bare = () => seeded((d) => { d.templates = []; d.sessions = [] })
await kit.device('phone', async (t) => {
  const { page, step } = t
  await step('no plan yet: every example can be started, tomorrow leads to the box', async () => {
    for (const b of await page.locator('[data-example]').all()) {
      await b.click()
      assert.equal(await page.locator('[data-ask-start]').isVisible(), true)
      await page.click('.ask-clear')
    }
    await go(t, tomorrow)
    await page.click('.today-day [data-arrange]')
    assert.equal(await page.evaluate(() => document.activeElement.id), 'ask')
    await go(t, today)
    await page.locator('[data-example]').first().click()
    await page.click('[data-ask-start]')
    assert.equal((await inLesson(t)).reps.length, 8)
  })
}, { data: bare() })

for (const [name, press, check] of [
  ['身体练习', '[data-physical="0"]', async (t) => { await t.page.click('.phys-picker [type=submit]'); assert.ok((await inLesson(t)).reps.every((r) => r.exerciseType === '身体练习')) }],
  ['力量训练', '[data-physical="1"]', async (t) => { await t.page.click('.phys-picker [type=submit]'); assert.ok((await inLesson(t)).reps.every((r) => r.exerciseType === '力量训练')) }],
  ['3D 跟练', '[data-demo]', async (t) => { await t.page.waitForSelector('main[data-view=library]') }],
  ['自由记录', '[data-free]', async (t) => { assert.deepEqual((({ templateId, reps }) => [templateId, reps.length])(await inLesson(t)), [null, 0]) }]
]) await kit.device('ipad', (t) => t.step(`the small button ${name}`, async () => { assert.equal(await text(t, press), name); await t.page.click(press); await check(t) }))

// ---------- every screen ----------
const full = () => seeded((d) => {
  d.templates[0].name = LONG
  d.sessions.push(...['t400', 'body', 'tempo'].map((plan, i) => lesson({ id: 'x' + i, student: 'zhang', plan, daysAgo: 1 })))
}, { [today]: { id: 't400', cue: '第一组不要冲，心率压在 165 以下；第三组开始提示摆臂，最后两组如果掉速超过 3 秒就停，改成慢跑。' }, [tomorrow]: { id: 'tempo', cue: '中间 5 公里按 4:10 配速' }, [localDay(3)]: { id: 'sets', cue: '' } })
for (const name of Object.keys(SCREENS)) {
  await kit.device(name, async (t) => {
    const { page, step, shot, overflow } = t
    const fits = async (label) => { await page.waitForTimeout(250); await shot(label); assert.deepEqual(await overflow(), [], label) }
    await step('everything fits: today, a past, an empty and a coming day', async () => {
      const [title, go1] = [await page.locator('.today-hero h1').boundingBox(), await page.locator('[data-start]').boundingBox()]
      assert.ok(title.y > 0 && go1.y + go1.height < SCREENS[name].height, 'name and start are on the first screen')
      await fits('today')
      for (const [label, day] of [['past', yesterday], ['missed', localDay(3)], ['future', tomorrow], ['free', localDay(-3)]]) { await go(t, day); await fits(label) }
    })
    await step('everything fits: both sheets', async () => {
      await go(t, today)
      await page.click('.today-hero [data-arrange]')
      await fits('arrange')
      await page.click('.arrange-sheet [data-close]')
      await go(t, localDay(3))
      await page.click('[data-tell]')
      await fits('tell')
      await page.fill('#draft-text', '8个300米，分两大组，成绩52、51、52、53、52、52、53、51秒，组内休45秒，大组间休3分钟，RPE 8，备注最后一组腿酸')
      await page.click('#draft-parse')
      await fits('told')
      const save = await page.locator('#narrative [type=submit]').boundingBox()
      assert.ok(save.y + save.height <= SCREENS[name].height)
    })
  }, { data: full() })
  await kit.device(name, async (t) => {
    await t.step('everything fits: nothing arranged', async () => {
      await t.page.waitForTimeout(250)
      await t.shot('empty')
      assert.deepEqual(await t.overflow(), [])
    })
  })
  await kit.device(name, async (t) => {
    await t.step('everything fits: the first visit', async () => {
      await t.page.waitForTimeout(250)
      await t.shot('first')
      assert.deepEqual(await t.overflow(), [])
    })
  }, { data: bare() })
}

await kit.end()
console.log('TODAY OK')
