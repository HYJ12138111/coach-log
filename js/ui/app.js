import { bindMovePreviews } from './move-preview.js'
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

export function selfId(){
  try{return localStorage.getItem('coach-log:self')}catch{return null}
}
export function markSelf(id){
  try{ localStorage.setItem('coach-log:self',id) }catch{toast('本机无法保存自练偏好')}
  renderTopbar()
}

let lastPupil
function renderTopbar() {
  const list = activeStudents()
  const sel = $('#student')
  const id=selfId()
  const self=list.find(x=>x.id===id)
  const mine=self?.id===state.currentStudentId
  const toggle=$('#field-switch')
  if(!mine)lastPupil=state.currentStudentId
  toggle.hidden=!self||list.length<2
  toggle.textContent=mine?'带课':'自练'
  toggle.onclick=()=>{
    const pupil=list.find(x=>x.id===lastPupil&&x.id!==id)||list.find(x=>x.id!==id)
    if(self&&pupil)setStudent(mine?pupil.id:id)
  }
  sel.innerHTML = list.length
    ? list.map((s) => `<option value="${esc(s.id)}"${s.id === state.currentStudentId ? ' selected' : ''}>${esc(s.name)}</option>`).join('')
    : '<option value="">未添加学生</option>'
  sel.disabled = !list.length
  sel.closest('label').hidden = !list.length
  $('#add-athlete').hidden = !!list.length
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
  if (name !== old.dataset.view || name === 'library' || needsStudent) window.scrollTo(0,0)
  container.dataset.view = name
  if(state.unavailable && !(name==='library' && (params.strength || params.guide))){
    const label={record:'训练记录',library:'跑步计划',compare:'训练对比',overview:'训练总览',settings:'训练设置'}[name]
    container.innerHTML=`<section class="card"><h1>${label}</h1><p>当前浏览器无法打开本地训练数据库。请检查网站存储权限后重试。仍可浏览以下训练内容。</p><div class="row wrap"><a class="btn" href="#courses">中长跑课程</a><a class="btn" href="#strength">力量训练库</a><a class="btn" href="#technique">技术纠正</a></div> <button class="btn">重试</button></section>`
    container.querySelector('button').onclick=()=>location.reload()
    return
  }
  if (needsStudent) await settings.render(container, state, {needStudent:true})
  else await VIEWS[name].render(container, state, params)
  for(const table of container.querySelectorAll('table.data')){
    const labels=Array.from(table.querySelectorAll('thead th'),th=>th.textContent)
    for(const row of table.tBodies[0].rows){
      for(const cell of row.cells) cell.dataset.label=labels[cell.cellIndex]
    }
  }
}

export async function setStudent(id) {
  state.currentStudentId = id
  try { localStorage.setItem(STUDENT_KEY, id) } catch {}
  renderTopbar()
  await showView(state.view === 'settings' ? 'record' : state.view, state.view === 'library' ? {...state.params,pace:location.hash==='#pace'} : {})
}

async function boot() {
  bindMovePreviews()
  for (const b of document.querySelectorAll('.nav button')) b.insertAdjacentHTML('afterbegin',icon(b.dataset.view))
  try { state.currentStudentId = localStorage.getItem(STUDENT_KEY) } catch {}
  try {
    state.db = await openDB()
    requestPersist()
    await refresh()
  } catch (err) {
    state.unavailable = true
    console.error('Cannot open local records',err)
  }
  $('.brand').onclick = () => state.view === 'record' ? window.scrollTo(0,0) : showView('record')
  $('#add-athlete').onclick=async()=>{
    if(!$('#new-student')) await showView('settings')
    $('#new-student')?.focus()
    $('#new-student')?.scrollIntoView({block:'center'})
  }
  $('#student').addEventListener('change', (e) => setStudent(e.target.value))
  for (const b of document.querySelectorAll('.nav button')) b.addEventListener('click', () => showView(b.dataset.view))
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
    const card=$('.lesson-card')
    if(card&&card.dataset.today!==localDate(new Date())&&!$('dialog[open],.dialog')&&!$('#quick-text')?.value){
      showView('record')
    }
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
  matchMedia('(max-width:700px)').addEventListener?.('change',()=>{
    if(document.querySelector('.correction[open]'))return
    if(state.view==='overview'||state.view==='compare')showView(state.view,state.params)
  })
  await route()
}

if (typeof window !== 'undefined' && !window.__COACH_LOG_NO_BOOT__) {
  boot().catch((err) => {
    document.querySelector('#view').innerHTML = `<section class="card"><p>启动失败。${esc(err.message)}</p><a href="start.html">检查更新</a></section>`
  })
}
