import { createStudent } from '../lib/model.js'
import { buildBackup, validateBackup, mergeBackup, sessionsToCSV, backupFileName } from '../lib/backup.js'
import { deliverFile } from '../lib/share.js'
import { localTime } from '../lib/time.js'
import { colors, tone } from '../lib/people.js'
import { esc, el } from './dom.js'
import { icon } from './visual.js'
import { activeStudents, currentStudent, selfId, markSelf, refresh, showView, toast, setStudent } from './app.js'

const DAY = 86400000, REMIND_DAYS = 7

// ---------- hand a file to the coach ----------
function download(file) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 4000)
}

// iPad Safari may refuse share() when the tap was too long ago (we awaited the export first).
// Then ask for one more tap, which carries a fresh user activation.
function askAgain(file) {
  return new Promise((resolve) => {
    const d = el(`<dialog class="sheet" aria-label="文件准备好了">
      <header><h2>文件准备好了</h2><button type="button" data-close aria-label="取消">${icon('close')}</button></header>
      <div class="sheet-body"><p>再点一下，选择发到哪里或存到「文件」。</p></div>
      <footer><button type="button" class="btn primary big grow" data-share>${icon('upload')} 保存文件</button></footer>
    </dialog>`)
    let result = 'cancelled', busy = false
    d.addEventListener('click', async (e) => {
      if (busy) return
      if (e.target === d || e.target.closest('[data-close]')) return d.close()
      if (!e.target.closest('[data-share]')) return
      busy = true
      result = await deliverFile(file, navigator, download)
      d.close()
    })
    d.addEventListener('close', () => { d.remove(); resolve(result) })
    document.body.append(d)
    d.showModal()
  })
}

async function deliver(text, name, type) {
  const file = new File([text], name, { type })
  let result = await deliverFile(file, navigator, download)
  if (result === 'blocked') result = await askAgain(file)
  return result === 'shared' || result === 'downloaded'
}

// A second tap must not start a second file. The guard runs out by itself, in case a share sheet never answers.
let since = 0
export async function backupNow(state, kind = 'json') {
  if (Date.now() - since < 5000) return false
  since = Date.now()
  const table = kind === 'csv', now = new Date()
  let ok = false
  try {
    const data = await state.db.exportAll()
    ok = table ? await deliver(sessionsToCSV(data.sessions, data.students, data.templates), backupFileName(now, 'csv'), 'text/csv')
      : await deliver(JSON.stringify(buildBackup(data, now)), backupFileName(now), 'application/json')
    if (ok && !table) {
      await state.db.put('settings', { ...(await state.db.getSettings()), lastBackupAt: now.toISOString() })
      await refresh()
      drawLast(state)
    }
    toast(ok ? table ? '表格导出好了' : '备份好了' : table ? '没有导出表格' : '没有完成备份')
  } catch (err) { toast((table ? '没有导出表格：' : '没有完成备份：') + err.message) } finally { since = 0 }
  return ok
}

function lastBackup(iso) {
  const at = new Date(iso || NaN), now = new Date(), midnight = (d) => new Date(d).setHours(0, 0, 0, 0)
  if (Number.isNaN(at.getTime())) return '<p class="setup-last late">上次备份 <b>还没有备份过</b></p>'
  const days = Math.round((midnight(now) - midnight(at)) / DAY), late = now - at >= REMIND_DAYS * DAY
  const year = at.getFullYear() === now.getFullYear() ? '' : at.getFullYear() + '年'
  const date = days === 0 ? '今天' : days === 1 ? '昨天' : `${year}${at.getMonth() + 1}月${at.getDate()}日`
  return `<p class="setup-last${late ? ' late' : ''}">上次备份 <b>${date} ${localTime(at)}${late ? '，该备份了' : ''}</b></p>`
}

const drawLast = (state) => document.querySelector('.setup-last')?.replaceWith(el(lastBackup(state.settings.lastBackupAt)))

