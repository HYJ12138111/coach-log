import { createStudent } from '../lib/model.js'
import { buildBackup, validateBackup, mergeBackup, sessionsToCSV, backupFileName } from '../lib/backup.js'
import { esc, el } from './dom.js'
import { refresh, showView, toast, setStudent, state as appState } from './app.js'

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
    ${params.needStudent ? '<div class="banner">添加学生后即可记录跑课。<a class="btn small" href="#strength">直接打开力量训练库</a></div>' : ''}
    <section class="card">
      <h2>学生</h2>
      <form class="row" data-form="add-student">
        <input id="new-student" name="name" placeholder="学生姓名" autocomplete="off" maxlength="20">
        <button class="btn primary" type="submit">添加学生</button>
      </form>
      <ul class="list" id="student-list">
        ${students.map((s) => `
          <li class="row${s.archived ? ' archived' : ''}" data-id="${esc(s.id)}">
            <input class="grow" value="${esc(s.name)}" data-field="name" aria-label="姓名" maxlength="20">
            <span class="muted">${s.archived ? '已停用' : ''}</span>
            <button class="btn" type="button" data-action="${s.archived ? 'unarchive' : 'archive'}">${s.archived ? '恢复' : '停用'}</button>
          </li>`).join('') || '<li class="muted">还没有学生</li>'}
      </ul>
      <p class="muted">停用的学生不出现在顶部列表，历史记录保留。</p>
    </section>
    <section class="card">
      <h2>备份与恢复</h2>
      <p>数据只保存在当前设备和浏览器。手机和 iPad 之间可用 JSON 备份合并记录。<br>上次备份 <b id="last-backup">${fmtTime(state.settings.lastBackupAt)}</b></p>
      <div class="row wrap">
        <button class="btn primary" type="button" data-action="backup-json">备份全部数据</button>
        <button class="btn" type="button" data-action="backup-csv">导出表格（CSV）</button>
        <label class="btn">恢复备份<input type="file" accept=".json,application/json" data-action="restore" hidden></label>
      </div>
      <p class="muted">备份会打开系统分享，可发到微信“文件传输助手”或存到“文件”App。恢复时按记录合并，不会重复。</p>
    </section>`

  container.querySelector('[data-form="add-student"]').addEventListener('submit', async (e) => {
    e.preventDefault()
    const input = container.querySelector('#new-student')
    let s
    try { s = createStudent(input.value, new Date()) } catch { toast('请输入姓名'); return }
    await state.db.put('students', s)
    const first = !state.students.some((x) => !x.archived)
    await refresh()
    if (first) await setStudent(s.id)
    toast(`已添加 ${s.name}`)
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
