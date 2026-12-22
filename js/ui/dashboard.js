import { bindHistory, editButton } from './history.js'
import { lessonCard, openLesson } from './lesson.js'
import { localDate, localTime, formatDuration } from '../lib/time.js'
import { summarizeReps } from '../lib/quickgen.js'
import { latestPlan } from '../lib/follow.js'
import { planBrief } from './plan-editor.js'
import { esc } from './dom.js'
import { icon } from './visual.js'
import { showView, toast } from './app.js'

const offset = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate()+n, 12)
const short = date => (date.getMonth()+1)+'/'+date.getDate()
const km = meters => Number((meters/1000).toFixed(3))
const completed = s => s.reps.filter(r => r.done && r.change !== 'removed')
const meters = reps => reps.reduce((n,r) => n + (Number(r.distanceM)||0), 0)

export function dashboard(state, student, mine, templates, all = templates) {
  const today = new Date()
  const monday = offset(today, -((today.getDay()+6)%7))
  const names = new Map(all.map(t=>[t.id,t.name]))
  const key = 'coach-log:pins:'+student.id
  let pins = new Set()
  try { pins = new Set((JSON.parse(localStorage.getItem(key)) || []).map(id=>latestPlan(id,all))) } catch {}
  let week = 0, selected = null, onlyPins = false
  if(state.params.day&&mine.some(s=>s.date===state.params.day)){
    selected=state.params.day
    week=Math.floor(Math.round((new Date(selected+'T12:00:00')-monday)/86400000)/7)
  }
  const days = new Map()
  for (const s of mine.sort((a,b)=>String(b.startedAt).localeCompare(String(a.startedAt)))) {
    if (!days.has(s.date)) days.set(s.date, [])
    days.get(s.date).push(s)
  }

  function renderWeek(root) {
    const dates = Array.from({length:7}, (_,i)=>offset(monday,week*7+i))
    const sessions = dates.flatMap(date=>days.get(localDate(date))||[])
    const rows = sessions.flatMap(completed)
    const detail = days.get(selected)||[]
    root.innerHTML = `
      <div class="week-head">
        <div class="field-date">${week===0?'本周':'训练周'}　${short(dates[0])} – ${short(dates[6])}</div>
        <div class="field-stats">
          <span><b>${km(meters(rows))}</b> km</span>
          <span><b>${sessions.length}</b> 堂课</span>
          <span><b>${rows.filter(r=>r.exerciseType).length}</b> 组体能</span>
        </div>
        <div class="week-toggle">
          <button data-week="-1" aria-label="上一周">${icon('chevron')}</button>
          <button data-week="0" ${week===0?'disabled':''}>本周</button>
          <button data-week="1" aria-label="下一周">${icon('chevron')}</button>
        </div>
      </div>
      <div class="field-days">${dates.map((date,i)=>{
        const d = localDate(date), n = days.get(d)?.length||0
        return `<button data-day="${d}" aria-pressed="${selected===d}" aria-label="${d}，${student.lessons?.[d]?'有教案，':''}已完成 ${n} 堂课" ${d===localDate(today)?'aria-current="date"':''}>
          <span>${'一二三四五六日'[i]}</span><b>${date.getDate()}</b><i class="${n?'trained':student.lessons?.[d]?'planned':''}"></i></button>`
      }).join('')}</div>
      ${selected?`<div class="day-detail">
        ${templates.length?`<button data-lesson="" data-date="${selected}">${icon('calendar')} <span class="grow">${esc(names.get(student.lessons?.[selected]?.id)||'安排这天的教案')}</span>${icon('chevron')}</button>`:''}
        ${detail.map(s=>{
          const reps=completed(s)
          const times=reps.filter(r=>r.timeSec!=null).map(r=>formatDuration(r.timeSec))
          return `<div class="day-review"><button data-review="${esc(s.id)}"><span class="grow"><strong>${esc(names.get(s.templateId)||s.blankTitle||'训练课')}</strong>
            <small>${localTime(new Date(s.startedAt))} · ${meters(reps)?km(meters(reps))+' km · ':''}${reps.length} 组完成${times.length?' · '+times.slice(0,3).join(' / ')+(times.length>3?' …':''):''}</small></span>
            ${s.templateId?'对比':'历史'} ${icon('chevron')}</button>${editButton(s,'编辑')}</div>`
        }).join('')||'<small>当天还没有完成的训练</small>'}
      </div>`:''}`
  }

  function renderPlans(root) {
    const query=root.querySelector('#field-search')?.value.trim().toLowerCase()||''
    const matches=templates.filter(t=>(!onlyPins||pins.has(t.id)) &&
      (!query||(t.name+' '+summarizeReps(t.reps)+' '+t.reps.map(r=>r.label).join(' ')).toLowerCase().includes(query)))
      .sort((a,b)=>Number(pins.has(b.id))-Number(pins.has(a.id)))
    root.querySelector('.list').innerHTML=matches.map(t=>{
      const last=mine.find(s=>s.templateId===t.id), old=last?null:mine.find(s=>latestPlan(s.templateId,all)===t.id)
      return `<li>
        <button data-start-template="${esc(t.id)}">
          <span class="disc">${icon(t.reps.some(r=>r.exerciseType)?'weight':'track')}</span><span><strong>${esc(t.name)}</strong>
          ${planBrief(t.reps)}${last||old?'<small>'+(last?'上次 ':'新版还没练过 · 旧版最近 ')+esc((last||old).date.slice(5))+'</small>':''}</span>${icon('chevron')}
        </button>
        <button class="lesson-mini" data-edit-plan="${esc(t.id)}">编辑</button>
        <button class="lesson-mini" data-lesson="${esc(t.id)}">教案</button>
        <button class="field-pin" data-pin="${esc(t.id)}" aria-label="收藏 ${esc(t.name)}" aria-pressed="${pins.has(t.id)}">${icon('heart')}</button>
      </li>`
    }).join('') || `<li class="field-empty">${!templates.length?'完成第一堂课后，课表会出现在这里。':query?'没有匹配的课表，试试距离或动作名。':'点课表旁的爱心，收藏常练的课。'}</li>`
  }

  function mount(container) {
    const calendar=container.querySelector('.field-calendar')
    const plans=container.querySelector('.recent')
    bindHistory(container,state,mine,new Map(all.map(t=>[t.id,t])))
    renderWeek(calendar)
    renderPlans(plans)
    container.addEventListener('click',e=>{
      const b=e.target.closest('[data-lesson]')
      if(b)openLesson(state,student,templates,b.dataset.lesson,b.dataset.date)
    })
    calendar.addEventListener('click',e=>{
      const b=e.target.closest('button')
      if(!b||b.hasAttribute('data-lesson')||b.hasAttribute('data-correct'))return
      const {week:delta,day,review}=b.dataset
      if(review){
        const s=mine.find(s=>s.id===review)
        return s.templateId?showView('compare',{templateId:s.templateId,sessionId:s.id}):showView('overview',{history:true})
      }
      if(day)selected=selected===day?null:day
      if(delta!=null){week=delta==='0'?0:week+Number(delta);selected=null}
      renderWeek(calendar)
      calendar.querySelector(day?'[data-day="'+day+'"]':'[data-week="'+delta+'"]:enabled')?.focus({preventScroll:true})
    })
    plans.querySelector('#field-search')?.addEventListener('input',()=>renderPlans(plans))
    plans.addEventListener('click',async e=>{
      const edit=e.target.closest('[data-edit-plan]')
      if(edit){
        const {editTemplate}=await import('./library.js')
        if(container.isConnected)await editTemplate(container,state,templates.find(t=>t.id===edit.dataset.editPlan),templates,()=>showView('record'))
        return
      }
      const b=e.target.closest('[data-pin],[data-pins]')
      if(!b)return
      const id=b.dataset.pin
      if(id){
        pins.has(id)?pins.delete(id):pins.add(id)
        try{ localStorage.setItem(key,JSON.stringify([...pins])) }catch{toast('收藏仅本次有效')}
      }else{
        onlyPins=!onlyPins
        b.setAttribute('aria-pressed',String(onlyPins))
      }
      renderPlans(plans)
    })
  }
  const html=`<section class="hero field-home">
    ${lessonCard(student,templates,mine,all)}
    <div class="field-calendar"></div>
    <div class="field-launch">
      <button data-action="blank-start">${icon('plus')}空白开课</button>
      <button data-action="narrative">${icon('note')}文字录入</button>
      <a href="#design">${icon('calendar')}设计训练</a>
      <button data-physical="0">${icon('person')}身体练习</button>
      <button data-physical="1">${icon('weight')}力量训练</button>
      <button data-action="strength">${icon('play')}3D 跟练</button>
    </div>
  </section>`
  const recent=`<section class="card recent">
    <div class="row"><h2 class="grow">常用计划</h2><button class="btn ghost small" data-action="plans">计划库 ${icon('arrow')}</button></div>
    ${templates.length?`<div class="row field-tools"><input type="search" id="field-search" class="grow" aria-label="搜索计划" placeholder="计划名、距离或动作"><button data-pins aria-pressed="false">${icon('heart')} 收藏</button></div>`:''}
    <ul class="list"></ul>
    <button class="field-history" data-action="history">${icon('calendar')} 训练历史 ${icon('arrow')}</button>
  </section>`
  return {html,recent,mount}
}
