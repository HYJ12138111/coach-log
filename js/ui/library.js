import { courseDemo, lessonSummary } from './move-preview.js'
import { openLesson } from './lesson.js'
import { setPreview } from './sets.js'
import { createTemplate, cleanRep } from '../lib/model.js'
import { parseQuickPlan, summarizeReps } from '../lib/quickgen.js'
import { esc, el } from './dom.js'
import { showView, toast, currentStudent } from './app.js'
import { renderStrength } from './strength.js'
import { icon, title } from './visual.js'

function editDialog(state, template, used) {
  const d = el(`<div class="dialog"><form class="card">
    <h2>编辑计划</h2>
    <label class="row">名称 <input id="tpl-name" class="grow" value="${esc(template.name)}" maxlength="30"></label>
    <label class="row">内容 <input id="tpl-reps" class="grow" value="${esc(summarizeReps(template.reps))}"></label>
    ${used ? '<p class="muted small">改组数、距离或间歇会生成新版，旧版移入已归档，之前的训练仍按原计划对比。只改名称会同步更新历史中的计划名。</p>' : ''}
    <div class="row">
      <button class="btn primary" type="submit">保存</button>
      <span class="grow"></span>
      <button class="btn ghost" type="button" data-action="cancel">取消</button>
    </div></form></div>`)
  d.addEventListener('click', (e) => { if (e.target.closest('[data-action="cancel"]') || e.target === d) d.remove() })
  d.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const name = d.querySelector('#tpl-name').value.trim()
    if (!name) { toast('名称不能为空'); return }
    const text = d.querySelector('#tpl-reps').value.trim()
    const now = new Date()
    let reps = template.reps
    const submit = d.querySelector('[type=submit]')
    if (submit.disabled) return
    submit.disabled = true
    try {
      if (text !== summarizeReps(template.reps)) reps = parseQuickPlan(text).map(cleanRep)
      const changed = JSON.stringify(reps) !== JSON.stringify(template.reps)
      const linked = changed && (used || (await state.db.getAll('sessions')).some(s=>s.templateId===template.id))
      if (linked) {
        const autoName=name===template.name&&name===summarizeReps(template.reps)
        const next = createTemplate(autoName?summarizeReps(reps):name, reps, now)
        if (template.courseSet) next.courseSet = template.courseSet
        await state.db.revise('templates', template,
          {...template, archived:true, supersededBy:next.id, updatedAt:now.toISOString()}, next)
        toast('已更新计划，原有记录保留在旧版')
      } else {
        await state.db.revise('templates', template, {...template, name, reps, updatedAt:now.toISOString()})
      }
    } catch (err) { submit.disabled = false; toast(err.message); return }
    d.remove()
    await showView('library')
  })
  document.body.appendChild(d)
}

function planHeading(label, courses) {
  return title(label, '跑步计划', `<div class="plan-switch" role="group" aria-label="跑步计划内容">
    <a class="designer-link" href="#design">${icon('calendar')} 设计训练</a>
    <button data-plan="mine" aria-pressed="${!courses}">我的计划</button>
    <button data-plan="courses" aria-pressed="${courses}">中长跑课程</button>
  </div>`)
}

