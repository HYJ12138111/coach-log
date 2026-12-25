import { lapFields, readLaps, reveal } from './laps.js'
import { setHeading } from './sets.js'
import { lane } from './lane.js'
import { icon } from './visual.js'
import { bigRest } from '../lib/sets.js'
import { cleanRep, finishSession, listChanges, saveAsNewTemplate, sessionNumber, sessionsFor } from '../lib/model.js'
import { resultText } from '../lib/stats.js'
import { formatDuration, optionalTime, readable } from '../lib/time.js'
import { summarizeReps } from '../lib/quickgen.js'
import { esc, el } from './dom.js'
import { toast } from './app.js'

const kept = (r) => r.change !== 'removed'
const NAME_MAX = 80
// A plan called after its reps. Too many of them for the box: stop after a whole one.
function nameFor(rows) {
  const text = readable(summarizeReps(rows))
  return text.length > NAME_MAX ? text.slice(0, NAME_MAX - 1).replace(/ \+ [^+]*$/, '') + '…' : text
}

// ---------- how it went ----------
// Each run against the same run of last time, so a lesson cut short is not measured against a full one.
function gain(session, last) {
  const fair = (r) => r.kind === 'timed' && !r.change && r.origin != null && r.distanceM && r.timeSec != null
  const before = new Map((last?.reps || []).filter(fair).map((r) => [r.origin, r.timeSec]))
  const diffs = session.reps.filter((r) => fair(r) && before.has(r.origin)).map((r) => r.timeSec - before.get(r.origin))
  if (!diffs.length) return ''
  const mean = Math.round(diffs.reduce((a, b) => a + b, 0) / diffs.length * 10) / 10, size = Math.abs(mean)
  if (!size) return '<span class="closing-gain">和上次一样快</span>'
  return `<span class="closing-gain${mean > 0 ? ' slower' : ''}">比上次${diffs.length > 1 ? '平均' : ''}${mean > 0 ? '慢' : '快'} ${size < 60 ? size.toFixed(1) + ' 秒' : formatDuration(size)}</span>`
}

function resultHtml(s, last) {
  const rows = s.reps.filter(kept), left = rows.filter((r) => !r.done).length
  const done = left ? `完成 ${rows.length - left} / ${rows.length} 组` : `${rows.length} 组全部完成`
  const measured = rows.some((r) => r.distanceM && r.timeSec != null)
  const missing = left ? `<em>还有 ${left} 组没有记录</em>` : ''
  return `<p><b>${esc(measured ? resultText(s) : done)}</b>${gain(s, last)}</p>
    ${lane(s.reps, { progress: true })}
    ${measured || left ? `<p>${measured ? `<span>${done}</span>` : ''}${missing}</p>` : ''}`
}

// ---------- what this lesson does to the plans ----------
// One line says it. Opening it lists the changes and offers the other way.
function planPart(s, { template, changes, matching, before }) {
  const isNew = !s.templateId
  if (!isNew && !changes.length) return ''
  const name = before.name || (isNew && s.blankTitle) || nameFor(s.reps.filter(kept))
  const options = [
    ...(isNew ? matching.map((t) => [t.id, `计入「${t.name}」`, '内容一样，成绩放在一起比'])
      : [['minor', '只算这节课', (template ? `「${template.name}」` : '原计划') + '不变，照常和以前比']]),
    ['new', isNew ? '另存成新计划' : '存成新计划', isNew ? '以后单独比' : '改动大时用，以后单独比']]
  const pick = options.some(([value]) => value === before.pick) ? before.pick : options[0][0]
  return `<details class="fold closing-plan">
    <summary><span><b></b>${changes.length ? `<small>${esc(changes.slice(0, 3).map(readable).join(' · '))}${changes.length > 3 ? ' …' : ''}</small>` : ''}</span><i>${options.length > 1 ? '更改' : '改名'}</i></summary>
    ${changes.length ? `<div class="closing-changes">${changes.map((c) => `<span class="chg">${esc(readable(c))}</span>`).join('')}</div>` : ''}
    ${options.length > 1 ? `<div class="closing-choice">${options.map(([value, title, hint]) => `<label><input type="radio" name="save-mode" value="${esc(value)}"${value === pick ? ' checked' : ''}><span><b>${esc(title)}</b><small>${esc(hint)}</small></span></label>`).join('')}</div>` : ''}
    <label class="closing-name">计划名字<input id="plan-name" value="${esc(name)}" maxlength="${NAME_MAX}" autocomplete="off"></label>
  </details>`
}

