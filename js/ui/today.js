import { arrange, mountPlans, openPlan, shortDate, startLesson } from './plans.js'
import { dayReps, openLesson } from './lesson.js'
import { openNarrative } from './narrative.js'
import { openPhysical } from './physical.js'
import { bindHistory, editButton } from './history.js'
import { planBrief } from './plan-editor.js'
import { lane } from './lane.js'
import { followPlans, latestPlan } from '../lib/follow.js'
import { summarizeReps } from '../lib/quickgen.js'
import { resultText } from '../lib/stats.js'
import { localDate, localTime } from '../lib/time.js'
import { el, esc, WEEKDAYS } from './dom.js'
import { icon } from './visual.js'
import { showView, toast } from './app.js'

// ---------- days are 'YYYY-MM-DD'; noon keeps clear of clock changes ----------
const noon = (day) => new Date(day + 'T12:00')
export function later(day, n) {
  const d = noon(day)
  d.setDate(d.getDate() + n)
  return localDate(d)
}
export function weekOf(day) {
  const monday = later(day, -((noon(day).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => later(monday, i))
}

export function totals(sessions) {
  const reps = sessions.flatMap((s) => s.reps.filter((r) => r.done && r.change !== 'removed'))
  const meters = reps.reduce((n, r) => n + (Number(r.distanceM) || 0), 0)
  return { km: Math.round(meters / 10) / 100, lessons: sessions.length, sets: reps.filter((r) => r.exerciseType).length }
}

// ---------- names ----------
export function lessonName(session, all) {
  const own = all.find((t) => t.id === session.templateId)
  if (!own) return session.blankTitle || '自由记录'
  const now = all.find((t) => t.id === latestPlan(own.id, all))
  // "400m×10" would be untrue on the day eight were run.
  return now.name === summarizeReps(now.reps) ? own.name : now.name
}

// The end of a plan's versions, also when that one was deleted.
function lastVersion(id, all) {
  const seen = new Set()
  let t = all.find((x) => x.id === id)
  while (t?.supersededBy && !seen.has(t.id)) {
    seen.add(t.id)
    t = all.find((x) => x.id === t.supersededBy) || t
  }
  return t
}

const EXAMPLES = ['400×8 休90', '热身10分 + 1000×5 休2分', '深蹲×3 休60秒']

export async function renderToday(container, state, student) {
  const all = await state.db.getAll('templates')
  const templates = all.filter((t) => !t.archived)
  student = followPlans(student, all)
  const mine = (await state.db.sessionsByStudent(student.id)).filter((s) => s.status === 'done').sort((a, b) => a.startedAt.localeCompare(b.startedAt))
  const today = localDate(new Date())
  let day = state.params.day || today, box = null

  const on = (d) => mine.filter((s) => s.date === d)
  const plannedOn = (d) => {
    const plan = student.lessons?.[d]
    return plan && { ...plan, template: templates.find((t) => t.id === plan.id), name: lastVersion(plan.id, all)?.name || '' }
  }
  const dayName = (d) => d === today ? '今天' : d === later(today, -1) ? '昨天' : d === later(today, 1) ? '明天' : '周' + WEEKDAYS[noon(d).getDay()]

  // ---------- the week ----------
  function cell(d) {
    const did = on(d), plan = plannedOn(d)
    const name = did.length ? lessonName(did[0], all) : plan ? plan.name || '计划已删除' : ''
    const label = [dayName(d) + ' ' + shortDate(d), did.length ? `练了 ${did.length} 节 ${name}` : plan ? '安排了 ' + name : ''].filter(Boolean).join('，')
    return `<button type="button" data-day="${d}" aria-pressed="${d === day}"${d === today ? ' aria-current="date"' : ''} aria-label="${esc(label)}">
      <span>${d === today ? '今天' : WEEKDAYS[noon(d).getDay()]}</span><b>${+d.slice(8)}</b>
      <small>${name ? `<i${did.length ? ' class="did"' : ''}></i><em>${esc(name)}</em>${did.length > 1 ? `<u>+${did.length - 1}</u>` : ''}` : ''}</small></button>`
  }
  function week() {
    const days = weekOf(day), sum = totals(mine.filter((s) => s.date >= days[0] && s.date <= days[6]))
    return `<div class="today-bar">
        <button type="button" data-shift="-7" aria-label="上一周">${icon('back')}</button>
        <b>${shortDate(days[0])}–${shortDate(days[6])}</b>
        <button type="button" data-shift="7" aria-label="下一周">${icon('chevron')}</button>
        ${days.includes(today) ? '' : `<button type="button" class="btn small" data-day="${today}">回到本周</button>`}
        <span class="today-sum"><b>${sum.km}</b> 公里 · <b>${sum.lessons}</b> 堂课 · <b>${sum.sets}</b> 组体能</span>
      </div>
      <div class="today-days">${days.map(cell).join('')}</div>`
  }

  // ---------- the chosen day ----------
  const work = ({ template, cue }) => {
    const reps = dayReps(student, template, day)
    return `<h1>${esc(template.name)}</h1>${lane(reps)}${planBrief(reps, 4)}${cue ? `<p class="today-cue">${esc(cue)}</p>` : ''}`
  }
  const row = (s) => `<li><div class="today-what"><strong>${esc(lessonName(s, all))}</strong>${lane(s.reps)}
      <small>${esc([localTime(new Date(s.startedAt)), s.rpe && 'RPE ' + s.rpe].filter(Boolean).join(' · '))}</small></div>
    <b class="today-result">${esc(resultText(s))}</b>
    <div class="today-acts">${s.templateId ? `<button type="button" class="btn small" data-results="${esc(s.id)}">${icon('compare')} 看成绩</button>` : ''}${editButton(s, '修改')}</div></li>`
  const rows = (list) => list.length ? `<ul class="today-list">${list.map(row).join('')}</ul>` : ''
  const gone = ({ id, name }) => `<div class="today-note"><p>${name ? `安排的「${esc(name)}」已经删除` : '安排的计划已经删除'}</p>
    ${name ? `<button type="button" class="btn small" data-undelete="${esc(id)}">恢复计划</button>` : ''}<button type="button" class="btn small" data-clear>取消安排</button></div>`
  const missed = ({ id, template, name }) => `<div class="today-note"><p>安排了${name ? `「${esc(name)}」` : '一份计划'}，没有练</p>${template ? `<button type="button" class="btn small" data-look="${esc(id)}">看内容</button>` : ''}</div>`

  function panel() {
    const did = on(day), plan = plannedOn(day), kept = plan?.template
    const done = plan && did.some((s) => latestPlan(s.templateId, all) === plan.id)
    if (day === today) return `${kept ? `<section class="today-hero">
        <small>${done ? '今天已练' : '今天的课'}${plan.rows ? ' · 有调整' : ''}</small>
        ${work(plan)}
        <div class="today-acts"><button type="button" class="btn primary big" data-start>${icon('play')} ${done ? '再练一次' : '开始上课'}</button>
          <button type="button" class="btn big" data-look="${esc(plan.id)}">看内容</button><button type="button" class="btn big" data-arrange>改安排</button></div>
      </section>` : plan ? gone(plan) : ''}${rows(did)}`
    const title = `<h1>${dayName(day)} <small>${shortDate(day)}</small></h1>`
    if (day < today) return `<section class="today-card">${title}
        ${rows(did)}${plan && !done ? missed(plan) : did.length ? '' : '<p class="muted">没有训练记录</p>'}
        <button type="button" class="btn${did.length ? '' : ' primary'}" data-tell>${icon('note')} 补录这天的训练</button></section>`
    return `<section class="today-card">${kept ? `<small>${dayName(day)} ${shortDate(day)}${plan.rows ? ' · 有调整' : ''}</small>${work(plan)}
        <div class="today-acts"><button type="button" class="btn" data-arrange>改安排</button><button type="button" class="btn" data-look="${esc(plan.id)}">看内容</button></div>` :
      `${title}${plan ? gone(plan) : '<button type="button" class="btn primary big" data-arrange>安排训练</button>'}`}</section>`
  }

  // ---------- page ----------
  const root = el(`<section class="today" data-today="${today}">
    <section class="today-week" aria-label="一周"></section>
    <div class="today-day"></div>
    <div class="today-ask"></div>
    <section class="today-plans"></section>
    <div class="today-more" role="group" aria-label="其他训练">
      <button type="button" data-physical="0">${icon('person')}身体练习</button>
      <button type="button" data-physical="1">${icon('weight')}力量训练</button>
      <button type="button" data-demo>${icon('play')}3D 跟练</button>
      <button type="button" data-free>${icon('note')}自由记录</button>
    </div></section>`)
  const $ = (q) => root.querySelector(q)

  function draw() {
    const did = on(day).length, kept = plannedOn(day)?.template
    $('.today-week').innerHTML = week()
    $('.today-day').innerHTML = panel()
    $('.today-ask').innerHTML = day !== today ? '<h2>现在上课</h2>' : kept ? '<h2>练别的</h2>' : did ? '<h2>再练一节</h2>' : '<h1>今天练什么？</h1>'
  }
  // A result told on a past day belongs to that day, so the box is made anew when that changes. What is typed stays.
  function mountBox() {
    const typed = $('#ask')?.value, host = el('<section class="today-plans"></section>')
    $('.today-plans').replaceWith(host)
    box = mountPlans(host, { state, student, templates, all, mine, limit: 6, date: day < today ? day : null,
      empty: `<div class="today-empty"><p>还没有计划。在上面写今天练什么，就能开始。</p><div class="chips">${EXAMPLES.map((x) => `<button type="button" class="chip" data-example="${x}">${x}</button>`).join('')}</div>
        <a href="#courses">从中长跑课程里选一节 ${icon('chevron')}</a></div>` })
    if (typed) {
      $('#ask').value = typed
      $('#ask').dispatchEvent(new Event('input'))
    }
  }
  function show(next, focus = `[data-day="${next}"]`) {
    const told = day < today ? day : null
    day = next
    state.params = day === today ? {} : { day }
    draw()
    if ((day < today ? day : null) !== told) mountBox()
    $(focus).focus({ preventScroll: true })
  }

  const again = () => showView('record', state.params)
  const edit = async (fn, done) => { try { await fn(); await again(); toast(done) } catch (e) { toast(e.message) } }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const a = b.dataset
    if (a.example) return box.set(a.example)
    if (b.closest('.today-plans')) return
    if (a.day) return show(a.day)
    if (a.shift) return show(later(day, +a.shift), `[data-shift="${a.shift}"]`)
    if (a.start != null) return startLesson(state, student, { template: plannedOn(today).template })
    if (a.look) return openPlan({ state, student, templates, all, mine, id: a.look })
    if (a.arrange != null) {
      if (templates.length) return openLesson(state, student, templates, plannedOn(day)?.id, day)
      box.focus()
      return toast('还没有计划。先在这里写一份，再点「存成计划」')
    }
    if (a.results) return showView('compare', { templateId: mine.find((s) => s.id === a.results).templateId, sessionId: a.results })
    if (a.tell != null) return openNarrative({ state, student, templates, date: day })
    if (a.clear != null) return edit(() => arrange(state, student, day, null), '已取消安排')
    if (a.undelete) return edit(() => {
      const t = lastVersion(a.undelete, all)
      return state.db.revise('templates', t, { ...t, archived: false, updatedAt: new Date().toISOString() })
    }, '计划已恢复')
    if (a.physical) return openPhysical(a.physical, '开始上课', (course) => startLesson(state, student, { reps: course.reps, course }))
    if (a.demo != null) return showView('library', { strength: true })
    if (a.free != null) return startLesson(state, student, {})
  })
  container.replaceChildren(root)
  bindHistory(container, state, mine, new Map(all.map((t) => [t.id, t])))
  draw()
  mountBox()
}
