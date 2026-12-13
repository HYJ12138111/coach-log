import { openDB, requestPersist } from '../store/db.js'
import { localDate } from '../lib/time.js'
import { esc, WEEKDAYS } from './dom.js'
import { icon } from './visual.js'
import * as record from './record.js'
import * as library from './library.js'
import * as compare from './compare.js'
import * as overview from './overview.js'
import * as settings from './settings.js'

const VIEWS = { record, library, compare, overview, settings }
const STUDENT_KEY = 'coach-log:student'
const BACKUP_WARN_DAYS = 7

export const state = { db: null, settings: null, students: [], currentStudentId: null, view: null, params: {} }

const $ = (sel) => document.querySelector(sel)

export const activeStudents = () => state.students.filter((s) => !s.archived)
export const currentStudent = () => state.students.find((s) => s.id === state.currentStudentId) || null

export function toast(msg) {
  const t = $('#toast')
  t.textContent = msg
  t.classList.add('show')
  clearTimeout(toast.timer)
  toast.timer = setTimeout(() => t.classList.remove('show'), 2600)
}

function isStandalone() {
  return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches)
}

function renderTopbar() {
  const list = activeStudents()
  const sel = $('#student')
  sel.innerHTML = list.length
    ? list.map((s) => `<option value="${esc(s.id)}"${s.id === state.currentStudentId ? ' selected' : ''}>${esc(s.name)}</option>`).join('')
    : '<option value="">未添加学生</option>'
  sel.disabled = !list.length
  const d = new Date()
  $('#today').textContent = `${localDate(d).slice(5).replace('-', '/')} 周${WEEKDAYS[d.getDay()]}`
  for (const b of document.querySelectorAll('.nav button')) {
    const active=b.dataset.view === state.view
    b.classList.toggle('on',active)
    if(active)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  }
}

async function renderBanners() {
  const box = $('#banners')
  const parts = []
  if (!isStandalone() && (/iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) {
    parts.push('<div class="banner warn" data-banner="install"><span>Safari 分享 → 添加到主屏幕。请固定从同一入口使用并定期备份。</span></div>')
  }
  const sessions = await state.db.getAll('sessions')
  if (sessions.length) {
    const last = state.settings.lastBackupAt
    const days = last ? Math.floor((Date.now() - Date.parse(last)) / 86400000) : null
    if (days === null || days >= BACKUP_WARN_DAYS) {
      parts.push(`<div class="banner" data-banner="backup">${days === null ? '还没有备份过数据' : `已 ${days} 天未备份`}。<button type="button" class="btn small" data-action="backup-now">立即备份</button></div>`)
    }
  }
  box.innerHTML = parts.join('')
  for(const banner of box.children){
    banner.hidden = sessionStorage.getItem('coach-log:hide:'+banner.dataset.banner)==='1'
    banner.insertAdjacentHTML('beforeend',`<button aria-label="本次关闭提示" data-action="hide-banner">${icon('close')}</button>`)
  }
}

export async function refresh() {
  state.settings = await state.db.getSettings()
  state.students = (await state.db.getAll('students')).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
  const active = activeStudents()
  if (!active.some((s) => s.id === state.currentStudentId)) state.currentStudentId = active[0]?.id || null
  renderTopbar()
  await renderBanners()
}

export async function showView(name, params = {}) {
  if (!activeStudents().length && name !== 'settings' && name !== 'library') {
    name = 'settings'
    params = { needStudent: true }
  }
  if (name === 'library' && !activeStudents().length) params = { strength: true }
  const hash = name === 'library' && params.strength ? '#strength' : ''
  if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash)
  state.view = name
  state.params = params
  renderTopbar()
  // fresh element per view so listeners never pile up
  const old = $('#view')
  const container = document.createElement('main')
  container.id = 'view'
  old.replaceWith(container)
  if (name !== old.dataset.view || name === 'library') window.scrollTo(0,0)
  container.dataset.view = name
  await VIEWS[name].render(container, state, params)
  for(const table of container.querySelectorAll('table.data')){
    const labels=Array.from(table.querySelectorAll('thead th'),th=>th.textContent)
    for(const row of table.tBodies[0].rows){
      for(const cell of row.cells) cell.dataset.label=labels[cell.cellIndex]
    }
  }
}

export async function setStudent(id) {
  state.currentStudentId = id
  localStorage.setItem(STUDENT_KEY, id)
  renderTopbar()
  await showView(state.view === 'settings' ? 'record' : state.view, state.params.strength ? { strength: true } : {})
}

async function boot() {
  for (const b of document.querySelectorAll('.nav button')) b.insertAdjacentHTML('afterbegin',icon(b.dataset.view))
  state.db = await openDB()
  requestPersist()
  state.currentStudentId = localStorage.getItem(STUDENT_KEY)
  await refresh()
  $('#student').addEventListener('change', (e) => setStudent(e.target.value))
  for (const b of document.querySelectorAll('.nav button')) b.addEventListener('click', () => showView(b.dataset.view))
  $('#banners').addEventListener('click', async (e) => {
    if(e.target.closest('[data-action="hide-banner"]')){
      const banner=e.target.closest('[data-banner]')
      banner.hidden=true
      sessionStorage.setItem('coach-log:hide:'+banner.dataset.banner,'1')
    }
    if (e.target.closest('[data-action="backup-now"]')) await settings.backupNow(state, 'json')
  })
  // iPad auto-lock / app switch: blur the field being typed so its change handler saves it
  const flush = () => { const a = document.activeElement; if (a && a !== document.body && typeof a.blur === 'function') a.blur() }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
  const route = () => location.hash === '#strength' ? showView('library', { strength: true }) : showView('record')
  window.addEventListener('hashchange', route)
  matchMedia('(max-width:700px)').addEventListener('change',()=>{
    if(state.view==='overview'||state.view==='compare')showView(state.view,state.params)
  })
  await route()
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
}

if (typeof window !== 'undefined' && !window.__COACH_LOG_NO_BOOT__) {
  boot().catch((err) => {
    document.querySelector('#view').innerHTML = `<section class="card"><p>启动失败：${esc(err.message)}</p></section>`
  })
}
