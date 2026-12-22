import { demoLink } from './move-preview.js'
import { lapFields, lapResult } from './laps.js'
import { openAdjust } from './adjust.js'
import { assignedSession, outline, withTargets } from './lesson.js'
import { dashboard } from './dashboard.js'
import { createWatch } from './stopwatch.js'
import {physicalButtons,openPhysical} from './physical.js'
import {bindDrag} from './drag.js'
import {mountBlank,clearDraft} from './blank.js'
import { restLabel, setHeading } from './sets.js'
import { bigRest } from '../lib/sets.js'
import { openNarrative } from './narrative.js'
import {
  createTemplate, updateRepResult, editRep, addRep, removeRep, restoreRep,
  listChanges, finishSession, saveAsNewTemplate, sessionsFor, sessionNumber, cleanRep
} from '../lib/model.js'
import { parseDuration, formatDuration, readable, localTime, optionalTime } from '../lib/time.js'
import { parseQuickPlan, summarizeReps } from '../lib/quickgen.js'
import { followPlans } from '../lib/follow.js'
import { esc, el } from './dom.js'
import { icon } from './visual.js'
import { showView, toast, currentStudent } from './app.js'

const DEFAULT_REP = { label: '400m', distanceM: 400, restSec: 90, kind: 'timed' }

let ctx = null // { container, state, session, template, history, timer }

const now = () => new Date()

async function save(session) {
  ctx.session = session
  await ctx.state.db.put('sessions', session)
}

function parseHr(v) {
  const t = String(v ?? '').trim()
  if (!t) return { ok: true, value: null }
  if (!/^\d{2,3}$/.test(t)) return { ok: false }
  const n = Number(t)
  return n >= 30 && n <= 240 ? { ok: true, value: n } : { ok: false }
}

// ---------- reference values (上次 / 最好) ----------
function refsFor(origin) {
  if (origin == null || !ctx.history.length) return ''
  const vals = ctx.history.map((s) => s.reps.find((r) => r.origin === origin && r.change === null && r.kind === 'timed')?.timeSec).filter((v) => v != null)
  const last = [...ctx.history].reverse().map((s) => s.reps.find((r) => r.origin === origin && r.change === null)?.timeSec).find((v) => v != null)
  if (!vals.length) return ''
  return `上次 ${formatDuration(last)} · 最好 ${formatDuration(Math.min(...vals))}`
}

// ---------- rest timer ----------
const timerKey = (id) => 'coach-log:rest:' + id
function stopTimer(keep = false) {
  if (!keep && ctx?.session) {
    try { sessionStorage.removeItem(timerKey(ctx.session.id)) } catch {}
  }
  if (ctx?.timer) clearInterval(ctx.timer.id)
  if (ctx) ctx.timer = null
}

