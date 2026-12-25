import { editPlan } from '../lib/plan-edit.js'
import { openPlanEditor, rowTotals, saveHint } from './plan-editor.js'
import { createTemplate, cleanRep } from '../lib/model.js'
import { parseQuickPlan, summarizeReps } from '../lib/quickgen.js'
import { localDate, readable } from '../lib/time.js'
import { sameWorkout, understand } from '../lib/ask.js'
import { followPlans } from '../lib/follow.js'
import { moves } from '../lib/exercises.js'
import { esc, el } from './dom.js'
import { showView, toast, currentStudent } from './app.js'
import { mountPlans, shortDate } from './plans.js'
import { renderStrength } from './strength.js'
import { icon } from './visual.js'

// ---------- the three pages, and what the shelf holds ----------
const PLACES = {
  library: {}, design: { designer: true }, shelf: { guide: 'courses', shelf: true },
  courses: { guide: 'courses' }, strength: { strength: true }, technique: { guide: 'technique' }, pace: { guide: 'courses', pace: true }
}
// The shelf shares #courses with the course list, so old links keep opening the list itself.
const to = (place) => `href="#${place === 'shelf' ? 'courses' : place}" data-place="${place}"`
const tabs = (now) => `<nav class="tabs" aria-label="计划">${[['library', '我的计划'], ['design', '周计划'], ['shelf', '资料库']].map(([place, name]) =>
  `<a ${to(place)}${place === now ? ' aria-current="page"' : ''}>${name}</a>`).join('')}</nav>`
const shelfHead = (name) => `<div class="lib-head"><a class="btn small lib-back" ${to('shelf')}>${icon('back')} 返回资料库</a><h1>${name}</h1></div>`

export async function render(container, state, params = {}) {
  const inside = params.strength || params.guide
  container.innerHTML = tabs(params.designer ? 'design' : inside ? 'shelf' : 'library')
  // A link to the address already shown does nothing by itself, so open the page here.
  container.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-place]')
    if (!a || e.metaKey || e.ctrlKey) return
    e.preventDefault()
    showView('library', { ...PLACES[a.dataset.place] })
  })
  if (params.designer) {
    const { mount } = await import('./designer.js')
    if (container.isConnected) await mount(container, state, params)
  } else if (params.shelf) await shelf(container)
  else if (params.strength) {
    renderStrength(container, currentStudent()?.id)
    container.querySelector('.st-intro').insertAdjacentHTML('afterbegin', shelfHead('力量训练'))
  }
  else if (inside) await guide(container, state, params)
  else await myPlans(container, state, params)
}

async function shelf(container) {
  const count = (page) => page.then((m) => m.count, () => 0)
  const [courses, technique] = await Promise.all([count(import('./courses.js')), count(import('./technique.js'))])
  const entries = [
    ['courses', 'track', '中长跑课程', courses && courses + ' 节', '按目标和强度挑一节课，可以直接建成计划'],
    ['strength', 'weight', '力量训练', Object.keys(moves).length + ' 项', '看 3D 动作示范，跟着计时练'],
    ['technique', 'person', '技术纠正', technique && technique + ' 个', '从跑姿问题找到对应的练习'],
    ['pace', 'timer', '配速计算', '', '填一项成绩，算出各强度的配速和分段']
  ]
  container.insertAdjacentHTML('beforeend', `<h1>资料库</h1>
    <div class="lib-shelf">${entries.map(([place, sign, name, size, about]) => `<a class="lib-entry" ${to(place)}>
      <span class="lib-sign">${icon(sign)}</span><strong>${name}${size ? ` <small>${size}</small>` : ''}</strong><span class="lib-about">${about}</span>${icon('chevron')}</a>`).join('')}</div>`)
}