// A merge: the file adds what is missing and what is newer, and nothing here is ever removed. Returns what to tell the coach.
async function restore(state, file) {
  try {
    const backup = JSON.parse(await file.text())
    validateBackup(backup)
    const local = await state.db.exportAll(), { merged, updated } = mergeBackup(local, backup)
    await state.db.importAll(merged)
    const added = [['students', '位学生'], ['templates', '份计划'], ['sessions', '节课']]
      .map(([key, unit]) => [merged[key].length - local[key].length, unit]).filter(([n]) => n).map(([n, unit]) => `${n} ${unit}`)
    const news = [added.length ? '新增 ' + added.join('、') : '', updated ? `更新 ${updated} 条` : ''].filter(Boolean).join('，')
    if (!local.students.length) return news ? `恢复好了：${news}。` : '这份备份是空的，没有可以恢复的内容。'
    return news ? `恢复好了：${news}。原来的记录都在。` : '这份备份里的内容，这里都已经有了。'
  } catch (err) {
    const why = err instanceof SyntaxError ? '这不是备份文件，请选 coach-log-backup 开头的 .json 文件' : err.message
    return `没有恢复成功：${why}。原来的记录没有变。`
  }
}

// ---------- the page ----------
const restoreButton = (text, look) => `<label class="btn ${look}">${icon('upload')} ${text}<input type="file" accept=".json,application/json" data-action="restore" hidden></label>`
const nameField = '<input id="new-student" name="name" placeholder="学生姓名" aria-label="学生姓名" autocomplete="off" enterkeyhint="done" maxlength="20">'

const FIRST_PAGE = `<section class="setup-first">
  <img src="icons/lanes.svg" alt="" width="76" height="76">
  <h1>场边训练记录</h1>
  <p>记下每一组的用时和心率，练完就知道比上次快了多少。</p>
  <form class="card" data-form="add-student">${nameField}
    <button class="btn primary big" type="submit">添加学生</button>
    <button class="btn big" type="button" data-self>给自己用</button></form>
  ${restoreButton('已有备份？恢复', 'ghost')}
  <p role="status"></p>
  <small>记录只存在这台设备上，不用联网，也不用账号。</small>
</section>`

const usualPage = (state) => `<div class="page-head"><h1>设置</h1></div>
  <div class="setup">
    <section class="card setup-people"><h2>学生</h2>
      <p class="setup-none">学生都停用了。恢复一位，或者添加新学生。</p>
      <ul id="student-list"></ul>
      <form data-form="add-student">${nameField}<button class="btn" type="submit">${icon('plus')} 添加学生</button></form>
      <label class="setup-me">我自己是<select data-owner></select></label>
      <p class="muted small">点名字就能改。停用后不再出现在顶部，记录都保留，随时可以恢复。</p>
    </section>
    <section class="card setup-backup"><h2>备份</h2>
      ${lastBackup(state.settings.lastBackupAt)}
      <div class="setup-do"><button class="btn primary big" type="button" data-action="backup-json">${icon('download')} 备份全部记录</button>
        ${restoreButton('恢复备份', '')}<button class="btn" type="button" data-action="backup-csv">导出表格</button></div>
      <p role="status"></p>
      <p class="muted small">记录只存在这台设备上，建议每周备份一次，发到微信或存到「文件」。</p>
      <p class="muted small">恢复是合并：备份里多出来的会加进来，两边都有的留较新的，这里的记录不会被清掉。同一份备份恢复几次，也不会变成两份。</p>
    </section>
    <section class="card setup-about"><h2>关于</h2>
      <h3>30 秒上手</h3>
      <ol><li>点顶部的名字，选现在给谁记。</li>
        <li>在「今天」点计划上的「开始」，或者直接写 400×8 休90。</li>
        <li>上课只打数字，1182 就是 1:18.2。点「记下」，休息自动倒计时。</li>
        <li>点「下课」，选强度和状态，保存。快了多少，在「成绩」里看。</li></ol>
      <p class="muted">场边训练记录 · v33 <a href="start.html">检查更新</a></p>
    </section>
  </div>`

function studentRow(s, students) {
  const c = colors[tone(s.id, students)], tag = s.archived ? '已停用' : s.id === selfId() ? '我自己' : ''
  return `<li data-id="${esc(s.id)}"${s.archived ? ' class="setup-away"' : ''} style="--me:${c.main};--me-soft:${c.soft}">
    <i aria-hidden="true">${esc(Array.from(s.name)[0])}</i>
    <input value="${esc(s.name)}" aria-label="姓名" autocomplete="off" enterkeyhint="done" maxlength="20">
    ${tag && `<small>${tag}</small>`}
    <button class="btn small" type="button" data-action="${s.archived ? 'unarchive' : 'archive'}">${s.archived ? '恢复' : '停用'}</button></li>`
}

