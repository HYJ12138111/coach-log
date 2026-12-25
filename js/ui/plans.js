import { addRep, createTemplate } from '../lib/model.js'
import { localDate } from '../lib/time.js'
import { summarizeReps } from '../lib/quickgen.js'
import { lastTimes, latestPlan } from '../lib/follow.js'
import { resultText } from '../lib/stats.js'
import { understand } from '../lib/ask.js'
import { assignedSession, openLesson } from './lesson.js'
import { openNarrative } from './narrative.js'
import { planBrief, planOutline, rowTotals } from './plan-editor.js'
import { lane } from './lane.js'
import { esc, el, WEEKDAYS } from './dom.js'
import { icon } from './visual.js'
import { refresh, showView, state as app, toast } from './app.js'

// The same plan looks and works the same on every page: one card, one sheet, one box to find or write it.
export const shortDate = (date) => date.slice(5).replace('-', '/')
const dayFrom = (n) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12) }

// ---------- favourites ----------
const pinKey = (student) => 'coach-log:pins:' + student.id
export function readPins(student, all) {
  try { return new Set((JSON.parse(localStorage.getItem(pinKey(student))) || []).map((id) => latestPlan(id, all))) } catch { return new Set() }
}
export function togglePin(student, all, id) {
  const pins = readPins(student, all)
  pins.has(id) ? pins.delete(id) : pins.add(id)
  try { localStorage.setItem(pinKey(student), JSON.stringify([...pins])) } catch { toast('收藏仅本次有效') }
  return pins.has(id)
}

// ---------- how a plan went last time ----------
export { lastTimes }
export function lastLine({ own, old }) {
  if (own.length) return `上次 ${shortDate(own[0].date)} · ${resultText(own[0])}${own.length > 1 ? ` · 练过 ${own.length} 次` : ''}`
  return old.length ? `新版还没练过 · 旧版最近 ${shortDate(old[0].date)}` : '还没练过'
}

export function planCard(t, { last = '', pinned = false, start = true } = {}) {
  return `<article class="plan" data-plan="${esc(t.id)}">
    <button type="button" class="plan-open" data-open-plan="${esc(t.id)}">
      <strong>${pinned ? icon('heart') : ''}${esc(t.name)}</strong>
      ${lane(t.reps)}
      ${planBrief(t.reps, 2)}
      ${last ? `<small class="plan-last">${esc(last)}</small>` : ''}
    </button>
    ${start ? `<button type="button" class="plan-go" data-go="${esc(t.id)}" aria-label="开始 ${esc(t.name)}">${icon('play')}<span>开始</span></button>` : ''}
  </article>`
}

// ---------- start, arrange, delete ----------
let starting = false
export async function startLesson(state, student, { template = null, reps = [], course = null, cue = '' } = {}) {
  if (starting) return
  starting = true
  try {
    if (!student) { toast('请先添加学生'); return await showView('settings') }
    if (await state.db.activeSession(student.id)) { toast('请先完成或放弃当前这节课'); return await showView('record') }
    const now = new Date()
    let s = assignedSession(student, template, now)
    reps.forEach((r, i) => { s = addRep(s, r, i, now) })
    if (course) s = { ...s, blankTitle: course.title, blankNotes: [course.description] }
    if (cue) s = { ...s, cue }
    await state.db.begin(s)
    await showView('record')
  } catch (e) { toast(e.message) } finally { starting = false }
}

// plan: {id, cue, rows?} or null to clear the day
export async function arrange(state, student, date, plan) {
  const lessons = { ...student.lessons }
  if (plan) lessons[date] = plan
  else delete lessons[date]
  await state.db.revise('students', student, { ...student, lessons, updatedAt: new Date().toISOString() })
  await refresh()
}

export async function savePlan(state, reps, name = '') {
  const t = createTemplate(name.trim() || summarizeReps(reps), reps, new Date())
  await state.db.put('templates', t)
  return t
}

