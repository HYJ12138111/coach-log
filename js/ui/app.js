import { bindMovePreviews } from './move-preview.js'
import { openDB, requestPersist } from '../store/db.js'
import { localDate } from '../lib/time.js'
import { tone, colors } from '../lib/people.js'
import { recall, sweep } from '../lib/keep.js'
import { esc } from './dom.js'
import { icon } from './visual.js'
import * as record from './record.js'
import { leaveLive } from './live.js'
import * as library from './library.js'
import * as compare from './compare.js'
import * as overview from './overview.js'
import * as settings from './settings.js'

const VIEWS = { record, library, compare, overview, settings }
// 成绩 has two pages: 看进步 (compare) and 训练记录 (overview).
const TAB = { record: 'record', library: 'library', compare: 'compare', overview: 'compare' }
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

export function selfId() {
  try { return localStorage.getItem('coach-log:self') } catch { return null }
}
export function markSelf(id) {
  try { localStorage.setItem('coach-log:self', id) } catch { toast('本机无法保存自练偏好') }
}

// ---------- the row of students: who is on screen, who is training, who is resting ----------
const running = new Map() // student id → id of the lesson in progress
const resting = new Map() // student id → seconds left when last looked at
const mmss = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')

function restLeft(studentId) {
  const mark = running.has(studentId) && recall('rest', running.get(studentId))
  return mark?.endAt > Date.now() ? Math.ceil((mark.endAt - Date.now()) / 1000) : 0
}

function tick() {
  for (const b of document.querySelectorAll('#people [data-student]')) {
    const id = b.dataset.student, left = restLeft(id), was = resting.get(id) || 0
    const text = left ? mmss(left) : running.has(id) ? '上课中' : ''
    const box = b.querySelector('small')
    if (box.textContent !== text) box.textContent = text
    b.classList.toggle('resting', left > 0)
    resting.set(id, left)
    // The lesson on screen announces its own rest.
    if (was && !left && running.has(id) && !(state.view === 'record' && id === state.currentStudentId)) {
      toast(b.querySelector('span').textContent + ' 休息结束')
      if (navigator.vibrate) navigator.vibrate(200)
    }
  }
}

// Call after a lesson starts or ends.
export async function pulse() {
  if (!state.db) return
  const list = (await state.db.getAll('sessions')).filter((s) => s.status === 'active')
  running.clear()
  for (const s of list.sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))) running.set(s.studentId, s.id)
  tick()
  return list
}

// With many students the row scrolls: keep the current one in sight and fade the side that goes on.
function edges() {
  const row = $('#people'), rest = row.scrollWidth - row.clientWidth - row.scrollLeft
  row.classList.toggle('more-left', row.scrollLeft > 4)
  row.classList.toggle('more-right', rest > 4)
}
function showCurrent() {
  const row = $('#people'), b = row.querySelector('[aria-pressed=true]')
  if (b) row.scrollLeft += b.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - b.offsetWidth) / 2
  edges()
}