async function guide(container, state, params) {
  const technique = params.guide === 'technique'
  const names = { technique: '技术纠正', courses: '中长跑课程', pace: '配速计算' }
  container.insertAdjacentHTML('beforeend', shelfHead(names[params.pace ? 'pace' : params.guide]) +
    `<section class="run-guide ${params.guide}"><p class="muted">正在加载…</p></section>`)
  const title = container.querySelector('h1'), box = container.querySelector('.run-guide')
  const size = (n) => title.insertAdjacentHTML('beforeend', ` <small>${n}</small>`)
  try {
    const page = await (technique ? import('./technique.js') : import('./courses.js'))
    if (!container.isConnected) return
    if (technique) { page.mount(box); return size(page.count + ' 个练习') }
    const onPlan = (course) => state.db.getAll('templates').then((all) => newPlan(container, state, all, course)).catch((e) => toast(e.message))
    page.mount(box, state.unavailable ? null : onPlan, { student: currentStudent(), db: state.db, open: params.pace })
    // The calculator folds open above the courses. The heading says which of the two is on screen.
    const calculator = box.querySelector('.assistant')
    const say = () => { title.textContent = calculator.open ? names.pace : names.courses; if (!calculator.open) size(page.count + ' 节') }
    calculator.addEventListener('toggle', say)
    say()
  } catch (error) {
    console.error(error)
    box.innerHTML = `<p class="card">训练内容暂时无法加载。<a href="start.html#${params.guide}">检查更新</a></p>`
  }
}

