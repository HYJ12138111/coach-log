// A lesson from the first rep to the last: node tests/e2e/live.mjs   (SHOTS=<dir> saves pictures)
import assert from 'node:assert/strict'
import { start, records, lesson, plans, SCREENS } from './kit.mjs'
import { addRep, startSession } from '../../js/lib/model.js'

const kit = await start()
const active = (over = {}) => {
  const s = lesson({ id: 'now', student: 'zhang', plan: 't400', daysAgo: 0, status: 'active', done: 0, ...over })
  return { ...s, reps: s.reps.map((r) => ({ ...r, original: { label: r.label, distanceM: r.distanceM, restSec: r.restSec, kind: r.kind, ...(r.setNo ? { setNo: r.setNo } : {}) } })) }
}
const free = (reps) => {
  const at = new Date()
  return { ...reps.reduce((s, r, i) => addRep(s, r, i, at), startSession({ student: { id: 'zhang' }, template: null, now: at })), id: 'now' }
}
const run = (label, distanceM, restSec) => ({ label, distanceM, restSec, kind: 'timed' })

function tools(t) {
  const { page } = t
  const go = page.locator('.lv-go')
  const type = async (digits) => { for (const k of digits) await page.locator(`.lv-pad [data-key="${k}"]`).click() }
  const face = () => page.locator('.lv-face').innerText()
  const stored = async () => (await t.db('sessions')).find((s) => s.id === 'now')
  // Writes happen right behind the screen: wait for the value instead of guessing a time.
  const until = async (test, what) => {
    for (let i = 0; i < 100; i++) { const s = await stored(); if (test(s)) return s; await page.waitForTimeout(30) }
    assert.fail(`never stored: ${what} ${JSON.stringify((await stored())?.reps.map((r) => [r.label, r.timeSec, r.done]))}`)
  }
  const more = async (name) => { await page.getByRole('button', { name: '更多' }).click(); await page.locator(`[data-more=${name}]`).click() }
  const row = (i) => page.locator(`[data-row="${i}"]`)
  // The button ignores a second tap for a moment after a result.
  const calm = () => page.waitForTimeout(430)
  return { go, type, face, stored, until, more, row, calm, record: async (digits) => { await type(digits); await go.click(); await calm() } }
}
const live = (screen, fn, session = active(), more = {}) => kit.device(screen, async (t) => { await t.page.waitForSelector('.live'); await fn({ ...t, ...tools(t) }) }, { data: records({ active: session, ...more }) })
const jobs = []
const together = (...work) => jobs.push(...work)