function renderTopbar() {
  const focused = document.activeElement?.closest?.('#people [data-student]')
  const list = activeStudents()
  $('#people').innerHTML = list.map((s) => {
    const c = colors[tone(s.id, state.students)]
    return `<button type="button" data-student="${esc(s.id)}" aria-pressed="${s.id === state.currentStudentId}" style="--me:${c.main};--me-soft:${c.soft}">
      <i aria-hidden="true">${esc(Array.from(s.name)[0])}</i><span>${esc(s.name)}</span><small></small></button>`
  }).join('') || `<button type="button" class="btn small" id="add-athlete">${icon('plus')} 添加学生</button>`
  const mine = colors[tone(state.currentStudentId, state.students)]
  document.documentElement.style.setProperty('--who', mine.main)
  document.documentElement.style.setProperty('--who-soft', mine.soft)
  tick()
  showCurrent()
  if (focused) $('#people [aria-pressed=true]')?.focus({ preventScroll: true })
  for (const b of document.querySelectorAll('.topbar [data-view]')) {
    const active = b.dataset.view === (TAB[state.view] || state.view)
    b.classList.toggle('on', active)
    if (active) b.setAttribute('aria-current', 'page')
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
  if (sessions.some(s=>s.status!=='deleted')) {
    const last = state.settings.lastBackupAt
    const days = last ? Math.floor((Date.now() - Date.parse(last)) / 86400000) : null
    if (days === null || days >= BACKUP_WARN_DAYS) {
      parts.push(`<div class="banner" data-banner="backup">${days === null ? '还没有备份过数据' : `已 ${days} 天未备份`}。<button type="button" class="btn small" data-action="backup-now">立即备份</button></div>`)
    }
  }
  box.innerHTML = parts.join('')
  for(const banner of box.children){
    try { banner.hidden = sessionStorage.getItem('coach-log:hide:'+banner.dataset.banner)==='1' } catch {}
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
  // Leaving a field saves it before the page goes.
  if (document.activeElement?.closest?.('main')) document.activeElement.blur()
  document.querySelector('.move-preview[open]')?.close()
  const needsStudent = name === 'record' && !currentStudent()
  const libraryPage = params.designer ? 'design' : params.strength ? 'strength' : params.pace ? 'pace' : params.guide || 'library'
  const hash = name === 'record' ? '' : '#' + (name === 'library' ? libraryPage : name)
  if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash)
  state.view = name
  state.params = params
  renderTopbar()
  // fresh element per view so listeners never pile up
  const old = $('#view')
  const container = document.createElement('main')
  container.id = 'view'
  old.querySelector('dialog[open]')?.close()
  old.replaceWith(container)
  leaveLive()
  if (name !== old.dataset.view || name === 'library' || needsStudent) window.scrollTo(0,0)
  container.dataset.view = name
  if(state.unavailable && !(name==='library' && (params.strength || params.guide))){
    const label={record:'今天',library:'计划',compare:'成绩',overview:'训练记录',settings:'设置'}[name]
    container.innerHTML=`<section class="card"><h1>${label}</h1><p>当前浏览器无法打开本地训练数据库。请检查网站存储权限后重试。仍可浏览以下训练内容。</p><div class="row wrap"><a class="btn" href="#courses">中长跑课程</a><a class="btn" href="#strength">力量训练库</a><a class="btn" href="#technique">技术纠正</a></div> <button class="btn">重试</button></section>`
    container.querySelector('button').onclick=()=>location.reload()
    return
  }
  try {
    if (needsStudent) await settings.render(container, state, {needStudent:true})
    else await VIEWS[name].render(container, state, params)
  } catch (err) {
    console.error('Cannot show ' + name, err)
    if (!container.isConnected) return
    container.innerHTML = '<section class="card"><h1>这一页没有打开</h1><p>记录都还在。请重试；如果一直这样，先到设置里备份，再检查更新。</p><button type="button" class="btn primary">重试</button></section>'
    container.querySelector('button').onclick = () => showView(name, params)
    return
  }
  pulse().catch(() => {})
  for(const table of container.querySelectorAll('table.data')){
    const labels=Array.from(table.querySelectorAll('thead th'),th=>th.textContent)
    for(const row of table.tBodies[0].rows){
      for(const cell of row.cells) cell.dataset.label=labels[cell.cellIndex]
    }
  }
}

export async function setStudent(id) {
  const typed = $('#ask')?.value
  state.currentStudentId = id
  try { localStorage.setItem(STUDENT_KEY, id) } catch {}
  renderTopbar()
  await showView(state.view === 'settings' ? 'record' : state.view, state.view === 'library' ? {...state.params,pace:location.hash==='#pace'} : {})
  // A workout half written is for whoever is on screen next.
  const ask = $('#ask')
  if (typed && ask && !ask.value) { ask.value = typed; ask.dispatchEvent(new Event('input')) }
}

async function boot() {
  bindMovePreviews()
  for (const b of document.querySelectorAll('.topbar [data-view]')) b.insertAdjacentHTML('afterbegin',icon(b.dataset.view))
  try { state.currentStudentId = localStorage.getItem(STUDENT_KEY) } catch {}
  try {
    state.db = await openDB()
    requestPersist()
    await refresh()
    sweep((await pulse()).map((s) => s.id))
  } catch (err) {
    state.unavailable = true
    console.error('Cannot open local records',err)
  }
  setInterval(tick, 500)
  $('#people').addEventListener('scroll', edges, { passive: true })
  window.addEventListener('resize', showCurrent)
  $('.brand').onclick = () => state.view === 'record' ? window.scrollTo(0,0) : showView('record')
  $('#people').addEventListener('click', async (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.student) {
      if (b.dataset.student === state.currentStudentId && state.view !== 'settings') return
      // Leaving a field saves it before the page changes hands.
      document.activeElement?.blur?.()
      return setStudent(b.dataset.student)
    }
    if (!$('#new-student')) await showView('settings')
    $('#new-student')?.focus()
    $('#new-student')?.scrollIntoView({ block: 'center' })
  })
  for (const b of document.querySelectorAll('.topbar [data-view]')) b.addEventListener('click', () => showView(b.dataset.view))
  $('#banners').addEventListener('click', async (e) => {
    if(e.target.closest('[data-action="hide-banner"]')){
      const banner=e.target.closest('[data-banner]')
      banner.hidden=true
      try { sessionStorage.setItem('coach-log:hide:'+banner.dataset.banner,'1') } catch {}
    }
    if (e.target.closest('[data-action="backup-now"]')) await settings.backupNow(state, 'json')
  })
  // iPad auto-lock / app switch: blur the field being typed so its change handler saves it
  const flush = () => { const a = document.activeElement; if (a && a !== document.body && typeof a.blur === 'function') a.blur() }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if(document.visibilityState==='hidden')return flush()
    // The page was left open overnight: show the new day, unless something is being written.
    const page=$('[data-today]')
    if(page&&page.dataset.today!==localDate(new Date())&&!$('dialog[open]')&&!$('#ask')?.value)showView('record')
  })
  const route = () => {
    const page=location.hash.slice(1)
    if(page==='design')return showView('library',{designer:true})
    if(page==='pace')return showView('library',{guide:'courses',pace:true})
    if(page==='courses' || page==='technique')return showView('library',{guide:page})
    if(page==='strength')return showView('library',{strength:true})
    return showView(Object.keys(VIEWS).includes(page)?page:'record')
  }
  window.addEventListener('hashchange', route)
  await route()
}

if (typeof window !== 'undefined' && !window.__COACH_LOG_NO_BOOT__) {
  boot().catch((err) => {
    document.querySelector('#view').innerHTML = `<section class="card"><p>启动失败。${esc(err.message)}</p><a href="start.html">检查更新</a></section>`
  })
}