function startTimer(index, endAt = null) {
  stopTimer()
  const rep = ctx.session.reps[index]
  const next = () => ctx.session.reps.findIndex((r,j) => j > index && !r.done && r.change !== 'removed')
  if (!rep?.done || rep.change === 'removed' || !rep.restSec || next() < 0) return
  endAt = endAt ?? Date.now() + rep.restSec * 1000
  try { sessionStorage.setItem(timerKey(ctx.session.id), JSON.stringify({index, endAt})) } catch {}
  const pause = bigRest(ctx.session.reps,index)?'大组间歇':rep.setNo?'组内间歇':`第${index + 1}组后休息`
  const tick = () => {
    const box = ctx?.container.querySelector('.timer')
    if (!box || !box.isConnected) return stopTimer(true)
    const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000))
    box.classList.remove('idle')
    box.textContent = `${pause} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
    box.classList.toggle('zero', left === 0)
    if (left === 0) {
      stopTimer()
      box.textContent = next() < 0 ? '本课各组已完成' : `休息结束，开始第${next() + 1}${rep.setNo?'趟':'组'}`
      if (navigator.vibrate) navigator.vibrate(200)
    }
  }
  ctx.timer = { id: setInterval(tick, 250), index, endAt }
  tick()
}

// ---------- start panel ----------
async function renderStart(container, state, student) {
  const all = await state.db.getAll('templates')
  const templates = all.filter((t) => !t.archived)
  student = followPlans(student, all)
  const mine = (await state.db.sessionsByStudent(student.id)).filter((s) => s.status === 'done')
  const lastUse = (id) => mine.filter((s) => s.templateId === id).map((s) => s.date).sort().pop() || ''
  templates.sort((a, b) => (lastUse(b.id) || b.createdAt).localeCompare(lastUse(a.id) || a.createdAt))
  const board = dashboard(state,student,mine,templates,all)
  container.innerHTML = `
    ${board.html}
    <div class="home-grid">
      ${board.recent}
      <section class="card quick">
        <h2>${icon('timer')} 快捷开课</h2>
        <label for="quick-text">输入距离、组数和间歇</label>
        <input id="quick-text" placeholder="400m×8 休90s + 200m×4 休60s" autocomplete="off">
        <div class="examples">${['400m×6 休90s','200m×8 休60s','1km×4 休2分'].map(v=>`<button data-example="${v}">${v}</button>`).join('')}</div>
        <p class="muted small" id="quick-preview" aria-live="polite">点选示例后可修改，再开始记录。</p>
        <button class="btn primary" type="button" data-action="quick-start">开始记录 ${icon('arrow')}</button>
      </section>
    </div>`

  board.mount(container)
  const input = container.querySelector('#quick-text')
  input.addEventListener('input', () => {
    const out = container.querySelector('#quick-preview')
    if (!input.value.trim()) { out.textContent = '输入后预览组数'; return }
    try { const reps = parseQuickPlan(input.value); out.textContent = `共 ${reps.length} ${reps.some(r=>r.setNo)?'趟':'组'}：${summarizeReps(reps)}` } catch (e) { out.textContent = e.message }
  })
  let starting = false
  const begin = async (template, extraReps = [], course=null) => {
    if (starting) return
    starting = true
    let s = assignedSession(student,template,now())
    extraReps.forEach((r, i) => { s = addRep(s, r, i, now()) })
    if(course)s={...s,blankTitle:course.title,blankNotes:[course.description]}
    try{await state.db.put('sessions', s);await showView('record')}finally{starting=false}
  }
  container.addEventListener('click', async (e) => {
    if(e.target.closest('dialog'))return
    const physical=e.target.closest('[data-physical]')
    if(physical)return openPhysical(physical.dataset.physical,'开始记录',course=>begin(null,course.reps,course))
    const t = e.target.closest('[data-start-template]')
    const example=e.target.closest('[data-example]')
    if(example){input.value=example.dataset.example;input.dispatchEvent(new Event('input'));input.focus();return}
    if (t) return begin(templates.find((x) => x.id === t.dataset.startTemplate))
    const a = e.target.closest('[data-action]')?.dataset.action
    if (a === 'strength') return showView('library', {strength:true})
    if (a === 'narrative') return openNarrative({state,student,templates})
    if (a === 'history') return showView('overview',{history:true})
    if (a === 'plans') return showView('library')
    if (a === 'blank-start') return begin(null)
    if (a === 'quick-start') {
      let reps
      try { reps = parseQuickPlan(input.value) } catch (err) { toast(err.message); return }
      return begin(null, reps)
    }
  })
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') container.querySelector('[data-action="quick-start"]').click() })
}

// ---------- live session ----------
function rateButtons(name, max, value) {
  return Array.from({ length: max }, (_, i) => i + 1)
    .map((v) => `<button type="button" data-${name}="${v}" class="${value === v ? 'on' : ''}">${name === 'stars' ? '★'.repeat(v) : v}</button>`).join('')
}

function repRow(r, i, currentIndex) {
  const cls = ['rep', r.change === 'removed' ? 'removed' : '', i === currentIndex ? 'current' : ''].join(' ')
  const changed = r.change && ctx.session.templateId ? `<span class="chg">${{ modified: '改动', removed: '删除', added: '新增' }[r.change]}</span>` : ''
  const result = r.change === 'removed'
    ? '<td colspan="3" class="muted">本课未跑</td>'
    : r.kind === 'check'
      ? `<td colspan="3"><label class="row"><input type="checkbox" class="done" ${r.done ? 'checked' : ''} style="min-height:auto;width:28px;height:28px"> 完成</label></td>`
      : `<td><input class="time num" inputmode="decimal" enterkeyhint="next" autocomplete="off" value="${esc(formatDuration(r.timeSec))}" aria-label="第${i + 1}组用时" placeholder="用时"></td>
         <td><input class="hr hr-end num" inputmode="numeric" enterkeyhint="next" autocomplete="off" value="${esc(r.hrEnd)}" aria-label="第${i + 1}组即刻心率" placeholder="即刻"></td>
         <td><input class="hr hr-rec num" inputmode="numeric" enterkeyhint="next" autocomplete="off" value="${esc(r.hrRecover)}" aria-label="第${i + 1}组休息末心率" placeholder="休息末"></td>`
  const heading=r.exerciseType&&r.exerciseType!==ctx.session.reps[i-1]?.exerciseType?
    '<div class="set-heading phys-heading">'+esc(r.exerciseType)+'</div>':setHeading(ctx.session.reps,i)
  return `${heading?'<tr class="set-divider"><td colspan="7">'+heading+'</td></tr>':''}<tr class="${cls}${r.setNo?' set-rep':''}" data-index="${i}">
    <td class="idx">${!ctx.session.templateId?`<button type="button" class="rep-grip" aria-label="拖动第${i+1}行排序" title="拖动排序，也可以用上下方向键">⠿</button>`:''}<span>${i + 1}</span></td>
    <td><button type="button" class="rep-label">${esc(readable(r.label))}</button> ${demoLink(r)} <span class="muted small${bigRest(ctx.session.reps,i)?' set-hint':''}">${esc(restLabel(ctx.session.reps,i))}</span> ${changed}</td>
    ${result}
    <td class="ref">${esc(refsFor(r.origin))}</td>
    <td>${r.change === 'removed' ? '' : `<input class="note" value="${esc(r.note)}" placeholder="备注" aria-label="第${i + 1}组备注" maxlength="60">`}</td>
  </tr>`
}

const FIELD_KEYS = ['time', 'hr-end', 'hr-rec', 'note']
const fieldKey = (input) => {
  const tr = input.closest && input.closest('tr.rep')
  if (tr) {
    const k = FIELD_KEYS.find((c) => input.classList.contains(c))
    return k ? `tr.rep[data-index="${tr.dataset.index}"] input.${k}` : null
  }
  return input.id ? `#${input.id}` : null
}

