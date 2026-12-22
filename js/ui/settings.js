import { createStudent } from '../lib/model.js'
import { icon, title } from './visual.js'
import { buildBackup, validateBackup, mergeBackup, sessionsToCSV, backupFileName } from '../lib/backup.js'
import { esc, el } from './dom.js'
import { selfId, markSelf, refresh, showView, toast, setStudent, state as appState } from './app.js'

import { deliverFile } from '../lib/share.js'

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
    const d = el(`<div class="dialog"><div class="card">
      <h2>备份文件已准备好</h2>
      <p>请再点一次下面的按钮，打开分享菜单保存备份。</p>
      <div class="row"><button class="btn primary" type="button" data-action="share-again">分享备份文件</button>
      <span class="grow"></span><button class="btn ghost" type="button" data-action="cancel">取消</button></div>
    </div></div>`)
    d.addEventListener('click', async (e) => {
      const a = e.target.closest('[data-action]')?.dataset.action
      if (a === 'cancel') { d.remove(); resolve('cancelled') }
      if (a === 'share-again') { const r = await deliverFile(file, navigator, download); d.remove(); resolve(r) }
    })
    document.body.appendChild(d)
  })
}

async function deliver(text, name, type) {
  const file = new File([text], name, { type })
  let result = await deliverFile(file, navigator, download)
  if (result === 'blocked') result = await askAgain(file)
  return result === 'shared' || result === 'downloaded'
}

export async function backupNow(state, kind = 'json') {
  const data = await state.db.exportAll()
  const now = new Date()
  let ok
  if (kind === 'csv') {
    ok = await deliver(sessionsToCSV(data.sessions, data.students, data.templates), backupFileName(now, 'csv'), 'text/csv')
  } else {
    ok = await deliver(JSON.stringify(buildBackup(data, now)), backupFileName(now), 'application/json')
    if (ok) {
      await state.db.put('settings', { ...(await state.db.getSettings()), lastBackupAt: now.toISOString() })
      await refresh()
    }
  }
  if (ok) toast(kind === 'csv' ? '表格已导出' : '备份已导出')
  else toast('没有完成备份')
  if (ok && state.view === 'settings') await showView('settings')
  return ok
}

async function restore(state, file) {
  let obj
  try {
    obj = JSON.parse(await file.text())
    validateBackup(obj)
  } catch (err) {
    toast(err instanceof SyntaxError ? '文件不是有效的备份' : err.message)
    return
  }
  const local = await state.db.exportAll()
  const { merged, added, updated } = mergeBackup(local, obj)
  await state.db.importAll(merged)
  await refresh()
  toast(`恢复完成：新增 ${added} 条，更新 ${updated} 条`)
  await showView('settings')
}