// ---------- the plan sheet: everything one can do with a plan ----------
export function openPlan({ state, student, templates, all = templates, mine = [], id, back = () => showView(app.view, app.params) }) {
  const t = templates.find((x) => x.id === id)
  if (!t) return toast('这份计划已经删除，可以在 计划 → 我的计划 底部恢复')
  if (document.querySelector('.plan-sheet[open]')) return
  const times = lastTimes(id, mine, all), pinned = student && readPins(student, all).has(id)
  const note = t.design?.description || t.courseSet
  const days = Array.from({ length: 7 }, (_, i) => dayFrom(i))
  const d = el(`<dialog class="sheet plan-sheet" aria-label="${esc(t.name)}">
    <header><h2 tabindex="-1" autofocus>${esc(t.name)}</h2>${student ? `<button type="button" class="pin" data-pin aria-pressed="${pinned}" aria-label="收藏">${icon('heart')}</button>` : ''}
      <button type="button" data-close aria-label="关闭">${icon('close')}</button></header>
    <div class="sheet-body">
      ${lane(t.reps)}
      <p class="muted">${esc(rowTotals(t.reps))}</p>
      ${planOutline(t.reps, 12)}
      ${note && note !== t.name ? `<details class="fold"><summary>训练要求</summary><p>${esc(note)}</p></details>` : ''}
      ${student ? `<section><h3>${esc(student.name)}的成绩</h3>
        ${times.own.length ? `<ul class="lines">${times.own.slice(0, 3).map((s) => `<li><span>${esc(shortDate(s.date))}</span><b>${esc(resultText(s))}</b>${s.rpe ? `<small>RPE ${esc(s.rpe)}</small>` : ''}</li>`).join('')}</ul>
          <button type="button" class="btn small" data-results>${icon('compare')} 看成绩</button>` : `<p class="muted">${esc(lastLine(times))}</p>`}</section>
      <section><h3>安排到哪天</h3><div class="chips">${days.map((day, i) => {
        const key = localDate(day), has = student.lessons?.[key]
        return `<button type="button" class="chip${has ? ' has' : ''}" data-arrange="${key}" aria-pressed="${has?.id === id}">${i ? i === 1 ? '明天' : '周' + WEEKDAYS[day.getDay()] : '今天'}<small>${shortDate(key)}</small></button>`
      }).join('')}<button type="button" class="chip" data-arrange-more>其他日期<small>可写要求</small></button></div></section>` : ''}
    </div>
    <footer><button type="button" class="btn danger ghost" data-delete>删除</button><button type="button" class="btn" data-edit>${icon('note')} 编辑</button>
      <button type="button" class="btn primary grow" data-start>${icon('play')} ${student ? '开始上课' : '添加学生后开始'}</button></footer>
  </dialog>`)
  let busy = false
  const once = async (fn) => {
    if (busy) return
    busy = true
    try { await fn() } catch (e) { toast(e.message) } finally { busy = false }
  }
  d.addEventListener('click', (e) => {
    if (e.target === d) return d.close()
    const b = e.target.closest('button')
    if (!b || busy) return
    const a = b.dataset
    if (a.close != null) return d.close()
    if (a.pin != null) { b.setAttribute('aria-pressed', togglePin(student, all, id)); d.dataset.changed = '1'; return }
    if (a.results != null) { d.dataset.changed = ''; d.close(); return showView('compare', { templateId: id }) }
    if (a.start != null) { d.dataset.changed = ''; d.close(); return startLesson(state, student, { template: t }) }
    if (a.arrangeMore != null) { d.dataset.changed = ''; d.close(); return openLesson(state, student, templates, id) }
    if (a.edit != null) return once(async () => {
      const { editTemplate } = await import('./library.js')
      d.dataset.changed = ''
      d.close()
      await editTemplate(document.querySelector('main'), state, t, templates, back)
    })
    if (a.arrange) return once(async () => {
      const has = student.lessons?.[a.arrange], day = b.firstChild.textContent
      if (has?.id === id) {
        if (!confirm(`取消${day}的这次安排？`)) return
        await arrange(state, student, a.arrange, null)
      } else {
        if (has && !confirm(`${day}已经安排了「${all.find((x) => x.id === has.id)?.name || '其他计划'}」，换成这份？`)) return
        await arrange(state, student, a.arrange, { id, cue: '' })
      }
      d.dataset.changed = ''
      d.close()
      await back()
      toast(has?.id === id ? '已取消安排' : `已安排到${day}`)
    })
    if (a.delete != null) return once(async () => {
      if (!confirm(`删除计划「${t.name}」？所有学生的训练记录都会保留，可以在 计划 → 我的计划 底部恢复。`)) return
      await state.db.revise('templates', t, { ...t, archived: true, updatedAt: new Date().toISOString() })
      d.dataset.changed = ''
      d.close()
      await back()
      toast('计划已删除，可以恢复')
    })
  })
  d.onclose = () => { d.remove(); if (d.dataset.changed) back() }
  document.querySelector('main').append(d)
  d.showModal()
}