// Keep what the coach is typing (not yet committed) and where the cursor is across a redraw.
function captureInputs(container) {
  const dirty = []
  for (const input of container.querySelectorAll('input:not([type=checkbox]), textarea')) {
    if (input.value !== input.defaultValue) {
      const key = fieldKey(input)
      if (key) dirty.push([key, input.value, input.classList.contains('invalid')])
    }
  }
  const a = document.activeElement
  const focus = a && container.contains(a) ? fieldKey(a) : null
  return { dirty, focus }
}

// Replacing the page removes the focused field, and the browser reports that as leaving it. It is not.
let drawing = false

function restoreInputs(container, { dirty, focus }) {
  for (const [key, value, invalid] of dirty) {
    const input = container.querySelector(key)
    if (!input) continue
    input.value = value
    input.classList.toggle('invalid', invalid)
    // A value put back by a redraw fires no change event of its own, so save it when the coach leaves the field.
    if (!invalid) input.addEventListener('blur', () => {
      if (!drawing && input.isConnected && input.value !== input.defaultValue && !input.classList.contains('invalid')) input.dispatchEvent(new Event('change', { bubbles: true }))
    }, { once: true })
  }
  if (focus) container.querySelector(focus)?.focus()
}

function renderSession(kept = captureInputs(ctx.container)) {
  const { container, session: s, template, number } = ctx
  const student = currentStudent()
  const currentIndex = s.reps.findIndex((r) => r.change !== 'removed' && !r.done)
  const changes = s.templateId ? listChanges(s) : []
  const active = s.reps.filter(r => r.change !== 'removed')
  ctx.guidance=withTargets(s.reps,template)
  const complete = active.filter(r => r.done).length
  if (ctx.timer && !s.reps.some((r,i) => i > ctx.timer.index && r.change !== 'removed' && !r.done)) stopTimer()
  const html = `
    <section class="card live">
      <div class="session-head">
        <div class="session-name"><h2 class="plan-name">${esc(template ? template.name : s.blankTitle||'新训练课')}</h2>
        <small>${esc(student.name)} · ${esc(localTime(new Date(s.startedAt)))} 开始 ${template ? ` · 第 ${number} 次` : ' · 练完后命名'}</small></div>
        <b class="num">${complete} / ${active.length} ${active.some(r=>r.setNo)?'趟':'组'}</b>
        <span class="timer num${ctx.timer ? '' : ' idle'}" aria-live="polite">${ctx.timer ? '' : active.length && complete === active.length ? '本课各组已完成' : '完成本组后自动倒计休息'}</span>
      </div>
      <div class="progress"><i style="width:${active.length?complete/active.length*100:0}%"></i></div>
      <div class="field-watch" hidden></div>
      ${active.length&&complete===active.length?`<button class="btn primary field-finish" data-finish-now>核对成绩并完成 ${icon('arrow')}</button>`:''}
      <div class="row wrap live-entry"><button type="button" class="btn small grow adjust-trigger" data-action="adjust">${icon('settings')} 调整本课</button><button class="btn small" type="button" data-action="narrative">${icon('note')} 文字录入</button></div>
      ${changes.length ? `<details class="changes"><summary>查看与原计划的 ${changes.length} 处差异</summary><p>${changes.map((c) => `<span class="chg">${esc(readable(c))}</span>`).join(' ')}</p></details>` : ''}
      ${active.length?`<details class="ds-reference live-outline" ${ctx.outlineOpen?'open':''}>
        <summary>整堂教案 · ${active.length} 项${template?.design?' · '+esc(template.design.plan)+' 第 '+esc(template.design.week)+' 周':''}</summary>
        ${s.cue?'<p>'+esc(s.cue)+'</p>':''}
        ${outline(ctx.guidance)}
        ${template?.design?.description?'<p>'+esc(template.design.description)+'</p>':''}
        ${template?.courseSet?'<p>原计划 · '+esc(template.courseSet)+'</p>':''}</details>`:''}
      ${!s.templateId?`<div class="blank-mount"></div>
        ${s.blankNotes?.length?`<details class="ds-reference"><summary>编排时的训练要求</summary><p>${s.blankNotes.map(esc).join('<br>')}</p></details>`:''}
        ${s.reps.length?'<div class="drag-help">按住 ⠿ 拖动记录行排序</div>':''}`:''}
      ${s.templateId?physicalButtons('追加 '):''}
      <table class="reps${!s.templateId?' movable':''}">
        <thead><tr><th>#</th><th>内容（点按修改）</th><th>用时</th><th>即刻心率</th><th>休息末</th><th>参考</th><th>备注</th></tr></thead>
        <tbody>${s.reps.map((r, i) => repRow(r, i, currentIndex)).join('')}</tbody>
      </table>
      ${!s.templateId&&s.reps.length?physicalButtons('追加 '):''}
      <div class="row wrap" style="margin-top:12px">
        <button class="btn" type="button" data-action="add-rep">+ 加一组</button>
        <input id="append-text" placeholder="追加，如 200m×2 休60s" autocomplete="off">
        <button class="btn" type="button" data-action="append">追加</button>
      </div>
    </section>
    <section class="card rating">
      <h2>练后评价</h2>
      <div class="row wrap"><span style="width:96px">RPE</span><div class="rate">${rateButtons('rpe', 10, s.rpe)}</div></div>
      <div class="row wrap" style="margin-top:10px"><span style="width:96px">状态</span><div class="rate">${rateButtons('stars', 5, s.stars)}</div></div>
      <textarea id="session-note" style="margin-top:10px" placeholder="总评备注" maxlength="500">${esc(s.note)}</textarea>
      <div class="row" style="margin-top:12px">
        <button class="btn primary" type="button" data-action="finish">完成本课</button>
        <span class="grow"></span>
        <button class="btn ghost" type="button" data-action="discard">放弃本课</button>
      </div>
    </section>`
  drawing = true
  try { container.innerHTML = html } finally { drawing = false }
  if(!s.templateId){
    mountBlank(container.querySelector('.blank-mount'),s,async (rows,description)=>{
      const owner=ctx
      let next=owner.session
      const base=next.reps.reduce((n,r)=>Math.max(n,r.setNo||0),0)
      for(const r of rows){
        if(r.setNo)r.setNo+=base
        next=addRep(next,r,next.reps.length,now())
      }
      await save({...next,blankNotes:[...(next.blankNotes||[]),description]})
      clearDraft(s.id)
      if(ctx===owner&&container.isConnected){
        renderSession()
        container.querySelector('tr.rep[data-index="'+(next.reps.length-rows.length)+'"]')?.scrollIntoView({block:'center'})
      }
    })
  }
  if (ctx.timer) startTimer(ctx.timer.index, ctx.timer.endAt)
  restoreInputs(container, kept)
  const detail=container.querySelector('.live-outline')
  if(detail)detail.ontoggle=()=>{if(detail.isConnected)ctx.outlineOpen=detail.open}
  ctx.watch.mount()
}