// ---------- the folded results ----------
function moreFields(s) {
  const active = s.reps.filter(kept), last = active.at(-1)
  return `<details class="fold closing-more"><summary>补充：实际间歇、每公里分段、整课用时</summary>
    <p class="small muted">填秒数或分:秒。间歇是这组结束到下组开始，连续跑填 0，没记就空着。</p>
    <div class="closing-rep closing-cols"><small>组次</small><small>用时</small><small>组后间歇</small></div>
    ${s.reps.map((r, i) => kept(r) ? `${setHeading(active, active.indexOf(r))}<div class="closing-rep" data-result-index="${i}">
      <span>${i + 1} · ${esc(readable(r.label))}${r.kind === 'check' && r.exerciseType ? `<small>${r.done ? '已完成' : '没有记录'}</small>` : ''}${bigRest(active, active.indexOf(r)) ? '<small>大组间歇</small>' : ''}</span>
      <input class="closing-time" aria-label="第${i + 1}组实际用时" placeholder="分:秒或秒" maxlength="14" autocomplete="off" enterkeyhint="next" value="${esc(formatDuration(r.timeSec))}">
      ${r === last ? '<small>末组无间歇</small>' : `<input class="closing-rest" aria-label="第${i + 1}组实际间歇" placeholder="计划 ${esc(r.restSec)} 秒" maxlength="14" autocomplete="off" enterkeyhint="next" value="${esc(formatDuration(r.actualRestSec))}">`}
      ${lapFields(r)}
    </div>` : '').join('')}
    <label class="closing-name">整课用时（含间歇）<input id="closing-total" placeholder="空着就按各组和间歇合计" maxlength="14" autocomplete="off" value="${esc(formatDuration(s.elapsedSec))}"></label>
  </details>`
}

// Throws with .field set to the box that is wrong.
function readResults(d, s) {
  const read = (field, label, zero = false) => {
    if (!field) return null
    try { return optionalTime(field.value, label, zero) } catch (err) { throw Object.assign(err, { field }) }
  }
  const reps = s.reps.slice()
  for (const row of d.querySelectorAll('[data-result-index]')) {
    const i = Number(row.dataset.resultIndex), was = reps[i]
    const timeSec = read(row.querySelector('.closing-time'), '第' + (i + 1) + '组用时')
    const actualRestSec = read(row.querySelector('.closing-rest'), '第' + (i + 1) + '组间歇', true)
    const result = readLaps(row, was, timeSec)
    reps[i] = { ...was, ...result, actualRestSec, done: result.timeSec !== null || (was.kind === 'check' && was.done) }
  }
  return { ...s, reps, elapsedSec: read(d.querySelector('#closing-total'), '整课用时') }
}

const marksHtml = (name, max, value, text, label) => Array.from({ length: max }, (_, i) => i + 1).map((n) =>
  `<button type="button"${name === 'rpe' ? ' class="chip"' : ''} data-${name}="${n}" aria-label="${label(n)}" aria-pressed="${n === value}">${text(n)}</button>`).join('')

// A plan name typed here has no place in the record. Keep it while the lesson goes on.
const undecided = new Map()
let opening = false

/* The end of a lesson. The caller owns the lesson page.
   session      the active lesson exactly as stored; template: its plan or null
   save(next)   keep a changed lesson that goes on (async)
   done(next)   called once it is stored as finished (async)
   back()       the coach went back to the lesson without finishing */