// ---------- one box: find a plan, write a workout, or tell what was run ----------
/* host gets the box, the answer and the cards.
   limit: how many cards to show when nothing is typed (0 = all). date: day a told result belongs to. */
export function mountPlans(host, { state, student, templates, all = templates, mine = [], limit = 0, date = null, back, empty = '' }) {
  const order = (t) => { const { own, old } = lastTimes(t.id, mine, all); return own[0]?.startedAt || old[0]?.startedAt || t.createdAt }
  const ranked = [...templates].sort((a, b) => order(b).localeCompare(order(a)))
  let onlyPins = false, answer = null
  host.classList.add('plan-list')
  host.innerHTML = `<div class="ask"><span class="ask-box">${icon('search')}<input id="ask" type="text" enterkeyhint="go" autocomplete="off" autocapitalize="off" spellcheck="false"
      aria-label="找计划，或直接写今天练什么" placeholder="找计划，或直接写 400×8 休90"><button type="button" class="ask-clear" aria-label="清空" hidden>${icon('close')}</button></span>
      ${student && templates.length ? `<button type="button" class="chip" data-only-pins aria-pressed="false">${icon('heart')} 收藏</button>` : ''}</div>
    <div class="ask-out" aria-live="polite"></div>
    <div class="plan-cards"></div>`
  const $ = (q) => host.querySelector(q)
  const input = $('#ask'), out = $('.ask-out'), cards = $('.plan-cards')

  function draw() {
    answer = understand(input.value, ranked)
    $('.ask-clear').hidden = !input.value
    const pins = student ? readPins(student, all) : new Set()
    out.innerHTML = ''
    if (answer.kind === 'plan') {
      out.innerHTML = `<div class="answer"><div class="grow"><strong>${answer.same ? '和「' + esc(answer.same.name) + '」一样' : '新的一节课'}</strong>${lane(answer.reps)}${planBrief(answer.reps, 4)}
        ${answer.target ? `<small>目标 ${esc(answer.target)}</small>` : ''}<small>${esc(rowTotals(answer.reps))}${answer.reps.every((r) => r.kind === 'check') ? ' · 只打勾，不记用时' : ''}</small>
        ${answer.check ? '<small class="ask-check">有的内容没把握，请先核对</small>' : ''}</div>
        <div class="answer-do">${answer.check && student ? '<button type="button" class="btn primary" data-ask-told>核对</button>' : ''}<button type="button" class="btn${answer.check && student ? '' : ' primary'}" data-ask-start>${icon('play')} ${answer.check ? '就这样开始' : '开始'}</button>
        ${answer.maybeResults && student ? '<button type="button" class="btn" data-ask-told>已经练完</button>' : ''}
        ${answer.same ? `<button type="button" class="btn" data-open-plan="${esc(answer.same.id)}">看计划</button>` : '<button type="button" class="btn" data-ask-save>存成计划</button>'}</div></div>`
    } else if (answer.kind === 'results') {
      out.innerHTML = `<div class="answer"><div class="grow"><strong>这是练完的成绩</strong><small>先核对组数、用时和日期，再保存。</small></div>
        <div class="answer-do"><button type="button" class="btn primary" data-ask-told>核对并保存</button>${answer.reps ? '<button type="button" class="btn" data-ask-start>还没练，开始</button>' : ''}</div></div>`
    } else if (answer.kind === 'search' && !answer.matches.length) {
      out.innerHTML = answer.loose ? `<div class="answer"><div class="grow"><strong>没有叫这个名字的计划</strong><small>可以当作一项内容直接开始：${esc(summarizeReps(answer.loose))}</small></div>
        <div class="answer-do"><button type="button" class="btn" data-ask-start>${icon('play')} 开始</button></div></div>` : '<p class="muted">没有匹配的计划。也可以写成 400×8 休90。</p>'
    }
    const typed = !!input.value.trim()
    // While a workout is being written, show the plans with the same distances below it.
    const runs = [...new Set((answer.reps || []).map((r) => r.distanceM).filter(Boolean))]
    let list = !typed ? ranked : runs.length ? ranked.filter((t) => runs.every((d) => t.reps.some((r) => r.distanceM === d))).slice(0, 7) : answer.matches
    if (onlyPins) list = list.filter((t) => pins.has(t.id))
    if (answer.same) list = list.filter((t) => t.id !== answer.same.id)
    const total = list.length
    if (!typed) list.sort((a, b) => Number(pins.has(b.id)) - Number(pins.has(a.id)))
    if (!typed && !onlyPins && limit) list = list.slice(0, limit)
    cards.innerHTML = list.map((t) => planCard(t, { last: student ? lastLine(lastTimes(t.id, mine, all)) : '', pinned: pins.has(t.id), start: !!student })).join('') ||
      (typed ? '' : onlyPins ? '<p class="muted">还没有收藏。打开一份计划，点右上角的爱心。</p>' : empty)
    if (list.length < total) cards.insertAdjacentHTML('beforeend', `<button type="button" class="plan-all" data-all-plans>全部 ${total} 份计划 ${icon('chevron')}</button>`)
  }

  const told = () => openNarrative({ state, student, templates, text: input.value.trim(), date })
  input.addEventListener('input', draw)
  input.addEventListener('keydown', (e) => {
    // Confirming pinyin ends with an Enter that Safari no longer marks as composing.
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
    e.preventDefault()
    const first = out.querySelector('.primary')
    if (first) first.click()
    else if (answer.matches.length === 1) openPlan({ state, student, templates, all, mine, id: answer.matches[0].id, back })
    else input.blur()
  })
  host.addEventListener('click', async (e) => {
    const b = e.target.closest('button')
    if (!b || e.target.closest('dialog')) return
    const a = b.dataset
    if (b.classList.contains('ask-clear')) { input.value = ''; draw(); return input.focus() }
    if (a.onlyPins != null) { onlyPins = !onlyPins; b.setAttribute('aria-pressed', onlyPins); return draw() }
    if (a.allPlans != null) return showView('library')
    if (a.openPlan) return openPlan({ state, student, templates, all, mine, id: a.openPlan, back })
    if (a.go) return startLesson(state, student, { template: templates.find((t) => t.id === a.go) })
    if (a.askTold != null) return student ? told() : showView('settings')
    if (a.askStart != null) {
      const cue = answer.target ? '目标 ' + answer.target : ''
      return startLesson(state, student, answer.same ? { template: answer.same, cue } : { reps: answer.reps || answer.loose, cue })
    }
    if (a.askSave != null) {
      b.disabled = true
      try {
        const t = await savePlan(state, answer.reps)
        await (back ? back() : showView(app.view, app.params))
        toast(`已存成计划「${t.name}」`)
      } catch (err) { b.disabled = false; toast(err.message) }
    }
  })
  draw()
  return { focus: () => input.focus(), set: (text) => { input.value = text; draw(); input.focus() } }
}