function focusInRow(index, selector) {
  const input = ctx.container.querySelector(`tr.rep[data-index="${index}"] ${selector}`)
  if (input) { input.focus(); input.select?.() }
}

const ORDER = ['input.time', 'input.hr-end', 'input.hr-rec']

async function onFieldChange(e) {
  if (drawing) return
  const owner = ctx
  const input = e.target
  const tr = input.closest('tr.rep')
  if (tr) {
    const i = Number(tr.dataset.index)
    if (input.classList.contains('time')) {
      const v = input.value.trim() === '' ? null : parseDuration(input.value)
      if (input.value.trim() !== '' && v == null) { input.classList.add('invalid'); toast('用时格式如 78.2 或 1:18.2'); return }
      input.defaultValue = input.value
      const had = ctx.session.reps[i].timeSec
      await save(updateRepResult(ctx.session, i, { timeSec: v, done: v != null }, now()))
      if (ctx !== owner) return
      if (v == null && ctx.timer?.index === i) stopTimer()
      if (v != null && had == null) startTimer(i)
      if (!ctx.container.isConnected) return
      const free = !ctx.container.contains(document.activeElement) || document.activeElement === document.body
      renderSession()
      if (v != null && free) focusInRow(i, 'input.hr-end')
      return
    }
    if (input.classList.contains('hr')) {
      const { ok, value } = parseHr(input.value)
      if (!ok) { input.classList.add('invalid'); toast('心率填 30–240 的整数'); return }
      input.classList.remove('invalid')
      input.defaultValue = input.value
      await save(updateRepResult(ctx.session, i, { [input.classList.contains('hr-end') ? 'hrEnd' : 'hrRecover']: value }, now()))
      return
    }
    if (input.classList.contains('note')) input.defaultValue = input.value
    if (input.classList.contains('note')) return save(updateRepResult(ctx.session, i, { note: input.value.trim() }, now()))
    if (input.classList.contains('done')) {
      await save(updateRepResult(ctx.session, i, { done: input.checked }, now()))
      if (ctx !== owner) return
      if (!input.checked && ctx.timer?.index === i) stopTimer()
      if (input.checked) startTimer(i)
      return renderSession()
    }
  }
  if (input.id === 'session-note') input.defaultValue = input.value
  if (input.id === 'session-note') return save({ ...ctx.session, note: input.value, updatedAt: now().toISOString() })
}