function fmtTime(iso) {
  if (!iso) return '从未'
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export async function render(container, state, params = {}) {
  const students = state.students
  container.innerHTML = `
    ${!students.some(s=>!s.archived)?`<section class="field-intro">
      <div class="field-sky">
        <div class="field-date">TRACK LOG　 /　场边训练记录</div>
        <h1>开始第一堂训练</h1>
        <p>跑步计时 · 体能跟练 · 逐趟对比</p>
      </div>
      <div class="row">
        <button class="btn primary grow" data-self>${icon('person')} 自己训练</button>
        <a href="#strength" class="btn grow">${icon('play')} 力量训练库</a>
      </div>
    </section>`:title('SETTINGS','训练设置')}
    <div class="settings-grid">
    <section class="card students">
      <h2>${icon('person')} 学生管理</h2>
      <form class="row" data-form="add-student">
        <input id="new-student" class="grow" name="name" placeholder="输入学生姓名" aria-label="学生姓名" autocomplete="off" maxlength="20">
        <button class="btn primary" type="submit">${icon('plus')}添加学生</button>
      </form>
      ${students.some(s=>!s.archived)?`<label class="row field-owner">我的自练档案<select class="grow" data-owner>
        <option value="">选择本人</option>${students.filter(s=>!s.archived).map(s=>`<option value="${esc(s.id)}" ${selfId()===s.id?'selected':''}>${esc(s.name)}</option>`).join('')}
      </select></label>`:''}
      <ul class="list" id="student-list">
        ${students.map((s) => `
          <li class="row${s.archived ? ' archived' : ''}" data-id="${esc(s.id)}">
            <span class="avatar">${esc(Array.from(s.name)[0])}</span>
            <input class="grow" value="${esc(s.name)}" data-field="name" aria-label="姓名" maxlength="20">
            ${s.archived?'<span class="muted small">已停用</span>':''}
            <button class="btn small" type="button" data-action="${s.archived ? 'unarchive' : 'archive'}">${s.archived ? '恢复' : '停用'}</button>
          </li>`).join('')}
      </ul>
      <p class="muted small">${students.length?'点击姓名可以修改。停用学生后，历史记录仍会保留。':'添加后可在页面顶部切换学生，分别记录训练。'}</p>
    </section>
    <section class="card backups">
      <h2>${icon('shield')} 数据与备份</h2>
      <div class="backup-date">最近备份 <b id="last-backup">${fmtTime(state.settings.lastBackupAt)}</b></div>
      <p class="muted small">记录保存在当前设备和浏览器。换设备时，用 JSON 备份文件恢复并合并记录。</p>
      <div class="row wrap">
        <button class="btn" type="button" data-action="backup-json">${icon('download')}备份全部数据</button>
        <label class="btn">${icon('upload')}恢复备份<input type="file" accept=".json,application/json" data-action="restore" hidden></label>
        <button class="btn ghost" type="button" data-action="backup-csv">导出 CSV 表格</button>
      </div>
    </section></div>
    <div class="release-note">场边训练记录 · v26 <a href="start.html">检查更新</a></div>`

  container.querySelector('[data-owner]')?.addEventListener('change',e=>markSelf(e.target.value))
  container.querySelector('[data-self]')?.addEventListener('click',e=>{
    e.currentTarget.disabled=true
    const name=container.querySelector('#new-student')
    name.value=name.value.trim()||'我'
    name.form.requestSubmit()
  })
  container.querySelector('[data-form="add-student"]').addEventListener('submit', async (e) => {
    e.preventDefault()
    const input = container.querySelector('#new-student')
    let s
    try { s = createStudent(input.value, new Date()) } catch { toast('请输入姓名'); return }
    await state.db.put('students', s)
    if(container.querySelector('[data-self]')?.disabled)markSelf(s.id)
    const first = !state.students.some((x) => !x.archived)
    await refresh()
    toast(`已添加 ${s.name}`)
    if (first) return setStudent(s.id)
    await showView('settings')
  })

  container.querySelector('#student-list').addEventListener('change', async (e) => {
    const li = e.target.closest('li[data-id]')
    if (!li || e.target.dataset.field !== 'name') return
    const s = state.students.find((x) => x.id === li.dataset.id)
    const name = e.target.value.trim()
    if (!name) { e.target.value = s.name; return }
    await state.db.put('students', { ...s, name, updatedAt: new Date().toISOString() })
    await refresh()
  })

  container.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]')
    if (!btn) return
    const action = btn.dataset.action
    if (action === 'archive' || action === 'unarchive') {
      const s = state.students.find((x) => x.id === btn.closest('li').dataset.id)
      await state.db.put('students', { ...s, archived: action === 'archive', updatedAt: new Date().toISOString() })
      await refresh()
      await showView('settings')
    } else if (action === 'backup-json') await backupNow(state, 'json')
    else if (action === 'backup-csv') await backupNow(state, 'csv')
  })

  container.querySelector('[data-action="restore"]').addEventListener('change', async (e) => {
    const file = e.target.files[0]
    if (file) await restore(appState, file)
  })
}
