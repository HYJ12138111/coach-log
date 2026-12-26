// The end of a lesson: node tests/e2e/closing.mjs   (SHOTS=<dir> saves pictures)
import assert from 'node:assert/strict'
import { start, records, lesson, plans, SCREENS } from './kit.mjs'
import { addRep, editRep, listChanges, removeRep, startSession, updateRepResult } from '../../js/lib/model.js'

const kit = await start()

// The lesson page belongs to another file: this is the only place that knows its button.
async function openClosing(page) {
  await page.getByRole('button', { name: /^(下课|完成本课)$/ }).first().click()
  await page.waitForSelector('.closing[open]')
}
const SAVE = '.closing [data-action="confirm-finish"]', BACK = '.closing [data-action="cancel"]'
const closed = (page) => page.waitForSelector('.closing', { state: 'detached' })
const alert = (page) => page.locator('.closing [role=alert]').innerText()
const field = (page, name) => page.locator('.closing').getByLabel(name, { exact: true })

// Lessons in progress, made by the app's own functions.
const at = new Date()
const plan = (id) => ({ id, ...plans[id] })
const timed = (s, times) => times.reduce((all, t, i) => (t == null ? all : updateRepResult(all, i, { timeSec: t }, at)), s)
const planned = (id, times, student = 'zhang') => ({ ...timed(startSession({ student: { id: student }, template: plan(id), now: at }), times), id: 'now' })
const free = (reps, times, more = {}) => ({ ...timed(reps.reduce((s, r, i) => addRep(s, r, i, at), startSession({ student: { id: 'zhang' }, template: null, now: at })), times), id: 'now', ...more })
const eight = [75.4, 74.9, 76.1, 75.6, 76.3, 75.9, 76.5, 74.2] // two seconds faster than last time (s3)
const changed = () => {
  let s = planned('t400', eight.slice(0, 7))
  s = editRep(s, 2, { label: '300m', distanceM: 300 }, at)
  s = removeRep(s, 7, at)
  return updateRepResult(addRep(s, { label: '200m', distanceM: 200, restSec: 0, kind: 'timed' }, 8, at), 8, { timeSec: 33.1 }, at)
}
// Not hidden under the footer or scrolled away.
const seen = (locator) => locator.evaluate((x) => {
  const r = x.getBoundingClientRect(), body = document.querySelector('.closing .sheet-body').getBoundingClientRect()
  return r.top >= body.top - 1 && r.bottom <= body.bottom + 1
})
const now = async (t) => (await t.db('sessions')).find((s) => s.id === 'now')
const steady = (rows) => rows.map((r) => ({ ...r })).sort((a, b) => (a.id < b.id ? -1 : 1))