export async function render(container, state, params = {}) {
  if(params.designer){
    const {mount}=await import('./designer.js')
    if(container.isConnected)await mount(container,state,params)
    return
  }
  const student = currentStudent()
  const technique = params.guide === 'technique'
  const courses = params.guide === 'courses'
  const tabs = el(`<div class="libtabs" role="group" aria-label="计划库">
    <button class="btn" aria-pressed="${!params.strength && !technique}">${icon('track')}跑步计划</button>
    <button class="btn" aria-pressed="${!!params.strength}">${icon('weight')}力量训练库</button>
    <button class="btn" aria-pressed="${technique}">${icon('person')}技术纠正</button>
  </div>`)
  const [runTab, strengthTab, techniqueTab] = tabs.querySelectorAll('button')
  runTab.onclick = () => showView('library')
  strengthTab.onclick = () => { if (!params.strength) showView('library', {strength:true}) }
  techniqueTab.onclick = () => { if (!technique) showView('library', {guide:'technique'}) }
  container.append(tabs)
  if (params.strength) return renderStrength(container, student?.id)

  container.addEventListener('click', e => {
    const choice = e.target.closest('[data-plan]')
    if (choice && choice.getAttribute('aria-pressed') !== 'true') {
      showView('library', choice.dataset.plan === 'courses' ? {guide:'courses'} : {})
    }
  })

  if (courses || technique) {
    const guide = el(`<section class="run-guide ${params.guide}"><p class="muted">正在加载…</p></section>`)
    container.append(guide)
    try {
      const page = await (courses ? import('./courses.js') : import('./technique.js'))
      if (!container.isConnected) return
      const heading = courses ? planHeading('RUNNING　 /　'+page.count+' 节课', true)
        : title('TECHNIQUE　 /　'+page.count+' 个练习', '技术纠正')
      guide.before(el(heading))
      page.mount(guide, state.unavailable ? null : (course) => showView('library', {course}), {student,db:state.db,open:params.pace})
    } catch (error) {
      console.error(error)
      guide.innerHTML = '<p class="card">训练内容暂时无法加载。<a href="start.html#'+ params.guide +'">检查更新</a></p>'
    }
    return
  }
  const allTemplates = await state.db.getAll('templates')
  const templates = allTemplates.filter(t=>!t.archived)
  const archived = allTemplates.filter(t=>t.archived)
  const sessions = await state.db.getAll('sessions')
  const mine = student ? sessions.filter((s) => s.studentId === student.id && s.status === 'done') : []
  const info = (id) => {
    const list = mine.filter((s) => s.templateId === id).map((s) => s.date).sort()
    return { count: list.length, last: list[list.length - 1] || '' }
  }
  templates.sort((a, b) => (info(b.id).last || b.createdAt).localeCompare(info(a.id).last || a.createdAt))

  const course = params.course
  container.insertAdjacentHTML('beforeend', `
    ${planHeading('RUNNING　 /　'+templates.length+' 份计划', false)}
    <section class="card new-plan">
      ${course ? `<div class="plan-draft"><strong>${esc(course.n)}</strong>
        <p>${esc(course.set)}</p>
        <small>填写本次实际组数和间歇，或将整节课记为一次完成。</small>
        <div class="row wrap"><button type="button" class="btn small" id="whole-course" aria-pressed="false">整课打卡</button>
        <button type="button" class="btn small ghost" data-plan="courses">返回课程</button></div></div>` : ''}
      <form class="row wrap" data-form="new-plan">
        <input id="new-plan-name" placeholder="新计划名称" maxlength="30">
        <input id="new-plan-reps" class="grow" placeholder="内容，如 400m×8 休90s">
        <button class="btn primary" type="submit">${icon('plus')} 新建计划</button>
      </form>
    </section>
    <div class="plan-search"><input id="plan-search" placeholder="搜索我的计划" aria-label="搜索我的计划" autocomplete="off" type="search">
      <a href="#pace" class="btn">${icon('timer')}配速计算</a>
      <button type="button" class="btn" data-ready-plans>${icon('calendar')}现成计划</button></div>
    <div class="plans">
      ${templates.map((t) => {
        const i = info(t.id)
        return `<article class="card plan-item" data-name="${esc(t.name.toLowerCase())}">
          <div class="row"><span class="disc">${icon('track')}</span><h3 class="grow">${esc(t.name)}</h3><b class="set-num">${t.reps.length} ${t.reps.some(r=>r.setNo)?'趟':'组'}</b></div>
          ${t.reps.some(r=>r.setNo)?'<details><summary>查看分组与间歇</summary>'+setPreview(t.reps)+'</details>'+courseDemo(t.reps):'<div class="summary">'+lessonSummary(t.reps)+'</div>'}
          ${t.courseSet ? `<div class="muted small">原课 · ${esc(t.courseSet)}</div>` : ''}
          <div class="muted small">${student ? esc(student.name)+' · '+(i.count ? `已练 ${i.count} 次 · 最近 ${i.last.slice(5)}` : '还没练过') : '添加学生后即可记录跑课'}</div>
          <div class="row wrap">
            <button class="btn primary small" type="button" data-library-start="${esc(t.id)}">${student?'调出开课':'添加学生'}</button>
            ${student?`<button class="btn small" data-lesson="${esc(t.id)}">教案</button>`:''}
            <button class="btn small" type="button" data-library-compare="${esc(t.id)}"${i.count ? '' : ' disabled'}>对比</button>
            <button class="btn small ghost" type="button" data-library-edit="${esc(t.id)}">编辑</button>
            <button class="btn small ghost" type="button" data-library-archive="${esc(t.id)}">删除</button>
          </div>
        </article>`
      }).join('') || '<div class="card plan-empty"><h3>还没有跑步计划</h3><p class="muted">可以在上方新建，也可以从中长跑课程里选一节来编排，或直接加入排好的多周计划。</p><button class="btn small primary" data-ready-plans>查看现成计划</button> <button class="btn small soft" data-plan="courses">浏览中长跑课程 '+icon('arrow')+'</button></div>'}
    </div><p class="empty" id="no-match" hidden>没有匹配的计划，请换个名称搜索。</p>
    ${archived.length?`<details class="card plan-archive"><summary>已归档 · 已删除计划（${archived.length}）</summary>
      ${archived.map(t=>`<div class="row"><div class="grow"><strong>${esc(t.name)}${t.supersededBy?' · 旧版':''}</strong>
        <p class="small muted">${esc(summarizeReps(t.reps))}</p></div>
        <button class="btn small" data-restore-plan="${esc(t.id)}">恢复计划</button></div>`).join('')}</details>`:''}`)

  const content = container.querySelector('#new-plan-reps')
  if (course) {
    container.querySelector('#new-plan-name').value = course.n
    const whole = container.querySelector('#whole-course')
    let draft = ''
    whole.onclick = () => {
      if (!content.readOnly) draft = content.value
      content.readOnly = !content.readOnly
      content.value = content.readOnly ? '整课打卡' : draft
      whole.setAttribute('aria-pressed', content.readOnly)
      whole.textContent = content.readOnly ? '改为分组记录' : '整课打卡'
    }
  }
  container.querySelector('#plan-search').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase()
    for (const item of container.querySelectorAll('.plan-item')) item.hidden = q !== '' && !item.dataset.name.includes(q)
    container.querySelector('#no-match').hidden = !templates.length || !!container.querySelector('.plan-item:not([hidden])')
  })

  container.querySelector('[data-form="new-plan"]').addEventListener('submit', async (e) => {
    e.preventDefault()
    try {
      const reps = parseQuickPlan(content.value)
      const t = createTemplate(container.querySelector('#new-plan-name').value || summarizeReps(reps), reps, new Date())
      if (course) t.courseSet = course.set
      await state.db.put('templates', t)
      toast(`已新建 ${t.name}`)
      await showView('library')
    } catch (err) { toast(err.message) }
  })

  container.addEventListener('click', async (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.readyPlans != null) return showView('library',{designer:true,ready:true})
    if (b.dataset.lesson) return openLesson(state,student,templates,b.dataset.lesson)
    if (b.dataset.restorePlan) {
      const old = archived.find(t=>t.id===b.dataset.restorePlan)
      try { await state.db.revise('templates',old,{...old,archived:false,updatedAt:new Date().toISOString()}) }
      catch(err){toast(err.message);return}
      return showView('library')
    }
    const t = templates.find((x) => x.id === (b.dataset.libraryStart || b.dataset.libraryCompare || b.dataset.libraryEdit || b.dataset.libraryArchive))
    if (!t) return
    if (b.dataset.libraryStart) {
      if (!student) {
        await showView('settings')
        document.querySelector('#new-student')?.focus()
        return
      }
      if (await state.db.activeSession(student.id)) { toast('请先完成或放弃当前这节课'); return showView('record') }
      return showView('record', { templateId: t.id })
    }
    if (b.dataset.libraryCompare) return showView('compare', { templateId: t.id })
    if (b.dataset.libraryEdit && t.design) return showView('library',{designer:true,edit:t.id})
    if (b.dataset.libraryEdit) return editDialog(state, t, sessions.some((s) => s.templateId === t.id))
    if (b.dataset.libraryArchive) {
      if (!confirm(`从计划库删除「${t.name}」？所有学生的训练记录都会保留，可在「已归档」恢复计划。`)) return
      try { await state.db.revise('templates',t,{ ...t, archived: true, updatedAt: new Date().toISOString() }) }
      catch(err){toast(err.message);return}
      return showView('library')
    }
  })
}
