// First visit, students, backup: node tests/e2e/settings.mjs   (SHOTS=<dir> saves pictures)
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { start, records, lesson, SCREENS } from './kit.mjs'

const kit = await start()
const folder = await mkdtemp(join(tmpdir(), 'coach-log-'))
const names = (page) => page.locator('#people [data-student] span').allInnerTexts()
const said = (page, words) => page.waitForFunction((w) => new RegExp(w).test(document.querySelector('#toast.show')?.textContent || ''), words)
const row = (page, name) => page.locator('#student-list li').filter({ has: page.locator(`input[value="${name}"]`) })
const restore = (page, path) => page.setInputFiles('[data-action="restore"]', path)
const sizes = async (t) => ({ students: (await t.db('students')).length, templates: (await t.db('templates')).length, sessions: (await t.db('sessions')).length })
// Pictures of the page at rest, not halfway through its fade.
const shot = async (t, name, options) => {
  await t.page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
  await t.shot(name, options)
}
const tinyText = (page) => page.locator('main :is(input, select, textarea)').evaluateAll((all) => all.filter((x) => x.offsetParent && parseFloat(getComputedStyle(x).fontSize) < 16).map((x) => x.outerHTML))
const SMALL = (page) => page.locator('main :is(button, .btn, a, select, input:not([hidden]))').evaluateAll((all) => all.filter((b) => b.offsetParent && (b.offsetWidth < 44 || b.offsetHeight < 44)).map((b) => b.outerHTML))