function onKeydown(e) {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return
  const tr = e.target.closest('tr.rep')
  if(e.target.closest('.blank-mount'))return
  if (!tr) { if (e.target.id === 'append-text') ctx.container.querySelector('[data-action="append"]').click(); return }
  e.preventDefault()
  const i = Number(tr.dataset.index)
  const k = ORDER.findIndex((sel) => e.target.matches(sel))
  e.target.blur()
  // after blur's change handler re-renders, move to the next field
  setTimeout(() => {
    if (e.target.classList.contains('invalid')) return
    const at = document.activeElement
    if (at && at !== document.body) return // already moved on by the coach
    if (k >= 0 && k < ORDER.length - 1) focusInRow(i, ORDER[k + 1])
    else if (k === ORDER.length - 1) focusInRow(i + 1, 'input.time')
  }, 30)
}

function adjustLive(){
  const owner=ctx,{session,container,state}=owner
  const invalid=container.querySelector('input.invalid')
  if(invalid){invalid.focus();toast('请先修正标红的输入');return}
  openAdjust({session,rows:owner.guidance,running:owner.watch.running(),accept:async({next,indexOf})=>{
    if(ctx!==owner||!container.isConnected||session!==owner.session)throw Error('本课已变化，请重新打开调整')
    const kept=captureInputs(container)
    await state.db.revise('sessions',session,next)
    if(ctx!==owner||!container.isConnected)return
    owner.watch.rebase(next,indexOf)
    if(owner.timer)owner.timer.index=indexOf(owner.timer.index)
    owner.session=next
    renderSession(kept)
    toast('已调整本课，原计划保留')
  }})
}

function editDialog(index) {
  const r = ctx.session.reps[index]
  const d = el(`<div class="dialog"><form class="card">
    <h2>第${index + 1}组</h2>
    ${r.original && r.change === 'modified' ? `<p class="muted">计划原为：${esc(readable(r.original.label))} 休${esc(r.original.restSec)}s</p>` : ''}
    <label class="row">内容 <input id="edit-label" class="grow" value="${esc(r.label)}" maxlength="60"></label>
    <label class="row">距离(米) <input id="edit-dist" class="grow" inputmode="numeric" value="${esc(r.distanceM)}" placeholder="可不填"></label>
    <label class="row">组后休息(秒) <input id="edit-rest" class="grow" inputmode="numeric" value="${esc(r.restSec)}"></label>
    <label class="row">记录方式 <select id="edit-kind" class="grow"><option value="timed"${r.kind === 'timed' ? ' selected' : ''}>计时</option><option value="check"${r.kind === 'check' ? ' selected' : ''}>只记完成</option></select></label>
    <div class="row">
      <button class="btn primary" type="submit" data-action="save-edit">保存</button>
      ${r.change === 'removed'
        ? '<button class="btn" type="button" data-action="restore-rep">恢复这一组</button>'
        : '<button class="btn" type="button" data-action="remove-rep">本课不跑这一组</button>'}
      <span class="grow"></span>
      <button class="btn ghost" type="button" data-action="cancel">取消</button>
    </div>
  </form></div>`)
  const close = () => d.remove()
  d.querySelector('#edit-label').addEventListener('input', (e) => {
    const m = e.target.value.trim().match(/^(\d+(?:\.\d+)?)\s*(m|米|km|公里)$/i)
    if (m) d.querySelector('#edit-dist').value = Math.round(Number(m[1]) * (/k|公/i.test(m[2]) ? 1000 : 1))
  })
  d.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const label = d.querySelector('#edit-label').value.trim()
    if (!label) { toast('内容不能为空'); return }
    const distRaw = d.querySelector('#edit-dist').value.trim()
    const rest = Number(d.querySelector('#edit-rest').value)
    if (distRaw && !(Number(distRaw) > 0)) { toast('距离要填正数'); return }
    if (!(rest >= 0)) { toast('休息秒数要填数字'); return }
    await save(editRep(ctx.session, index, { label, distanceM: distRaw ? Number(distRaw) : null, restSec: Math.round(rest), kind: d.querySelector('#edit-kind').value }, now()))
    close()
    renderSession()
  })
  d.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-action]')?.dataset.action
    if (a === 'cancel' || e.target === d) close()
    if (a === 'remove-rep') {
      const cur = ctx.session.reps[index]
      const hasResult = cur.timeSec != null || cur.hrEnd != null || cur.hrRecover != null || cur.done || cur.note
      const lost = cur.origin === null ? '这一组是本课新加的，成绩会一起删除。' : '已填的成绩会保留，但不计入本课。'
      if (hasResult && !confirm(`第${index + 1}组已经有记录。${lost}确定本课不跑这一组？`)) return
      await save(removeRep(ctx.session, index, now()))
      close()
      renderSession()
    }
    if (a === 'restore-rep') { await save(restoreRep(ctx.session, index, now())); close(); renderSession() }
  })
  document.body.appendChild(d)
  d.querySelector('#edit-label').focus()
}