try {
  // ---------- the usual rep, on every screen ----------
  for (const screen of Object.keys(SCREENS)) together(() => live(screen, async (t) => {
    const { page, step, go, type, face, until, calm } = t
    const whole = async (label) => {
      assert.deepEqual(await t.overflow(), [], label)
      const inside = await page.evaluate(() => [...document.querySelectorAll('.lv-go,.lv-pad button,.lv-face,.lv-hr button')].filter((e) => e.offsetWidth).every((e) => {
        const r = e.getBoundingClientRect(), nav = document.querySelector('.topbar .nav').getBoundingClientRect()
        return r.top >= 0 && r.bottom <= (nav.top > innerHeight / 2 ? nav.top : innerHeight) && r.right <= innerWidth
      }))
      assert.equal(inside, true, label + ': pad and big button in sight without scrolling')
      assert.equal(await page.evaluate(() => {
        const box = (q) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(q)); return r.getBoundingClientRect() }
        const num = box('.lv-num'), mid = { left: num.left, right: num.right, top: num.top + num.height * .16, bottom: num.bottom - num.height * .16 }
        return ['.lv-cap', '.lv-top', '.lv-side', '.lv-foot'].map((q) => [q, box(q)]).filter(([, b]) => b.width && b.left < mid.right && b.right > mid.left && b.top < mid.bottom && b.bottom > mid.top).map(([q]) => q).join()
      }), '', label + ': the big number touches')
      assert.ok(await page.locator('.lv-list').evaluate((x) => x.offsetHeight) >= 96, label + ': two rows of the list stay visible')
    }
    await step('one rep at a time, with the last and best time and the pad', async () => {
      const text = await page.locator('.live').innerText()
      for (const words of [/400m/, /第 1 组/, /上次\s*1:17\.4/, /最好\s*1:17\.4/, /休90秒/, /0 \/ 8 组/, /出发/, /下课/]) assert.match(text, words)
      await t.shot('1-start'); await whole('start')
    })
    await step('digits alone are read as the time and one tap records it and starts the rest', async () => {
      await type('1182')
      assert.match(await face(), /1:18\.2/)
      await t.shot('2-typed'); await whole('typed')
      await go.click()
      const s = await until((s) => s.reps[0].timeSec === 78.2, '1:18.2')
      assert.equal(s.reps[0].done, true)
      assert.match(await face(), /休息[\s\S]*1:(30|29|28)/)
      assert.match(await page.locator('.lv-rep').innerText(), /第 2 组/)
      await t.shot('3-rest'); await whole('rest')
    })
    await step('the built-in stopwatch: out and in with the same button', async () => {
      await calm()
      await go.click()
      await page.waitForTimeout(1100)
      assert.match(await face(), /正在计时[\s\S]*0:01\.\d/)
      await t.shot('4-run'); await whole('run')
      await go.click()
      const s = await until((s) => s.reps[1].timeSec, 'stopwatch time')
      assert.ok(s.reps[1].timeSec > 1 && s.reps[1].timeSec < 3)
    })
    await step('heart rates go in by digits alone and the lesson goes on by itself', async () => {
      await page.locator('[data-do=hr]').click()
      assert.match(await face(), /心率/)
      await type('182'); await until((s) => s.reps[1].hrEnd === 182, 'heart rate at the end')
      await t.shot('5-heart'); await whole('heart')
      await type('131'); await until((s) => s.reps[1].hrRecover === 131, 'heart rate after the rest')
      assert.match(await page.locator('.lv-rep').innerText(), /第 3 组/)
    })
    await step('an earlier rep can be opened, corrected and left again', async () => {
      await t.row(0).click()
      assert.match(await page.locator('.lv-rep').innerText(), /第 1 组 · 已记 1:18\.2/)
      assert.match(await face(), /打新的数字就改第 1 组的用时/)
      await t.shot('6-picked'); await whole('picked')
      await type('1175'); await go.click()
      await until((s) => s.reps[0].timeSec === 77.5, 'corrected time')
      assert.match(await page.locator('.lv-rep').innerText(), /第 3 组/)
    })
    for (const [name, open] of [['edit', () => page.locator('[data-do=edit]').click()], ['more', () => page.getByRole('button', { name: '更多' }).click()], ['add', () => page.locator('[data-do=add]').click()], ['adjust', () => t.more('adjust')], ['outline', () => t.more('outline')]]) await step('sheet fits: ' + name, async () => {
      await open()
      await page.waitForSelector('dialog[open]')
      await t.shot('sheet-' + name)
      assert.deepEqual(await t.overflow(), [], name)
      await page.locator('dialog[open] [data-close]').first().click()
      await page.waitForSelector('dialog[open]', { state: 'detached' })
    })
  }))

  together(() => live({ width: 390, height: 664 }, async ({ page, step, go, type, until, row, overflow, shot }) => {
    await step('a short phone: number, button and pad fit, the list follows below', async () => {
      const low = await page.evaluate(() => [document.querySelector('.lv-pad').getBoundingClientRect().bottom, document.querySelector('.topbar .nav').getBoundingClientRect().top])
      assert.ok(low[0] <= low[1], low.join(' > '))
      await shot('short'); assert.deepEqual(await overflow(), [])
      await type('1182'); await go.click(); await until((s) => s.reps[0].timeSec === 78.2, 'time')
      await row(7).scrollIntoViewIfNeeded(); await row(7).click()
    })
  }))

  // ---------- fast and clumsy fingers ----------
  together(() => live('ipad', async ({ page, step, go, type, face, stored, until, calm, ...t }) => {
    await step('a second tap on 记下 or 完成 does nothing more', async () => {
      await type('780'); await go.dblclick()
      await until((s) => s.reps[0].timeSec === 78, 'first time')
      await page.waitForTimeout(300)
      assert.doesNotMatch(await face(), /正在计时/)
      assert.equal((await stored()).reps.filter((r) => r.done).length, 1)
    })
    await step('撤回 takes the last result back with its rest', async () => {
      await page.locator('[data-do=undo]').click()
      await until((s) => s.reps[0].timeSec == null && !s.reps[0].done, 'nothing')
      assert.match(await page.locator('.lv-rep').innerText(), /第 1 组/)
      assert.doesNotMatch(await face(), /休息/)
      // the digits are back: ⌫ corrects them, a new digit starts again
      assert.match(await face(), /1:18\.0/)
      await type('9'); assert.match(await face(), /打的是 9|0:09|^第 1 组用时\s*9/)
      await page.locator('[data-key=del]').click()
    })
    await step('a time that cannot be right is shown before it is stored', async () => {
      await type('20')
      assert.equal(await page.locator('.lv-face.lv-bad').count(), 1)
      await page.waitForTimeout(700)
      assert.match(await face(), /请核对/)
      await page.locator('[data-key=del]').click(); await page.locator('[data-key=del]').click()
      assert.equal((await stored()).reps[0].timeSec, null)
    })
    await step('digits not recorded yet survive looking elsewhere, a reload and another student', async () => {
      await type('77')
      await t.row(4).click(); await page.locator('[data-do=back]').click()
      assert.match(await face(), /1:17|77/)
      await page.reload(); await page.waitForSelector('.live')
      assert.match(await face(), /1:17|77/)
      await page.locator('#people [data-student=li]').click()
      await page.waitForFunction(() => !document.querySelector('.live'))
      assert.doesNotMatch(await page.locator('main').innerText(), /张三/)
      await page.locator('#people [data-student=zhang]').click(); await page.waitForSelector('.live')
      assert.match(await face(), /1:17|77/)
      await go.click(); await until((s) => s.reps[0].timeSec === 77, 'the waiting time')
    })
    await step('the rest goes on over a reload and can be made longer or skipped', async () => {
      await page.reload(); await page.waitForSelector('.live')
      const left = async () => { const [, m, s] = (await page.locator('.lv-num').innerText()).match(/(\d+):(\d\d)/); return m * 60 + +s }
      const before = await left()
      assert.ok(before > 60 && before <= 90, String(before))
      await page.locator('[data-do=longer]').click()
      assert.ok(await left() > before + 25)
      await page.locator('[data-do=skip]').click()
      assert.doesNotMatch(await face(), /后休息/)
    })
    await step('下课 with digits still waiting asks to record them first', async () => {
      await type('775')
      await page.locator('.lv-head [data-do=finish]').click()
      assert.match(await page.locator('#toast').innerText(), /还没记下/)
      assert.equal(await page.locator('.closing').count(), 0)
      await go.click(); await until((s) => s.reps[1].timeSec === 77.5, 'second time')
    })
    await step('a keyboard works too', async () => {
      await calm(); await page.keyboard.type('1:16.4'); await page.keyboard.press('Enter')
      await until((s) => s.reps[2].timeSec === 76.4, 'typed on a keyboard')
    })
    await step('a stopwatch run goes on over a reload and can be cancelled', async () => {
      await calm(); await go.click(); await page.waitForTimeout(400)
      await page.reload(); await page.waitForSelector('.live')
      assert.match(await face(), /正在计时/)
      page.once('dialog', (d) => d.accept())
      await page.locator('[data-do=cancel]').click()
      assert.doesNotMatch(await face(), /正在计时/)
      assert.equal((await stored()).reps[3].timeSec, null)
    })
  }))

  // ---------- small changes belong to this lesson only ----------
  together(() => live('ipad', async ({ page, step, stored, until, record, ...t }) => {
    const plan = async () => JSON.stringify((await t.db('templates')).find((x) => x.id === 't400'))
    const before = await plan()
    await step('changing, dropping and adding reps is marked here and leaves the plan alone', async () => {
      await record('785')
      await t.row(1).click(); await page.locator('[data-do=edit]').click()
      await page.locator('dialog [name=label]').fill('300m'); await page.locator('dialog [type=submit]').click()
      await until((s) => s.reps[1].change === 'modified' && s.reps[1].distanceM === 300, '300m')
      await page.waitForSelector('dialog', { state: 'detached' })
      await t.row(7).click(); await page.locator('[data-do=edit]').click(); await page.locator('dialog [data-act=remove]').click()
      await until((s) => s.reps[7].change === 'removed', 'dropped')
      await page.waitForSelector('dialog', { state: 'detached' })
      await page.locator('[data-do=again]').click()
      const s = await until((s) => s.reps.length === 9, 'added')
      assert.deepEqual([s.reps[8].change, s.reps[8].origin, s.reps[8].label], ['added', null, '400m'])
      const list = await page.locator('.lv-list').innerText()
      for (const words of [/改动/, /原 400m/, /本课不跑/, /新增/]) assert.match(list, words)
      assert.equal(await plan(), before)
    })
    await step('撤回 restores a dropped rep; a recorded one asks first', async () => {
      page.once('dialog', (d) => { assert.match(d.message(), /已经有记录/); d.dismiss() })
      await t.row(0).click(); await page.locator('[data-do=edit]').click(); await page.locator('dialog [data-act=remove]').click()
      assert.equal((await stored()).reps[0].change, null)
      await page.locator('dialog [data-close]').first().click(); await page.locator('[data-do=back]').click()
    })
    await step('加内容 adds a sentence to this lesson', async () => {
      const n = (await stored()).reps.length
      await page.locator('[data-do=add]').click()
      await page.locator('dialog[open] [name=line]').fill('200×2 休60'); await page.keyboard.press('Enter')
      const s = await until((s) => s.reps.length === n + 2, 'two more')
      assert.deepEqual([s.reps[n].distanceM, s.reps[n].restSec, s.reps[n].change], [200, 60, 'added'])
      await page.waitForSelector('dialog', { state: 'detached' })
      assert.equal(await plan(), before)
    })
    await step('a note is kept when the page closes', async () => {
      await t.row(0).click(); await page.locator('[data-do=edit]').click()
      await page.locator('dialog [name=note]').fill('右腿有点紧'); await page.locator('dialog [name=label]').focus()
      await until((s) => s.reps[0].note === '右腿有点紧', 'note')
      await page.locator('dialog [data-close]').first().click(); await page.waitForSelector('dialog', { state: 'detached' })
      assert.match(await page.locator('.lv-list').innerText(), /右腿有点紧/)
    })
    await step('all remaining reps can be changed in one go', async () => {
      await t.more('adjust')
      await t.shot('adjust')
      const rest = page.locator('dialog[open] input').first()
      assert.ok(await rest.count())
      await page.locator('dialog[open] [data-close]').first().click(); await page.waitForSelector('dialog', { state: 'detached' })
      assert.equal(await plan(), before)
    })
    await step('放弃 asks and then removes only this lesson', async () => {
      const others = (await t.db('sessions')).length - 1
      page.once('dialog', (d) => d.dismiss()); await t.more('discard'); await page.waitForTimeout(100)
      assert.ok(await stored())
      page.once('dialog', (d) => d.accept()); await t.more('discard')
      await page.waitForSelector('.live', { state: 'detached' })
      assert.equal((await t.db('sessions')).length, others)
    })
  }))

  // ---------- sets, warm-up and strength ----------
  together(
    ...['ipad', 'phone', 'ipad-tall'].map((screen) => () => live(screen, async ({ page, step, face, record, until, ...t }) => {
      await step('sets: name of the rep, short rest inside and long rest between sets', async () => {
        assert.match(await page.locator('.lv-rep').innerText(), /第 1 大组第 1 趟/)
        await record('520'); assert.match(await face(), /组内间歇[\s\S]*0:4\d/)
        for (const x of ['521', '522', '523']) await record(x)
        await until((s) => s.reps[3].timeSec === 52.3, 'first set')
        assert.match(await face(), /大组间歇[\s\S]*(3:00|2:5\d)/)
        assert.match(await page.locator('.lv-rep').innerText(), /第 2 大组第 1 趟/)
        await t.shot('sets'); assert.deepEqual(await t.overflow(), [])
        assert.ok(await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.lv-num')); const n = r.getBoundingClientRect(), s = document.querySelector('.lv-side').getBoundingClientRect(); return n.right <= s.left || n.bottom <= s.top + 14 }), 'rest clock beside its buttons')
      })
    }, active({ plan: 'sets' }))),
    () => live('ipad', async ({ page, step, go, face, until, calm, ...t }) => {
      await step('strength: one big button, no pad, rest in between, then 下课', async () => {
        assert.equal(await page.locator('.lv-pad').isVisible(), false)
        assert.match(await go.innerText(), /完成/)
        await t.shot('body'); assert.deepEqual(await t.overflow(), [])
        await go.dblclick(); await until((s) => s.reps[0].done, 'first set done'); await page.waitForTimeout(200)
        assert.match(await face(), /休息|间歇/)
        for (const i of [1, 2]) { await calm(); await go.click(); await until((s) => s.reps[i].done, 'set ' + i) }
        await calm(); assert.match(await go.innerText(), /下课/)
        await t.shot('done')
        await go.click(); await page.waitForSelector('.closing[open]')
      })
    }, active({ plan: 'body' })),
    () => live('ipad', async ({ page, step, record, until, ...t }) => {
      await step('warm-up in minutes and a long run read their digits by their own size', async () => {
        await record('1000'); await until((s) => s.reps[0].timeSec === 600, 'ten minutes')
        await record('1945'); await until((s) => s.reps[1].timeSec === 1185, '19:45')
      })
    }, active({ plan: 'tempo' }))
  )

  // ---------- a lesson without a plan ----------
  together(() => live('ipad-tall', async ({ page, step, until, record, stored, ...t }) => {
    await step('nothing in it yet: one line adds the content', async () => {
      await t.shot('empty'); assert.deepEqual(await t.overflow(), [])
      const line = page.locator('.lv-first input[type=text],.lv-first input:not([type])').first()
      await line.fill('400×3 休90'); await page.locator('.lv-first').getByRole('button', { name: /加入|添加|加/ }).first().click()
      const s = await until((s) => s.reps.length === 3, 'three reps')
      assert.deepEqual(s.reps.map((r) => [r.distanceM, r.restSec]), [[400, 90], [400, 90], [400, 90]])
    })
    await step('rows can be moved with the keyboard and by dragging, results stay with their row', async () => {
      await page.locator('[data-do=again]').click(); await until((s) => s.reps.length === 4, 'one more')
      await record('800'); await until((s) => s.reps[0].timeSec === 80, 'first')
      await page.locator('[data-grip="0"]').focus(); await page.keyboard.press('ArrowDown')
      await until((s) => s.reps[1].timeSec === 80 && s.reps[0].timeSec == null, 'moved')
    })
  }, free([])))

  // ---------- storing fails, or the lesson is changed elsewhere ----------
  together(() => live('ipad', async ({ page, step, type, go, face, stored, until, errors }) => {
    await step('a write that fails gives the digits back', async () => {
      await page.evaluate(() => { const put = IDBObjectStore.prototype.put; window.__put = put; IDBObjectStore.prototype.put = function () { this.transaction.abort() } })
      await type('781'); await go.click()
      await page.waitForFunction(() => /没存上/.test(document.querySelector('#toast')?.innerText))
      assert.match(await face(), /1:18\.1/)
      assert.equal((await stored()).reps[0].timeSec, null)
      assert.deepEqual(errors, []) // told on screen, nothing escapes
      await page.evaluate(() => { IDBObjectStore.prototype.put = window.__put })
      await page.waitForTimeout(450); await go.click(); await until((s) => s.reps[0].timeSec === 78.1, 'second try')
    })
    await step('slow storage: fast results all arrive in order', async () => {
      await page.evaluate(() => {
        const open = IDBDatabase.prototype.transaction
        IDBDatabase.prototype.transaction = function (...a) { const until = performance.now() + 60, tx = open.apply(this, a); if (a[1] === 'readwrite') { const s = tx.objectStore([].concat(a[0])[0]); const hold = () => { if (performance.now() < until) s.count().onsuccess = hold }; hold() } return tx }
      })
      for (const x of ['781', '782', '783']) { await type(x); await go.click(); await page.waitForTimeout(420) }
      const s = await until((s) => s.reps[3].timeSec === 78.3, 'three quick results')
      assert.deepEqual(s.reps.slice(0, 4).map((r) => r.timeSec), [78.1, 78.1, 78.2, 78.3])
    })
  }))

  // ---------- starting twice ----------
  together(() => kit.device('ipad', async ({ page, step, db }) => {
    await step('two taps on 开始 make one lesson', async () => {
      await page.locator('[data-go]').first().dblclick()
      await page.waitForSelector('.live')
      await page.waitForTimeout(300)
      assert.equal((await db('sessions')).filter((s) => s.status === 'active').length, 1)
    })
  }))

  // A few at a time, so that timing on the page stays real.
  const errors = []
  await Promise.all(Array.from({ length: 3 }, async () => { for (let job; (job = jobs.shift());) await job().catch((e) => errors.push(e)) }))
  if (errors.length) { for (const e of errors) console.error(e.stack?.slice(0, 1200) || e); process.exitCode = 1 } else console.log('LIVE OK')
} finally { await kit.end() }