try {
  // ---------- first visit ----------
  for (const screen of Object.keys(SCREENS)) {
    await kit.device(screen, async (t) => {
      const { page, step } = t
      await step('first visit: one page, three ways in, nothing else', async () => {
        const text = await t.read()
        for (const words of [/场边训练记录/, /添加学生/, /给自己用/, /已有备份/]) assert.match(text, words)
        assert.doesNotMatch(text, /停用|导出|CSV|SETTINGS|TRACK LOG|自练|教案|计划库/i)
        assert.equal(await page.locator('main .btn.primary').count(), 1)
        await shot(t, '1-first')
        assert.deepEqual(await t.overflow(), [])
        assert.deepEqual(await SMALL(page), [])
        assert.deepEqual(await tinyText(page), [])
      })
      await step('one student added once, then straight to 今天', async () => {
        await page.fill('#new-student', ' 张三 ')
        await page.dblclick('[data-form="add-student"] button[type=submit]')
        await page.waitForSelector('main[data-view="record"]')
        await page.waitForFunction(() => !document.querySelector('#new-student'))
        await page.waitForTimeout(150)
        assert.deepEqual((await t.db('students')).map((s) => s.name), ['张三'])
        assert.deepEqual(await names(page), ['张三'])
      })
    }, { data: null })
  }

  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('an empty name is refused, 给自己用 needs no typing', async () => {
      await page.click('[data-form="add-student"] button[type=submit]')
      await said(page, '姓名')
      assert.equal((await t.db('students')).length, 0)
      await page.dblclick('[data-self]')
      await page.waitForFunction(() => !document.querySelector('#new-student'))
      await page.waitForTimeout(150)
      const all = await t.db('students')
      assert.deepEqual(all.map((s) => s.name), ['我'])
      await page.click('.topbar [data-view=settings]')
      assert.equal(await page.locator('[data-owner]').inputValue(), all[0].id)
      assert.match(await page.locator('#student-list li').innerText(), /我自己/)
      await page.selectOption('[data-owner]', '')
      assert.doesNotMatch(await page.locator('#student-list li').innerText(), /我自己/)
    })
  }, { data: null })

  // ---------- the usual page ----------
  for (const screen of Object.keys(SCREENS)) {
    await kit.device(screen, async (t) => {
      await t.step('three blocks: students, backup, about', async () => {
        assert.deepEqual(await t.page.locator('main h2').allInnerTexts(), ['学生', '备份', '关于'])
        const text = await t.read()
        for (const words of [/· v33/, /检查更新/, /30 秒/, /合并/, /不会/]) assert.match(text, words)
        assert.doesNotMatch(text, /SETTINGS|自练|教案|计划库|总览|空白开课/)
        assert.equal(await t.page.getAttribute('main a[href="start.html"]', 'href'), 'start.html')
        await shot(t, '2-settings', { fullPage: true })
        assert.deepEqual(await t.overflow(), [])
        assert.deepEqual(await SMALL(t.page), [])
        assert.deepEqual(await tinyText(t.page), [])
      })
    }, { hash: 'settings' })
  }

  // ---------- students ----------
  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('a new name shows at the top at once; an empty one is put back', async () => {
      await row(page, '张三').locator('input').fill('张三丰')
      await row(page, '张三').locator('input').blur()
      await page.waitForFunction(() => document.querySelector('#people')?.textContent.includes('张三丰'))
      assert.equal((await t.db('students')).find((s) => s.id === 'zhang').name, '张三丰')
      const li = page.locator('#student-list li[data-id=li]')
      await li.locator('input').fill('  ')
      await li.locator('input').blur()
      assert.equal(await li.locator('input').inputValue(), '李四')
      await li.locator('input').fill('王五')
      await li.locator('input').press('Enter')
      await page.waitForFunction(() => document.querySelector('#people')?.textContent.includes('王五'))
      assert.equal(await li.locator('i').innerText(), '王')
      assert.deepEqual(await page.locator('[data-owner] option').allInnerTexts(), ['不指定', '张三丰', '王五'])
    })
    await step('a name in use is not given twice', async () => {
      await page.fill('#new-student', '王五')
      await page.click('[data-form="add-student"] button[type=submit]')
      await said(page, '已经有')
      assert.equal((await t.db('students')).length, 2)
      assert.equal(await page.inputValue('#new-student'), '王五')
      const li = page.locator('#student-list li[data-id=li]')
      await li.locator('input').fill('张三丰')
      await li.locator('input').blur()
      await said(page, '已经有')
      assert.equal(await li.locator('input').inputValue(), '王五')
    })
    await step('renamed and put aside in one go: both count', async () => {
      const li = page.locator('#student-list li[data-id=li]')
      await li.locator('input').fill('李四')
      await li.locator('[data-action=archive]').click()
      await li.locator('[data-action=unarchive]').waitFor()
      const s = (await t.db('students')).find((x) => x.id === 'li')
      assert.deepEqual([s.name, s.archived], ['李四', true])
      assert.deepEqual(await names(page), ['张三丰'])
      await said(page, '记录都')
    })
    await step('the second tap of a double tap does not undo the first', async () => {
      const li = page.locator('#student-list li[data-id=zhang]')
      await li.locator('[data-action=archive]').click()
      await li.locator('[data-action=unarchive]').click()
      await page.waitForTimeout(700)
      assert.equal((await t.db('students')).find((x) => x.id === 'zhang').archived, true)
      await li.locator('[data-action=unarchive]').click()
      await li.locator('[data-action=archive]').waitFor()
      assert.deepEqual(await names(page), ['张三丰'])
      await shot(t, '3-archived')
    })
    await step('putting aside keeps every record, and the student comes back in the same colour', async () => {
      const colour = await page.locator('#student-list li[data-id=li]').getAttribute('style')
      assert.equal((await t.db('sessions')).filter((s) => s.studentId === 'li').length, 2)
      await page.locator('#student-list li[data-id=li] [data-action=unarchive]').click()
      await page.waitForFunction(() => document.querySelector('#people')?.textContent.includes('李四'))
      assert.equal(await page.locator('#people [data-student=li]').getAttribute('style'), colour)
    })
    await step('several students can be typed in a row, without touching the box again', async () => {
      await page.fill('#new-student', '')
      for (const name of ['赵六', '孙七']) {
        await page.keyboard.type(name)
        await page.keyboard.press('Enter')
        await page.waitForFunction((n) => document.querySelector('#people')?.textContent.includes(n), name)
        await page.waitForFunction(() => document.querySelector('#new-student').value === '')
      }
      assert.equal(await page.locator('#student-list li').count(), 4)
      assert.equal(await page.getAttribute('main', 'data-view'), 'settings')
      assert.equal((await t.db('students')).length, 4)
    })
    await step('a name half typed stays while something else changes', async () => {
      await page.keyboard.type('周')
      await row(page, '赵六').locator('[data-action=archive]').click()
      await row(page, '赵六').locator('[data-action=unarchive]').waitFor()
      assert.equal(await page.inputValue('#new-student'), '周')
    })
  }, { hash: 'settings' })

  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('a student in the middle of a lesson cannot be put aside by mistake', async () => {
      await page.locator('#student-list li[data-id=zhang] [data-action=archive]').click()
      await said(page, '正在上课')
      assert.equal((await t.db('students')).find((s) => s.id === 'zhang').archived, false)
    })
  }, { hash: 'settings', data: records({ active: lesson({ id: 'now', student: 'zhang', plan: 't400', daysAgo: 0, status: 'active', done: 2 }) }) })

  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('with everybody aside the page offers the way back, not the first page', async () => {
      assert.match(await t.read(), /学生都停用了/)
      assert.match(await t.read(), /备份全部记录/)
      await page.fill('#new-student', '李四')
      await page.click('[data-form="add-student"] button[type=submit]')
      await said(page, '恢复')
      assert.equal((await t.db('students')).length, 2)
      await page.locator('#student-list li[data-id=li] [data-action=unarchive]').click()
      await page.waitForFunction(() => document.querySelector('#people')?.textContent.includes('李四') && !document.querySelector('#new-student'))
      assert.equal(await page.getAttribute('main', 'data-view'), 'record')
    })
  }, { data: { ...records(), students: records().students.map((s) => ({ ...s, archived: true })) } })

  // ---------- backup ----------
  const file = join(folder, 'backup.json')
  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('a backup is a file with everything, and its time is shown', async () => {
      assert.match(await page.locator('.setup-backup').innerText(), /还没有备份过/)
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="backup-json"]')])
      assert.match(download.suggestedFilename(), /^coach-log-backup-\d{8}-\d{4}\.json$/)
      await download.saveAs(file)
      const body = JSON.parse(await readFile(file, 'utf8'))
      assert.deepEqual([body.app, body.students.length, body.templates.length, body.sessions.length], ['coach-log', 2, 4, 7])
      await page.waitForFunction(() => /今天 \d\d:\d\d/.test(document.querySelector('.setup-backup')?.textContent))
      assert.equal(await page.locator('[data-banner="backup"]').count(), 0)
    })
    await step('the table comes out as a file too', async () => {
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="backup-csv"]')])
      assert.match(download.suggestedFilename(), /\.csv$/)
      assert.match(await readFile(await download.path(), 'utf8'), /日期,学生,计划/)
    })
    await step('the same backup again adds nothing and removes nothing', async () => {
      await page.fill('#new-student', '只在这台')
      await page.click('[data-form="add-student"] button[type=submit]')
      await page.waitForFunction(() => document.querySelector('#people')?.textContent.includes('只在这台'))
      const before = await sizes(t)
      await restore(page, file)
      await page.waitForFunction(() => /都已经有了/.test(document.querySelector('.setup-backup')?.textContent))
      assert.deepEqual(await sizes(t), before)
      assert.deepEqual(before, { students: 3, templates: 4, sessions: 7 })
      await shot(t, '4-restored')
    })
    await step('a wrong file changes nothing, says so, and can be chosen again', async () => {
      const wrong = join(folder, 'notes.json')
      await writeFile(wrong, 'not a backup')
      for (let i = 0; i < 2; i++) {
        await restore(page, wrong)
        await page.waitForFunction(() => /没有恢复成功.*不是.*备份.*没有变/.test(document.querySelector('.setup-backup [role=status]')?.textContent))
        await page.evaluate(() => { document.querySelector('.setup-backup [role=status]').textContent = '' })
      }
      await writeFile(wrong, JSON.stringify({ app: 'coach-log', version: 99, students: [], templates: [], sessions: [] }))
      await restore(page, wrong)
      await page.waitForFunction(() => /更新/.test(document.querySelector('.setup-backup [role=status]')?.textContent))
      assert.equal((await t.db('sessions')).length, 7)
    })
  }, { hash: 'settings', data: { ...records(), settings: [{ id: 'settings', lastBackupAt: null }] } })

  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('of two versions of a record the later one stays, whichever side it is on', async () => {
      const other = records(), later = new Date(Date.now() + 60000).toISOString()
      other.students[0] = { ...other.students[0], name: '张三改', updatedAt: later }
      other.students[1] = { ...other.students[1], name: '旧名字', updatedAt: '2000-01-01T00:00:00.000Z' }
      const path = join(folder, 'other.json')
      await writeFile(path, JSON.stringify({ app: 'coach-log', version: 1, ...other, settings: { id: 'settings', lastBackupAt: new Date().toISOString() } }))
      await restore(page, path)
      await page.waitForFunction(() => /更新 1 条。原来的记录都在/.test(document.querySelector('.setup-backup [role=status]')?.textContent))
      assert.deepEqual(await names(page), ['张三改', '李四'])
      assert.deepEqual(await page.locator('#student-list input').evaluateAll((all) => all.map((x) => x.value)), ['张三改', '李四'])
      assert.match(await page.locator('.setup-last').innerText(), /今天/)
    })
  }, { hash: 'settings', data: { ...records(), settings: [{ id: 'settings', lastBackupAt: '2020-01-01T00:00:00.000Z' }] } })

  await kit.device('phone', async (t) => {
    const { page, step } = t
    await step('a file with nothing in it says so on the first page', async () => {
      const empty = join(folder, 'empty.json')
      await writeFile(empty, JSON.stringify({ app: 'coach-log', version: 1, students: [], templates: [], sessions: [] }))
      await restore(page, empty)
      await page.waitForFunction(() => /是空的/.test(document.querySelector('.setup-first [role=status]')?.textContent))
      assert.equal((await t.db('students')).length, 0)
    })
  }, { data: null })

  await kit.device('ipad', async (t) => {
    await t.step('a week without a backup is pointed out', async () => {
      assert.match(await t.page.locator('.setup-last').innerText(), /\d+月\d+日 \d\d:\d\d，该备份了/)
      assert.equal(await t.page.locator('[data-banner="backup"]').count(), 1)
      const [download] = await Promise.all([t.page.waitForEvent('download'), t.page.click('[data-banner="backup"] [data-action="backup-now"]')])
      assert.match(download.suggestedFilename(), /\.json$/)
      await t.page.waitForFunction(() => /今天 \d\d:\d\d$/.test(document.querySelector('.setup-last')?.textContent.trim()))
    })
  }, { hash: 'settings', data: { ...records(), settings: [{ id: 'settings', lastBackupAt: new Date(Date.now() - 8 * 86400000).toISOString() }] } })

  await kit.device('phone', async (t) => {
    const { page, step } = t
    await step('a new device takes the backup from the first page and goes to 今天', async () => {
      await restore(page, file)
      await page.waitForFunction(() => document.querySelector('#people')?.textContent.includes('李四'))
      await page.waitForFunction(() => !document.querySelector('#new-student'))
      assert.equal(await page.getAttribute('main', 'data-view'), 'record')
      await said(page, '7 节课')
      assert.deepEqual(await sizes(t), { students: 2, templates: 4, sessions: 7 })
    })
    await step('taking it twice does not double anything, and the answer is in sight', async () => {
      await page.click('.topbar [data-view=settings]')
      for (let i = 0; i < 6; i++) {
        await page.fill('#new-student', '新' + i)
        await page.press('#new-student', 'Enter')
        await page.waitForFunction((n) => document.querySelectorAll('#student-list li').length === n, 3 + i)
      }
      await page.locator('[data-action="backup-csv"]').scrollIntoViewIfNeeded()
      await restore(page, file)
      await page.waitForFunction(() => /都已经有了/.test(document.querySelector('.setup-backup')?.textContent))
      const box = await page.locator('.setup-backup [role=status]').boundingBox()
      assert.ok(box.y > 60 && box.y + box.height < 844 - 64, JSON.stringify(box))
      assert.deepEqual(await sizes(t), { students: 8, templates: 4, sessions: 7 })
      await shot(t, '6-phone-restored')
    })
  }, { data: null })

  await kit.device('ipad', async (t) => {
    const { page, step } = t
    await step('when the iPad refuses the share sheet, one more tap finishes the backup', async () => {
      await page.evaluate(() => {
        window.shared = 0
        Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
        Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { if (!window.shared++) throw Object.assign(new Error('refused'), { name: 'NotAllowedError' }) } })
      })
      const before = (await t.db('settings'))[0].lastBackupAt
      await page.dblclick('[data-action="backup-json"]')
      await page.waitForSelector('dialog.sheet[open] [data-share]')
      assert.equal(await page.evaluate(() => window.shared), 1, 'a double tap asks once')
      await shot(t, '5-share')
      assert.deepEqual(await t.overflow(), [])
      await page.click('[data-share]')
      await page.waitForSelector('dialog.sheet', { state: 'detached' })
      await said(page, '备份好了')
      assert.notEqual((await t.db('settings'))[0].lastBackupAt, before)
    })
  }, { hash: 'settings' })

  console.log('SETTINGS OK')
} finally { await kit.end(); await rm(folder, { recursive: true, force: true }) }