function finishResults(s) {
  const active=s.reps.filter(r=>r.change!=='removed')
  const last=active.at(-1)
  return `<section class="finish-times">
    <h3>实际用时与间歇</h3>
    <p class="small muted">填秒数或分:秒。间歇指本组结束到下组开始，连续跑填 0，未记录可留空。</p>
    <div class="finish-grid"><small>组次</small><small>实际用时</small><small>组后实际间歇</small></div>
    ${s.reps.map((r,i)=>r.change==='removed'?'':`${setHeading(active,active.indexOf(r))}<div class="finish-grid" data-result-index="${i}">
      <span>${i+1} · ${esc(readable(r.label))}${r.exerciseType&&r.kind==='check'?'<small class="set-hint">'+(r.done?'已完成':'未勾选')+'</small>':''}${bigRest(active,active.indexOf(r))?'<small class="set-hint">大组间歇</small>':''}</span>
      <input aria-label="第${i+1}组实际用时" class="finish-time" placeholder="分:秒或秒" maxlength="14" value="${esc(formatDuration(r.timeSec))}">
      ${r===last?'<small>末组无间歇</small>':`<input aria-label="第${i+1}组实际间歇" class="finish-rest" placeholder="计划 ${esc(r.restSec)} 秒" maxlength="14" value="${esc(formatDuration(r.actualRestSec))}">`}
      ${lapFields(r)}
    </div>`).join('')}
    <label>整课用时（含间歇，可选）<input id="finish-total" placeholder="留空时按完整分组和间歇合计" maxlength="14" value="${esc(formatDuration(s.elapsedSec))}"></label>
  </section>`
}

function readFinishResults(d,s,now) {
  const read=(field,label,zero=false)=>{
    if(!field)return null
    try{return optionalTime(field.value,label,zero)}
    catch(err){field.classList.add('invalid');field.focus();throw err}
  }
  d.querySelectorAll('.invalid').forEach(x=>x.classList.remove('invalid'))
  const reps=s.reps.slice()
  for(const row of d.querySelectorAll('[data-result-index]')){
    const i=Number(row.dataset.resultIndex)
    const timeSec=read(row.querySelector('.finish-time'),'第'+(i+1)+'组用时')
    const actualRestSec=read(row.querySelector('.finish-rest'),'第'+(i+1)+'组间歇',true)
    const result=lapResult(row,reps[i],timeSec)
    reps[i]={...reps[i],...result,actualRestSec,done:result.timeSec!==null||(reps[i].kind==='check'&&reps[i].done)}
  }
  return {...s,reps,elapsedSec:read(d.querySelector('#finish-total'),'整课用时'),updatedAt:now.toISOString()}
}