try {
  // ---------- the usual end, on every screen ----------
  for (const screen of Object.keys(SCREENS)) {
    await kit.device(screen, async (t) => {
      const { page, step } = t
      await step('one look: how it went, effort, state, note and the save button, without scrolling', async () => {
        await openClosing(page)
        const text = await page.locator('.closing').innerText()
        for (const words of [/张三/, /400 米间歇/, /平均 1:15\.6/, /8 组全部完成/, /比上次平均快 2\.0 秒/, /强度/, /状态/, /轻松/, /适中/, /极限/]) assert.match(text, words)
        assert.doesNotMatch(text, /NaN|undefined|没有记录|改了|新计划/)
        await t.shot('1-open')
        const inSight = await page.evaluate(() => {
          const d = document.querySelector('.closing'), foot = d.querySelector('footer').getBoundingClientRect()
          const low = Math.max(...['[data-rpe="10"]', '[data-stars="5"]', '#closing-note'].map((q) => d.querySelector(q).getBoundingClientRect().bottom))
          return { note: low <= foot.top, save: foot.bottom <= innerHeight, folded: [...d.querySelectorAll('details')].every((x) => !x.open) }
        })
        assert.deepEqual(inSight, { note: true, save: true, folded: true })
        const small = await page.locator('.closing button').evaluateAll((all) => all.filter((b) => b.offsetWidth < 44 || b.offsetHeight < 44).map((b) => b.outerHTML))
        assert.deepEqual(small, [])
        assert.deepEqual(await t.overflow(), [])
      })
      await step('two taps and save', async () => {
        const before = await t.db('templates')
        await page.click('.closing [data-rpe="9"]')
        await page.click('.closing [data-rpe="8"]')
        await page.click('.closing [data-stars="4"]')
        await page.fill('#closing-note', '后两组咬得住')
        await t.shot('2-filled')
        await page.click(SAVE)
        await closed(page)
        const s = await now(t)
        assert.deepEqual([s.status, s.rpe, s.stars, s.note, s.templateId], ['done', 8, 4, '后两组咬得住', 't400'])
        assert.deepEqual(s.reps.map((r) => r.timeSec), eight)
        assert.deepEqual(await t.db('templates'), before)
        await page.waitForSelector('main[data-view="compare"]')
      })
    }, { data: records({ active: planned('t400', eight) }) })
  }

  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('a second tap takes the choice back, and what was entered during the lesson is filled in', async () => {
      await openClosing(page)
      assert.equal(await page.getAttribute('.closing [data-rpe="6"]', 'aria-pressed'), 'true')
      assert.equal(await page.getAttribute('.closing [data-stars="2"]', 'aria-pressed'), 'true')
      assert.equal(await page.inputValue('#closing-note'), '左腿有点紧')
      await page.click('.closing [data-rpe="6"]')
      await page.click('.closing [data-stars="2"]')
      assert.equal(await page.locator('.closing [aria-pressed=true]').count(), 0)
    })
    await step('reps without a result are named, and saving is not blocked', async () => {
      assert.match(await page.locator('.closing').innerText(), /还有 2 组没有记录/)
      await page.click(SAVE)
      await closed(page)
      const s = await now(t)
      assert.deepEqual([s.status, s.rpe, s.stars, s.note], ['done', null, null, '左腿有点紧'])
      assert.equal(s.reps.filter((r) => r.done).length, 6)
    })
  }, { data: records({ active: { ...planned('t400', eight.slice(0, 6)), rpe: 6, stars: 2, note: '左腿有点紧' } }) })

  // ---------- changes made during the lesson ----------
  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('small changes: the plan stays as it was, the lesson keeps the marks', async () => {
      const before = await t.db('templates')
      await openClosing(page)
      const line = await page.locator('.closing-plan summary').innerText()
      assert.match(line, /改了 3 处/)
      assert.match(line, /只算这节课/)
      assert.match(line, /计划不变/)
      assert.match(line, /第3组 400m→300m/)
      await t.shot('3-changed')
      await page.click('.closing-plan summary')
      const text = await page.locator('.closing-plan').innerText()
      for (const words of [/第3组 400m→300m/, /少跑1组：第8组 400m/, /加1组：200m/, /只算这节课/, /存成新计划/]) assert.match(text, words)
      assert.equal(await page.locator('.closing [name=save-mode]:checked').inputValue(), 'minor')
      assert.equal(await page.locator('#plan-name').isVisible(), false)
      await page.locator('.closing-plan').scrollIntoViewIfNeeded()
      await t.shot('4-changed-open')
      assert.deepEqual(await t.overflow(), [])
      await page.click(SAVE)
      await closed(page)
      assert.deepEqual(await t.db('templates'), before)
      const s = await now(t)
      assert.deepEqual([s.status, s.templateId], ['done', 't400'])
      assert.deepEqual(listChanges(s), listChanges(changed()))
    })
  }, { data: records({ active: changed() }) })

  await kit.device('phone', async (t) => {
    const { page, step } = t
    await step('a big change becomes a second plan, and both plans are there', async () => {
      const before = steady(await t.db('templates'))
      await openClosing(page)
      await page.click('.closing-plan summary')
      await page.check('.closing [name=save-mode][value=new]')
      assert.match(await page.locator('.closing-plan summary').innerText(), /存成新计划/)
      await page.fill('#plan-name', '')
      await page.click(SAVE)
      assert.match(await alert(page), /名字/)
      assert.equal((await now(t)).status, 'active')
      await page.fill('#plan-name', '400 变 300')
      await page.locator('#plan-name').scrollIntoViewIfNeeded()
      await t.shot('5-new-plan')
      assert.deepEqual(await t.overflow(), [])
      await page.click(SAVE)
      await closed(page)
      const all = await t.db('templates'), made = all.find((x) => x.name === '400 变 300'), s = await now(t)
      assert.deepEqual(steady(all.filter((x) => x !== made)), before)
      assert.deepEqual(made.reps.map((r) => r.label), ['400m', '400m', '300m', '400m', '400m', '400m', '400m', '200m'])
      assert.equal(s.templateId, made.id)
      assert.deepEqual(listChanges(s), [])
    })
  }, { data: records({ active: changed() }) })

  // ---------- a lesson without a plan ----------
  const six = Array.from({ length: 6 }, () => ({ label: '600m', distanceM: 600, restSec: 120, kind: 'timed' }))
  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('a free lesson becomes one plan, however fast the button is tapped', async () => {
      await openClosing(page)
      assert.match(await page.locator('.closing-plan summary').innerText(), /存成计划「600m×6 休120s」/)
      await t.shot('6-free')
      await page.dblclick(SAVE)
      await closed(page)
      await page.waitForSelector('main[data-view="compare"]')
      await page.waitForTimeout(200)
      const made = (await t.db('templates')).filter((x) => !plans[x.id]), s = await now(t)
      assert.deepEqual(made.map((x) => [x.name, x.reps.length, x.courseSet]), [['600m×6 休120s', 6, '间歇课 / 加了放松']])
      assert.deepEqual([s.status, s.templateId, listChanges(s).length], ['done', made[0].id, 0])
      assert.equal((await t.db('sessions')).filter((x) => x.templateId === made[0].id).length, 1)
    })
  }, { data: records({ active: free(six, [110, 111, 112, 111, 110, 109], { blankNotes: ['间歇课', '加了放松'] }) }) })

  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('the same work as an existing plan counts for that plan', async () => {
      const before = await t.db('templates')
      await openClosing(page)
      assert.match(await page.locator('.closing-plan summary').innerText(), /计入「400 米间歇」/)
      assert.match(await page.locator('.closing-result').innerText(), /比上次平均快 2\.0 秒/)
      await page.click('.closing-plan summary')
      await t.shot('7-same-work')
      await page.click(SAVE)
      await closed(page)
      assert.deepEqual(await t.db('templates'), before)
      const s = await now(t)
      assert.deepEqual([s.status, s.templateId, listChanges(s).length], ['done', 't400', 0])
    })
  }, { data: records({ active: free(plans.t400.reps, eight) }) })

  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('or becomes a plan of its own when the coach says so', async () => {
      await openClosing(page)
      await page.click('.closing-plan summary')
      await page.check('.closing [name=save-mode][value=new]')
      await page.fill('#plan-name', '比赛周 400')
      await page.click(SAVE)
      await closed(page)
      const made = (await t.db('templates')).find((x) => x.name === '比赛周 400')
      assert.equal((await now(t)).templateId, made.id)
      assert.equal((await t.db('templates')).length, 5)
    })
  }, { data: records({ active: free(plans.t400.reps, eight, { blankTitle: '周三的课' }) }) })

  // ---------- the folded fields ----------
  await kit.device('ipad', async (t) => {
    const { page, step } = t
    const more = page.locator('.closing-more'), run = page.locator('.closing [data-result-index="1"]')
    await step('a wrong entry opens its fold, says why and saves nothing', async () => {
      await openClosing(page)
      await more.locator('summary').first().click()
      await field(page, '第2组实际间歇').fill('一分半')
      await more.locator('summary').first().click()
      assert.equal(await more.evaluate((x) => x.open), false)
      await page.click(SAVE)
      assert.match(await alert(page), /第2组间歇请填秒数或分:秒/)
      assert.equal(await more.evaluate((x) => x.open), true)
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), '第2组实际间歇')
      assert.equal(await seen(field(page, '第2组实际间歇')), true)
      assert.equal((await now(t)).status, 'active')
      await t.shot('8-wrong')
    })
    await step('kilometre splits that do not add up are shown too', async () => {
      await field(page, '第2组实际间歇').fill('90')
      await run.locator('.lap-input summary').click()
      await run.locator('textarea').fill('3:58 3:57 3:56 3:55 3:40')
      await run.locator('.lap-input summary').click()
      await more.locator('summary').first().click()
      await page.click(SAVE)
      assert.match(await alert(page), /分段合计/)
      assert.equal(await run.locator('textarea').evaluate((x) => x === document.activeElement), true)
      assert.equal(await seen(run.locator('textarea')), true)
      assert.equal((await now(t)).status, 'active')
    })
    await step('once corrected, everything in the fold is saved', async () => {
      await run.locator('textarea').fill('3:58 3:57 3:56 3:55 3:59')
      await field(page, '第1组实际间歇').fill('0')
      await field(page, '第1组实际间歇').press('Enter')
      assert.equal(await field(page, '第2组实际用时').evaluate((x) => x === document.activeElement), true, 'return goes to the next box')
      await page.fill('#closing-total', '48:20')
      await field(page, '第3组实际用时').fill('602')
      await field(page, '第3组实际用时').blur()
      assert.equal(await field(page, '第3组实际用时').inputValue(), '10:02.0', 'shows how it was read')
      assert.match(await page.locator('.closing-result').innerText(), /3 组全部完成/)
      await t.shot('9-more')
      assert.deepEqual(await t.overflow(), [])
      await page.click(SAVE)
      await closed(page)
      const s = await now(t)
      assert.deepEqual([s.status, s.elapsedSec], ['done', 2900])
      assert.deepEqual(s.reps.map((r) => [r.timeSec, r.actualRestSec, r.done]), [[600, 0, true], [1185, 90, true], [602, null, true]])
      assert.deepEqual(s.reps[1].laps.map((x) => x.timeSec), [238, 237, 236, 235, 239])
    })
  }, { data: records({ active: planned('tempo', [600, 1185]) }) })

  // ---------- going back ----------
  await kit.device('ipad', async (t) => {
    const { page, step } = t
    const filled = async () => {
      await openClosing(page)
      return page.evaluate(() => [...document.querySelectorAll('.closing [aria-pressed=true]')].map((b) => b.dataset.rpe || b.dataset.stars).concat(document.querySelector('#closing-note').value))
    }
    await step('going on with the lesson keeps effort, state, note, rests and the plan name', async () => {
      await openClosing(page)
      await page.click('.closing [data-rpe="7"]')
      await page.click('.closing [data-stars="3"]')
      await page.fill('#closing-note', '第三组后腿发沉')
      await page.click('.closing-plan summary')
      await page.check('.closing [name=save-mode][value=new]')
      await page.fill('#plan-name', '减量版')
      await page.click('.closing-more>summary')
      await field(page, '第1组实际间歇').fill('95')
      await page.click(BACK)
      await closed(page)
      assert.equal(await page.locator('.live').count(), 1)
      const s = await now(t)
      assert.deepEqual([s.status, s.rpe, s.stars, s.note, s.reps[0].actualRestSec], ['active', 7, 3, '第三组后腿发沉', 95])
      assert.deepEqual(await filled(), ['7', '3', '第三组后腿发沉'])
      assert.match(await page.locator('.closing-plan summary').innerText(), /存成新计划「减量版」/)
    })
    await step('so do the cross and the escape key, without a question', async () => {
      await page.click('.closing [data-rpe="8"]')
      await page.click('.closing [data-close]')
      await closed(page)
      assert.deepEqual(await filled(), ['8', '3', '第三组后腿发沉'])
      await page.fill('#closing-note', '收得早')
      await page.keyboard.press('Escape')
      await closed(page)
      assert.deepEqual(await filled(), ['8', '3', '收得早'])
    })
    await step('a long note is shown in full', async () => {
      await page.fill('#closing-note', '前程控制得好，第五组开始右肩发紧，摆臂幅度变小。提醒以后放松，再把最后两组的节奏重新找回来，下次课前多做一组摆臂练习。')
      assert.equal(await page.evaluate(() => { const n = document.querySelector('#closing-note'); return n.scrollHeight <= n.clientHeight + 1 }), true)
    })
    await step('a reload while the page is open loses nothing', async () => {
      await page.click('.closing [data-stars="5"]')
      await page.fill('#closing-note', '电话来了')
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))) // what iPadOS sends when the app goes away
      await page.waitForTimeout(200)
      await page.reload()
      await page.waitForSelector('.live')
      assert.deepEqual(await filled(), ['8', '5', '电话来了'])
    })
    await step('a wrong entry also stops the way back, so it cannot vanish', async () => {
      await page.click('.closing-more>summary')
      await page.fill('#closing-total', '四十分钟')
      await page.click(BACK)
      assert.match(await alert(page), /整课用时/)
      assert.equal(await page.inputValue('#closing-total'), '四十分钟')
      await page.fill('#closing-total', '')
      await page.click(BACK)
      await closed(page)
    })
  }, { data: records({ active: changed() }) })

  // ---------- storing goes wrong ----------
  await kit.device('ipad', async (t) => {
    const { page, step } = t
    const elsewhere = (updatedAt) => page.evaluate((updatedAt) => new Promise((resolve) => {
      const open = indexedDB.open('coach-log')
      open.onsuccess = () => {
        const store = open.result.transaction('sessions', 'readwrite').objectStore('sessions'), get = store.get('now')
        get.onsuccess = () => { const was = get.result.updatedAt; store.put({ ...get.result, updatedAt }).onsuccess = () => { open.result.close(); resolve(was) } }
      }
    }), updatedAt)
    await step('a lesson changed elsewhere is not overwritten: the reason is shown and saving can be tried again', async () => {
      await openClosing(page)
      await page.click('.closing [data-rpe="5"]')
      await page.waitForTimeout(100)
      const was = await elsewhere('2030-01-01T00:00:00.000Z')
      await page.click(SAVE)
      await page.waitForFunction(() => /已经变化/.test(document.querySelector('.closing [role=alert]')?.textContent))
      assert.equal((await now(t)).status, 'active')
      assert.equal(await page.isEnabled(SAVE), true)
      await t.shot('10-conflict')
      await elsewhere(was)
      await page.click(SAVE)
      await closed(page)
      assert.deepEqual([(await now(t)).status, (await now(t)).rpe], ['done', 5])
    })
  }, { data: records({ active: planned('t400', eight) }) })

  // ---------- each student on their own, and odd lessons ----------
  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('李四 is never compared with 张三', async () => {
      await page.click('#people [data-student=li]')
      await openClosing(page)
      const text = await page.locator('.closing').innerText()
      assert.match(text, /李四/)
      assert.doesNotMatch(text, /张三|比上次/)
      await page.click('.closing [data-rpe="7"]')
      await page.click(SAVE)
      await closed(page)
      const all = await t.db('sessions')
      assert.equal(all.find((s) => s.id === 'now').studentId, 'li')
      assert.equal(all.filter((s) => s.studentId === 'zhang' && s.status === 'done').length, 5)
    })
  }, { data: records({ active: planned('t400', eight, 'li') }) })

  const LONG = '赛前第三周 8×400 米 + 4×200 米 混合间歇（控制在五千米比赛配速，不许超速）'
  const many = () => {
    const d = records(), reps = Array.from({ length: 34 }, (_, i) => ({ label: i % 2 ? '200m' : '400m', distanceM: i % 2 ? 200 : 400, restSec: 60, kind: 'timed' }))
    d.templates.push({ id: 'many', name: LONG, reps, archived: false, createdAt: at.toISOString(), updatedAt: at.toISOString() })
    let s = startSession({ student: { id: 'zhang' }, template: { id: 'many', reps }, now: at })
    for (let i = 0; i < 34; i++) if (i % 3) s = editRep(updateRepResult(s, i, { timeSec: 40 + i }, at), i, { restSec: 45 }, at)
    d.sessions.push({ ...s, id: 'now' })
    return d
  }
  for (const screen of ['ipad-tall', 'phone']) {
    await kit.device(screen, async (t) => {
      await t.step('34 reps, 22 changes and a very long name stay on the page', async () => {
        await openClosing(t.page)
        await t.shot('11-many')
        assert.match(await t.page.locator('.closing-plan summary').innerText(), /改了 22 处/)
        await t.page.click('.closing-plan summary')
        await t.page.check('.closing [name=save-mode][value=new]')
        const name = await t.page.inputValue('#plan-name')
        assert.ok(name.length <= 80 && /00m 休\d\ds…$/.test(name), name)
        await t.page.click('.closing-more>summary')
        await t.page.waitForTimeout(50)
        assert.equal(await seen(field(t.page, '第1组实际用时')), true, 'an opened fold comes into view')
        await t.shot('12-many-open')
        assert.deepEqual(await t.overflow(), [])
        assert.doesNotMatch(await t.page.locator('.closing').innerText(), /NaN|undefined/)
      })
    }, { data: many() })
  }

  const strength = startSession({ student: { id: 'zhang' }, template: plan('body'), now: at })
  await kit.device('phone', async (t) => {
    const { page, step } = t
    await step('work that is only ticked off has no times and no average', async () => {
      await openClosing(page)
      const text = await page.locator('.closing-result').innerText()
      assert.match(text, /3 组全部完成/)
      assert.doesNotMatch(text, /NaN|平均|比上次|没有记录/)
      await t.shot('13-body')
      assert.deepEqual(await t.overflow(), [])
      await page.click(SAVE)
      await closed(page)
      assert.deepEqual((await now(t)).reps.map((r) => r.done), [true, true, true])
    })
  }, { data: records({ active: { ...[0, 1, 2].reduce((s, i) => updateRepResult(s, i, { done: true }, at), strength), id: 'now' } }) })

  console.log('CLOSING OK')
} finally { await kit.end() }