// ---------- my plans ----------
async function myPlans(container, state, params) {
  const all = await state.db.getAll('templates')
  const student = followPlans(currentStudent(), all)
  const mine = student ? await state.db.sessionsByStudent(student.id) : []
  const templates = all.filter((t) => !t.archived)
  const gone = all.filter((t) => t.archived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  container.insertAdjacentHTML('beforeend', `<div class="page-head"><h1>我的计划</h1><button type="button" class="btn primary" data-new>${icon('plus')} 新建计划</button></div>
    <section class="lib-mine"></section>
    ${gone.length ? `<details class="fold lib-gone"><summary>已删除和旧版（${gone.length}）</summary><ul class="lines">${gone.map((t) => `<li>
      <span class="grow"><b>${esc(t.name)}</b><small>${t.supersededBy ? '旧版' : '已删除'} · ${shortDate(localDate(new Date(t.updatedAt)))} · ${esc(readable(summarizeReps(t.reps)))}</small></span>
      <button type="button" class="btn small" data-restore="${esc(t.id)}">恢复</button></li>`).join('')}</ul></details>` : ''}`)
  const host = container.querySelector('.lib-mine')
  mountPlans(host, {
    state, student, templates, all, mine, back: () => showView('library'),
    empty: `<div class="lib-empty"><h2>还没有计划</h2><p>在上面写一句就能存成计划，例如 400×8 休90。也可以从这两处选：</p>
      <button type="button" class="btn" data-ready-plans>${icon('calendar')} 现成的多周计划</button><a class="btn" ${to('courses')}>${icon('track')} 中长跑课程</a></div>`
  })
  container.addEventListener('click', async (e) => {
    const b = e.target.closest('button')
    if (b?.dataset.readyPlans != null) return showView('library', { designer: true, ready: true })
    if (b?.dataset.new != null) {
      // A workout already written in the box is the start of the new plan.
      const { reps } = understand(host.querySelector('#ask').value, templates)
      return newPlan(container, state, templates, null, reps)
    }
    if (!b?.dataset.restore) return
    b.disabled = true
    const old = gone.find((t) => t.id === b.dataset.restore)
    try {
      await state.db.revise('templates', old, { ...old, archived: false, updatedAt: new Date().toISOString() })
      await showView('library')
      toast(`已恢复「${old.name}」`)
    } catch (err) { b.disabled = false; toast(err.message) }
  })
  const course = params.course
  params.course = null // do not reopen when the page redraws
  if (course) newPlan(container, state, templates, course)
}

// ---------- new and changed plans ----------
// Plans made of plain reps can also be written as one line.
const asText = {
  getText: (p) => summarizeReps(p.result()),
  readText: (text) => parseQuickPlan(text.trim()).map(cleanRep)
}

/* course: {n, set} from the course list. Its text only guides the coach, because most courses
   give ranges ("3–4 × 2000 m"), so the content starts empty instead of with a guess. */
function newPlan(container, state, templates, course = null, reps = parseQuickPlan('400m×8 休90s')) {
  if (!container.isConnected || container.querySelector('.pe[open]')) return
  const plan = editPlan({ reps: course ? [] : reps })
  let dlg, named = !!course
  openPlanEditor(container, {
    title: '新建计划', name: course ? course.n : summarizeReps(reps), plan, fresh: true, ...asText,
    settingsTitle: '原课要求',
    settings: course && `<p class="lib-course">${esc(course.set)}</p><label class="lib-whole"><input type="checkbox" id="lib-whole"> 整节课只打一次卡</label>`,
    stats: (rows) => {
      // Until the coach types a name, the content is the name.
      if (dlg && !named) dlg.querySelector('#pe-name').value = summarizeReps(rows)
      return rowTotals(rows)
    },
    hint: () => {
      let same = null
      try { same = sameWorkout(templates, plan.result()) } catch { /* unfinished content */ }
      return same ? `已经有内容一样的计划「${same.name}」` : ''
    },
    bind: ({ dlg: box, draw, refresh }) => {
      dlg = box
      const name = box.querySelector('#pe-name'), whole = box.querySelector('#lib-whole')
      let draft = []
      box.addEventListener('input', (e) => { if (e.target === name) named = true }, true)
      name.addEventListener('focus', () => { if (!named) name.select() })
      name.addEventListener('change', () => { if (!name.value.trim()) { named = false; refresh() } })
      whole?.addEventListener('change', () => {
        if (whole.checked) try { draft = plan.result() } catch { draft = [] }
        plan.replace(whole.checked ? parseQuickPlan('整课打卡') : draft)
        box.querySelector('.pe-edit').hidden = whole.checked
        draw()
      })
    },
    save: async (kind, name, box) => {
      const t = createTemplate(name, plan.result(), new Date())
      if (course) t.courseSet = course.set
      await state.db.put('templates', t)
      box.close()
      await showView('library')
      toast(`已新建「${t.name}」`)
    }
  })
}

function editRows(container, state, template, count, back) {
  const plan = editPlan({ reps: template.reps })
  openPlanEditor(container, {
    title: '编辑计划', name: template.name, plan, ...asText,
    stats: (rows) => rowTotals(rows, template.reps),
    hint: (changed, name) => saveHint(count, changed, name !== template.name),
    save: async (kind, name, dlg) => {
      const now = new Date(), changed = plan.changed(), reps = plan.result()
      const linked = changed && (await state.db.getAll('sessions')).some((s) => s.templateId === template.id)
      const autoName = name === template.name && name === summarizeReps(template.reps)
      const title = autoName ? summarizeReps(reps) : name
      if (linked) {
        const next = createTemplate(title, reps, now)
        if (template.courseSet) next.courseSet = template.courseSet
        await state.db.revise('templates', template,
          { ...template, archived: true, supersededBy: next.id, updatedAt: now.toISOString() }, next)
      } else await state.db.revise('templates', template, { ...template, name: title, reps, updatedAt: now.toISOString() })
      dlg.close()
      toast(linked ? '已存成新版，原有记录保留在旧版' : '计划已保存')
      await back()
    }
  })
}

// One way into the editor, from every place that shows a plan.
export async function editTemplate(container, state, template, all, back) {
  if (template.design) {
    const { editCourse } = await import('./designer.js')
    return editCourse(container, state, { t: template, all }, back)
  }
  const count = (await state.db.getAll('sessions')).filter((s) => s.templateId === template.id).length
  if (container.isConnected && !container.querySelector('.pe[open]')) editRows(container, state, template, count, back)
}