async function finishDialog() {
  const invalid=ctx.container.querySelector('input.invalid')
  if(invalid){invalid.focus();toast('请先修正标红的输入');return}
  const s = ctx.session
  const isNew = !s.templateId
  const changes = isNew ? [] : listChanges(s)
  if (!s.reps.some((r) => r.change !== 'removed')) { toast('还没有任何一组'); return }
  if(ctx.finishing)return
  const owner=ctx
  owner.finishing=true
  const shape=reps=>JSON.stringify(reps.map(cleanRep))
  let matching=[]
  try {
    if(isNew)matching=(await owner.state.db.getAll('templates')).filter(t=>!t.archived&&shape(t.reps)===shape(s.reps))
  } catch(err){owner.finishing=false;toast(err.message);return}
  if(owner!==ctx||!owner.container.isConnected)return
  const d = el(`<div class="dialog finish-dialog"><form class="card">
    <div class="row"><h2 class="grow">完成本课</h2><button type="button" class="btn ghost small" data-action="close-finish">取消</button></div>
    ${matching.length?`<label>相同内容的计划<select id="finish-existing">${matching.map(t=>`<option value="${esc(t.id)}">计入「${esc(t.name)}」的对比</option>`).join('')}<option value="">另建计划</option></select></label>`:''}
    ${isNew ? `<div id="finish-new"><label class="row">计划名称 <input id="plan-name" class="grow" value="${esc(s.blankTitle||summarizeReps(s.reps))}" maxlength="80"></label>
      <p class="muted">这节课的内容会存进计划库，下次可直接调出。</p></div>` : ''}
    ${changes.length ? `<details class="changes"><summary>查看与原计划的 ${changes.length} 处差异</summary><p>${changes.map((c) => `<span class="chg">${esc(readable(c))}</span>`).join(' ')}</p></details>
      <label class="row"><input type="radio" name="save-mode" value="minor" checked style="min-height:auto;width:22px;height:22px"> 保存为本课小改动（计划不变，仍计入「${esc(ctx.template.name)}」的对比）</label>
      <label class="row"><input type="radio" name="save-mode" value="new" style="min-height:auto;width:22px;height:22px"> 另存为新计划（大改，单独对比）</label>
      <label class="row">新计划名称 <input id="new-plan-name" class="grow" value="${esc(summarizeReps(s.reps.filter((r) => r.change !== 'removed')))}" maxlength="30"></label>` : ''}
    ${finishResults(s)}
    <div class="row finish-save">
      <button class="btn primary" type="submit" data-action="confirm-finish">确认完成</button>
      <span class="grow"></span>
      <button class="btn ghost" type="button" data-action="cancel">保存后继续</button>
    </div>
  </form></div>`)
  const existing=d.querySelector('#finish-existing')
  if(existing){
    existing.onchange=()=>{d.querySelector('#finish-new').hidden=!!existing.value}
    existing.onchange()
  }
  let saving = false,dirty = false
  d.oninput=()=>{dirty=true}
  d.addEventListener('click', async e=>{
    if(!saving&&e.target.closest('[data-action="close-finish"]')){
      if(dirty&&!confirm('放弃本次确认页的修改，返回记录？'))return
      owner.finishing=false
      d.remove()
      return
    }
    if(saving||!e.target.closest('[data-action="cancel"]'))return
    saving=true
    try {
      await save(readFinishResults(d,owner.session,now()))
      owner.finishing=false
      d.remove()
      renderSession()
    } catch(err){toast(err.message)}finally{saving=false}
  })
  d.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault()
    if (saving) return
    const db = ctx.state.db
    let session = ctx.session
    const t = now()
    const mode = d.querySelector('input[name="save-mode"]:checked')?.value || 'minor'
    let name = null
    const linked=matching.find(x=>x.id===existing?.value)
    if (isNew) name = linked?.name||d.querySelector('#plan-name').value
    else if (mode === 'new') name = d.querySelector('#new-plan-name').value
    if (name !== null && !name.trim()) { toast('请给计划起个名字'); return }
    saving = true
    d.querySelector('[data-action="confirm-finish"]').disabled = true
    try {
      session=readFinishResults(d,session,t)
      let template=null
      if (name !== null) {
        const res = saveAsNewTemplate(session, name, t)
        if (!linked) {
          template=res.template
          if(session.blankNotes?.length)template.courseSet=session.blankNotes.join(' / ')
        }
        session=linked?{...res.session,templateId:linked.id}:res.session
      }
      session=finishSession(session,session,t)
      await db.revise('sessions',owner.session,session,template)
    } catch(err) {
      toast(err.message)
      saving=false
      d.querySelector('[data-action="confirm-finish"]').disabled=false
      return
    }
    owner.watch.reset()
    stopTimer()
    d.remove()
    clearDraft(session.id)
    toast('本课已保存')
    await showView('compare', { templateId: session.templateId, sessionId:session.id })
  })
  document.body.appendChild(d)
}

async function moveRow(from,to){
  const owner=ctx,{session,container}=owner
  if(session.templateId||from===to||!session.reps[from]||!session.reps[to])return
  const order=session.reps.map((_,i)=>i)
  order.splice(to,0,...order.splice(from,1))
  const reps=order.map((old,i)=>{
    const rep=session.reps[old],slot=session.reps[i]
    if(!rep.setNo&&!slot.setNo)return rep
    // A long recovery belongs at the set boundary, even when its runner row moves.
    const moved={...rep,restSec:slot.restSec}
    if(slot.setNo)moved.setNo=slot.setNo
    else delete moved.setNo
    return moved
  })
  owner.watch.reset()
  if(owner.timer)owner.timer.index=order.indexOf(owner.timer.index)
  const kept=captureInputs(container)
  const remap=key=>key?.replace(/data-index="(\d+)"/,(_,n)=>'data-index="'+order.indexOf(+n)+'"')
  kept.dirty=kept.dirty.map(([k,...v])=>[remap(k),...v])
  kept.focus=remap(kept.focus)
  const next={...session,reps,updatedAt:now().toISOString()}
  try{
    const pending=save(next)
    renderSession(kept)
    await pending
  }catch(err){
    if(ctx===owner&&ctx.session===next){ctx.session=session;renderSession()}
    toast('排序保存失败，请重试')
  }
}