export async function openClosing({ state, session, template, save, done, back = () => {} }) {
  if (!session.reps.some(kept)) { toast('还没有任何一组'); return }
  if (opening || document.querySelector('.closing[open]')) return
  opening = true
  const isNew = !session.templateId, shape = (reps) => JSON.stringify(reps.map(cleanRep))
  let matching = [], mine = []
  try {
    if (isNew) matching = (await state.db.getAll('templates')).filter((t) => !t.archived && shape(t.reps) === shape(session.reps))
    mine = await state.db.sessionsByStudent(session.studentId)
  } catch (err) { toast(err.message); return } finally { opening = false }

  const changes = isNew ? [] : listChanges(session)
  const last = sessionsFor(mine, session.studentId, session.templateId || matching[0]?.id).filter((s) => s.startedAt < session.startedAt).at(-1)
  // A lesson that will count for a plan is measured like one started from it.
  const result = (s) => resultHtml(matching.length ? { ...s, reps: s.reps.map((r, i) => ({ ...r, origin: i, change: null })) } : s, last)
  const who = state.students.find((s) => s.id === session.studentId)?.name
  const d = el(`<dialog class="sheet closing" aria-label="下课">
    <header><h2>下课</h2><button type="button" data-close aria-label="回去接着上">${icon('close')}</button></header>
    <div class="sheet-body">
      <section class="closing-result"><small>${esc([who, template?.name || session.blankTitle || '自由记录', template && `第 ${sessionNumber(mine, session)} 次`].filter(Boolean).join(' · '))}</small><div>${result(session)}</div></section>
      <section role="group" aria-label="强度"><h3>强度 <small>RPE，1 轻松 · 5 适中 · 10 极限</small></h3>
        <div class="closing-rpe">${marksHtml('rpe', 10, session.rpe, (n) => n, (n) => '强度 ' + n)}</div></section>
      <div class="closing-two">
        <section role="group" aria-label="状态"><h3>状态 <small>越多越好</small></h3>
          <div class="closing-stars">${marksHtml('stars', 5, session.stars, () => '★', (n) => n + ' 星')}</div></section>
        <section><h3><label for="closing-note">备注</label></h3><textarea id="closing-note" maxlength="500" placeholder="可不填">${esc(session.note)}</textarea></section>
      </div>
      ${planPart(session, { template, changes, matching, before: undecided.get(session.id) || {} })}
      ${moreFields(session)}
    </div>
    <footer><p role="alert"></p>
      <button type="button" class="btn" data-action="cancel">回去接着上</button>
      <button type="button" class="btn primary big grow" data-action="confirm-finish">保存</button></footer>
  </dialog>`)
  const $ = (q) => d.querySelector(q)
  const note = $('#closing-note'), name = $('#plan-name'), more = $('.closing-more'), submit = $('[data-action="confirm-finish"]')
  const marked = (kind) => Number($(`[data-${kind}][aria-pressed=true]`)?.dataset[kind]) || null
  const marks = () => ({ rpe: marked('rpe'), stars: marked('stars'), note: note.value.trim() })
  const pick = () => $('[name=save-mode]:checked')?.value ?? (isNew ? 'new' : 'minor')
  const linked = () => matching.find((t) => t.id === pick())
  let stored = session, queue = Promise.resolve(), busy = false

  function sayPlan() {
    if (!name) return
    const fresh = pick() === 'new'
    name.parentElement.hidden = !fresh
    $('.closing-plan b').textContent = fresh ? `存成${isNew ? '' : '新'}计划「${name.value.trim()}」`
      : isNew ? `计入「${linked().name}」` : `改了 ${changes.length} 处，只算这节课，计划不变`
  }
  function fail(err) {
    $('[role=alert]').textContent = err.message
    if (!err.field) return
    err.field.classList.add('invalid')
    reveal(err.field)
    err.field.scrollIntoView({ block: 'center' })
  }
  function fitNote() {
    note.style.height = ''
    note.style.height = note.scrollHeight + 2 + 'px'
  }
  // Every choice is stored at once, like any entry of the lesson: a locked screen or a reload loses nothing.
  function keep(read = () => stored) {
    const run = async () => {
      const next = { ...read(), ...marks(), updatedAt: new Date().toISOString() }
      await save(next)
      stored = next
    }
    return (queue = queue.then(run, run))
  }
  async function leave() {
    if (busy) return
    busy = true
    try { await keep(() => readResults(d, stored)) } catch (err) { busy = false; return fail(err) }
    if (name) {
      // A name typed by hand stays; the automatic one follows the reps still to come.
      const typed = name.value !== name.defaultValue || undecided.get(session.id)?.name
      undecided.set(session.id, { pick: pick(), name: typed ? name.value.trim() : '' })
    }
    d.close()
    back()
  }
  async function finish() {
    if (busy) return
    const plan = linked(), fresh = pick() === 'new'
    if (fresh && !name.value.trim()) return fail(Object.assign(Error('给计划起个名字'), { field: name }))
    busy = submit.disabled = true
    let next
    try {
      await queue.catch(() => {})
      const now = new Date()
      let created = null
      next = readResults(d, stored)
      if (fresh || plan) {
        const res = saveAsNewTemplate(next, plan?.name || name.value, now)
        if (!plan) {
          created = res.template
          if (session.blankNotes?.length) created.courseSet = session.blankNotes.join(' / ')
        }
        next = plan ? { ...res.session, templateId: plan.id } : res.session
      }
      next = finishSession(next, marks(), now)
      await state.db.revise('sessions', stored, next, created)
    } catch (err) {
      busy = submit.disabled = false
      return fail(err)
    }
    undecided.delete(session.id)
    d.close()
    await done(next)
  }

  d.addEventListener('click', (e) => {
    if (e.target === d) return leave()
    // Folds are at the end of the page: bring what was opened into view.
    const fold = e.target.closest('summary')?.parentElement
    if (fold && !fold.open) requestAnimationFrame(() => fold.scrollIntoView({ block: 'nearest' }))
    const b = e.target.closest('button')
    if (!b || busy) return
    if (b.dataset.rpe || b.dataset.stars) {
      const on = b.getAttribute('aria-pressed') === 'true'
      for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b && !on)
      return keep().catch(fail)
    }
    if (b === submit) return finish()
    if (b.dataset.close != null || b.dataset.action === 'cancel') leave()
  })
  d.addEventListener('input', (e) => {
    e.target.classList.remove('invalid')
    $('[role=alert]').textContent = ''
    sayPlan()
  })
  note.addEventListener('input', fitNote)
  note.addEventListener('change', () => keep().catch(fail))
  more.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return
    const boxes = [...more.querySelectorAll('input')]
    boxes[boxes.indexOf(e.target) + 1]?.focus()
  })
  // Show at once how a time was read, and what it does to the result above.
  more.addEventListener('change', ({ target }) => {
    try {
      const sec = target.tagName === 'INPUT' ? optionalTime(target.value, '', true) : null
      if (sec != null) target.value = formatDuration(sec)
      $('.closing-result div').innerHTML = result(readResults(d, stored))
    } catch { /* said when saving */ }
  })
  d.addEventListener('cancel', (e) => { e.preventDefault(); leave() })
  d.addEventListener('close', () => d.remove())
  sayPlan()
  document.body.append(d)
  d.showModal()
  fitNote()
}