export async function render(container, state) {
  const first = !state.students.length
  container.innerHTML = first ? FIRST_PAGE : usualPage(state)
  const $ = (q) => container.querySelector(q)
  const box = $('#new-student')

  // Only the list changes, so a name half typed below it and the place on the page stay.
  function drawPeople() {
    const { students } = state, active = activeStudents()
    $('#student-list').innerHTML = students.map((s) => studentRow(s, students)).join('')
    $('.setup-none').hidden = active.length > 0
    $('.setup-me').hidden = !active.length
    $('[data-owner]').innerHTML = '<option value="">不指定</option>' + active.map((s) =>
      `<option value="${esc(s.id)}"${s.id === selfId() ? ' selected' : ''}>${esc(s.name)}</option>`).join('')
  }
  function taken(name, id) {
    const twin = state.students.find((s) => s.name === name && s.id !== id)
    if (twin) toast(twin.archived ? `已经有「${name}」，停用了，点「恢复」就回来` : `已经有「${name}」了，换个写法好分清`)
    return !!twin
  }

  let adding = false
  async function add(name, self) {
    if (adding) return
    if (!name) { box.focus(); return toast('先写上学生姓名') }
    if (taken(name)) return
    adding = true
    try {
      const s = createStudent(name, new Date()), alone = !activeStudents().length
      await state.db.put('students', s)
      if (self) markSelf(s.id)
      await refresh()
      if (alone) await setStudent(s.id)
      else {
        drawPeople()
        if (box.value.trim() === name) box.value = ''
      }
      toast(`已添加 ${s.name}`)
    } catch (err) { toast(err.message) } finally { adding = false }
  }
  $('[data-form="add-student"]').addEventListener('submit', (e) => { e.preventDefault(); add(box.value.trim()) })
  $('[data-action="restore"]').addEventListener('change', async ({ target }) => {
    const [file] = target.files
    if (!file) return
    const text = await restore(state, file)
    target.value = '' // so the same file can be chosen again
    await refresh()
    if (first && state.students.length) {
      await (currentStudent() ? setStudent(currentStudent().id) : showView('settings'))
      return toast(text)
    }
    if (!first) {
      drawPeople()
      drawLast(state)
    }
    $('[role=status]').textContent = text
  })
  if (first) return $('[data-self]').addEventListener('click', () => add(box.value.trim() || '我', true))
  drawPeople()

  // One after the other, each on the record as it is by then: leaving a name and tapping the button beside it are two changes.
  let work = Promise.resolve()
  const change = (id, patch) => (work = work.then(async () => {
    const s = state.students.find((x) => x.id === id)
    await state.db.revise('students', s, { ...s, ...patch, updatedAt: new Date().toISOString() })
    await refresh()
    return true
  }).catch(async (err) => {
    toast(err.message)
    await refresh()
    drawPeople()
  }))

  $('[data-owner]').addEventListener('change', (e) => { markSelf(e.target.value); drawPeople() })
  $('#student-list').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) e.target.blur() })
  $('#student-list').addEventListener('change', ({ target }) => {
    const li = target.closest('li'), { id } = li.dataset, name = target.value.trim(), was = state.students.find((s) => s.id === id).name
    const ok = name && name !== was && !taken(name, id)
    target.value = ok ? name : was
    if (!ok) return
    // Not redrawn: the finger may already be on the button beside it.
    li.querySelector('i').textContent = Array.from(name)[0]
    ;[...$('[data-owner]').options].find((o) => o.value === id)?.replaceChildren(name)
    change(id, { name })
  })
  let last = {}
  container.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-action]'), action = b?.dataset.action
    if (action === 'backup-json') return backupNow(state)
    if (action === 'backup-csv') return backupNow(state, 'csv')
    if (action !== 'archive' && action !== 'unarchive') return
    const { id } = b.closest('li').dataset, away = action === 'archive'
    // 停用 turns into 恢复 on the spot: the second tap of a double tap would undo the first.
    if (last.id === id && e.timeStamp - last.at < 600) return
    last = { id, at: e.timeStamp }
    // An unfinished lesson would be out of reach until the student comes back.
    if (away && await state.db.activeSession(id)) return toast('这位学生正在上课，下课后再停用')
    if (!await change(id, { archived: away })) return
    // Without students this page stands in for 今天: go there as soon as somebody is back.
    if (state.view === 'settings') drawPeople()
    else await showView(state.view)
    toast(state.students.find((s) => s.id === id).name + (away ? ' 已停用，记录都在，点「恢复」就回来' : ' 回来了'))
  })
}