function bindSession() {
  const c = ctx.container
  if(!ctx.session.templateId){
    const index=element=>Number(element.closest('tr.rep').dataset.index)
    bindDrag(c,'.rep-grip',{
      label:el=>el.closest('tr').querySelector('.rep-label').textContent+' · 第 '+(index(el)+1)+' 行',
      target:(under,grip)=>{
        const tr=under.closest('tr.rep')
        return tr&&!tr.contains(grip)?tr:null
      },
      drop:(grip,tr)=>moveRow(index(grip),index(tr))
    })
    c.addEventListener('keydown',e=>{
      if(!e.target.matches('.rep-grip')||!['ArrowUp','ArrowDown'].includes(e.key))return
      e.preventDefault()
      const from=index(e.target),to=from+(e.key==='ArrowUp'?-1:1)
      moveRow(from,to)
      c.querySelector('tr[data-index="'+to+'"] .rep-grip')?.focus()
    })
  }
  c.addEventListener('change', onFieldChange)
  c.addEventListener('keydown', onKeydown)
  c.addEventListener('input', (e) => { if (e.target.classList.contains('invalid')) e.target.classList.remove('invalid') })
  c.addEventListener('click', async (e) => {
    const physical=e.target.closest('[data-physical]')
    if(physical&&!physical.closest('.blank-mount')){
      const owner=ctx
      return openPhysical(physical.dataset.physical,'追加到本课',async course=>{
        if(owner!==ctx||!c.isConnected)throw Error('当前课已切换，请重新打开')
        let next=owner.session
        const start=next.reps.length
        for(const r of course.reps)next=addRep(next,r,next.reps.length,now())
        await save({...next,blankNotes:[...(next.blankNotes||[]),course.description]})
        if(owner===ctx&&c.isConnected){
          renderSession()
          requestAnimationFrame(()=>c.querySelector('tr.rep[data-index="'+start+'"]')?.scrollIntoView({block:'center'}))
        }
      })
    }
    const label = e.target.closest('.rep-label')
    if (label) return editDialog(Number(label.closest('tr').dataset.index))
    const rpe = e.target.closest('[data-rpe]')
    if (rpe) { await save({ ...ctx.session, rpe: Number(rpe.dataset.rpe), updatedAt: now().toISOString() }); return renderSession() }
    const stars = e.target.closest('[data-stars]')
    if (stars) { await save({ ...ctx.session, stars: Number(stars.dataset.stars), updatedAt: now().toISOString() }); return renderSession() }
    const a = e.target.closest('[data-action]')?.dataset.action
    if (a === 'adjust') return adjustLive()
    if (a === 'add-rep') {
      const last = [...ctx.session.reps].reverse().find((r) => r.change !== 'removed')
      await save(addRep(ctx.session, last ? cleanRep(last) : DEFAULT_REP, ctx.session.reps.length, now()))
      return renderSession()
    }
    if (a === 'append') {
      let reps
      try { reps = parseQuickPlan(c.querySelector('#append-text').value) } catch (err) { toast(err.message); return }
      let s = ctx.session
      for (const r of reps) s = addRep(s, r, s.reps.length, now())
      await save(s)
      return renderSession()
    }
    if (a === 'narrative') {
      const owner=ctx
      const invalid=c.querySelector('input.invalid')
      if(invalid){invalid.focus();toast('请先修正标红的输入');return}
      return openNarrative({state:owner.state,student:currentStudent(),session:owner.session,onFill:session=>{
        if(ctx!==owner||!c.isConnected)return
        owner.watch.reset()
        owner.session=session
        stopTimer()
        renderSession()
      }})
    }
    if (a === 'finish'||e.target.closest('[data-finish-now]')) {
      if(c.querySelector('.blank-editor .ds-step')){
        c.querySelector('.blank-editor').open=true
        c.querySelector('.blank-editor').scrollIntoView({block:'start'})
        toast('还有训练段未加入本课，请先加入或移除')
        return
      }
      return finishDialog()
    }
    if (a === 'discard') {
      if (!confirm('放弃本课？已填的数据会删除。')) return
      stopTimer()
      ctx.watch.reset()
      await ctx.state.db.delete('sessions', ctx.session.id)
      clearDraft(ctx.session.id)
      return showView('record')
    }
  })
}

export async function render(container, state, params = {}) {
  stopTimer(true)
  const student = currentStudent()
  let session = await state.db.activeSession(student.id)
  if (!session && params.templateId) {
    const template = await state.db.get('templates', params.templateId)
    if (template) {
      session = assignedSession(followPlans(student, await state.db.getAll('templates')),template,now())
      await state.db.put('sessions', session)
    }
  }
  if (!session) {
    ctx = null
    return renderStart(container, state, student)
  }
  const template = session.templateId ? await state.db.get('templates', session.templateId) : null
  const all = await state.db.sessionsByStudent(student.id)
  if (!container.isConnected) return
  let saved = null
  try { saved = JSON.parse(sessionStorage.getItem(timerKey(session.id))) } catch {}
  ctx = {
    container, state, session, template, timer: saved?.endAt > Date.now() ? saved : null,
    history: template ? sessionsFor(all, student.id, template.id) : [],
    number: template ? sessionNumber(all, session) : null
  }
  ctx.watch=createWatch(ctx,save,startTimer,stopTimer,renderSession)
  renderSession()
  bindSession()
}
