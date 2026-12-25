import { applyLesson, lessonRows } from '../lib/adjust.js'
import { cleanRep, startSession } from '../lib/model.js'
import { openAdjust } from './adjust.js'
import { demoLink } from './move-preview.js'
import { build } from '../lib/designer.js'
import { esc, el, WEEKDAYS } from './dom.js'
import { icon } from './visual.js'
import { shortDate } from './plans.js'
import { refresh, showView, toast } from './app.js'
import { localDate, readable } from '../lib/time.js'
import { restText } from '../lib/sets.js'

const today = () => localDate(new Date())
export const assignment = (student,id) => {
  const plan=student.lessons?.[today()]
  return plan?.id===id ? plan : null
}

export function assignedSession(student,template,now){
  const session=startSession({student,template,now})
  if(!template)return session
  const plan=assignment(student,template.id)
  session.cue=plan?.cue||''
  return applyLesson(session,plan,now)
}

// Resolve intensity from the original design, including plans saved before live guidance.
export function withTargets(rows,template){
  if(!template?.design?.steps)return rows
  try {
    const plan=build(template.design).reps
    return rows.map((row,i)=>{
      const ref=plan[row.origin===undefined?i:row.origin]
      return row.change!=='removed'&&ref?.target&&ref.label===row.label&&ref.distanceM===row.distanceM?
        {...row,target:ref.target}:row
    })
  }catch{return rows}
}

// Collapse only identical adjacent work. The recovery after the last rep belongs to the transition.
export function outline(reps) {
  const rows=reps.filter(r=>r.change!=='removed')
  const steps=[]
  for(let i=0;i<rows.length;){
    const r=rows[i]
    let end=i
    while(end+1<rows.length){
      const next=rows[end+1]
      if(next.target!==r.target||next.label!==r.label||next.setNo!==r.setNo||next.exerciseType!==r.exerciseType||
        next.kind!==r.kind||rows[end].restSec!==r.restSec)break
      end++
    }
    const count=end-i+1, last=rows[end], after=rows[end+1]
    const gap=after&&last.restSec
    const group=r.setNo?'第 '+r.setNo+' 大组':r.exerciseType||''
    const meta=[group,r.target,count>1&&r.restSec?'组内休 '+restText(r.restSec):'',
      gap?(r.setNo&&after.setNo&&r.setNo!==after.setNo?'大组间歇 ':'换项前休 ')+restText(gap):''].filter(Boolean).join(' · ')
    const complete=rows.slice(i,end+1).filter(x=>x.done).length
    steps.push(`<li class="${complete===count?'finished':''}"><i>${complete===count?'✓':String(steps.length+1).padStart(2,'0')}</i>
      <div><b>${count>1?count+' × ':''}${demoLink(r,readable(r.label))||esc(readable(r.label))}</b>${meta?'<small>'+esc(meta)+'</small>':''}</div>
      ${complete?'<small>'+complete+'/'+count+'</small>':''}</li>`)
    i=end+1
  }
  return '<ol class="lesson-outline">'+steps.join('')+'</ol>'
}

// What a day really holds: the plan plus the changes made for that day only.
export function dayReps(student,template,date){
  const now=new Date()
  return applyLesson(startSession({student,template,now}),student.lessons?.[date],now).reps
    .filter(r=>r.change!=='removed').map(cleanRep)
}

const inDays=n=>{const d=new Date();d.setDate(d.getDate()+n);return localDate(d)}

export function openLesson(state,student,templates,id,date=today()) {
  const days=Array.from({length:7},(_,i)=>inDays(i))
  const d=el(`<dialog class="sheet arrange-sheet" aria-labelledby="arrange-title"><form novalidate>
    <header><h2 id="arrange-title">安排训练 <small>${esc(student.name)}</small></h2><button type="button" data-close aria-label="关闭">${icon('close')}</button></header>
    <div class="sheet-body">
      <div class="chips" role="group" aria-label="哪天练">
        ${days.map((day,i)=>`<button type="button" class="chip${student.lessons?.[day]?' has':''}" data-date="${day}">${i?i===1?'明天':'周'+WEEKDAYS[new Date(day+'T12:00').getDay()]:'今天'}<small>${shortDate(day)}</small></button>`).join('')}
        <label class="arrange-other">其他日期<input type="date" value="${esc(date)}"></label>
      </div>
      <label>练哪份计划<select>${templates.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
      <section><div class="lesson-preview"></div>
        <div class="row wrap"><button class="btn small" type="button" data-edit-lesson>${icon('note')} 只改这天的内容</button>
          <button class="btn small ghost" type="button" data-reset-lesson hidden>恢复原计划</button></div></section>
      <label>本次要求<textarea rows="2" placeholder="例如：前两趟控制节奏，最后一组提醒摆臂" maxlength="500"></textarea></label>
      <p class="muted lesson-info"></p>
    </div>
    <footer><p role="alert"></p><button type="button" class="btn ghost danger" data-unplan hidden>取消安排</button>
      <button class="btn grow" type="submit" data-save>保存安排</button><button class="btn primary grow" type="submit" name="start">${icon('play')} 保存并开始</button></footer>
  </form></dialog>`)
  const $=q=>d.querySelector(q)
  const dateField=$('input'), picker=$('select'), cue=$('textarea'), msg=$('[role=alert]')
  const drafts=new Map(),adjusted=new Map()
  function draftSession(){
    const now=new Date()
    return applyLesson(startSession({student,template:chosen(),now}),{rows:custom()},now)
  }
  const key=()=>dateField.value+'_'+picker.value
  const current=()=>student.lessons?.[dateField.value]
  const chosen=()=>templates.find(t=>t.id===picker.value)
  const custom=()=>adjusted.has(key())?adjusted.get(key()):current()?.id===picker.value?current().rows:null
  const named=plan=>templates.find(t=>t.id===plan.id)?.name||'已删除的计划'
  picker.value=id||current()?.id||templates[0].id
  cue.oninput=()=>drafts.set(key(),cue.value)
  function preview(){
    const plan=current()
    if(!chosen())picker.selectedIndex=0
    const t=chosen()
    const match=plan?.id===t.id, isToday=dateField.value===today()
    cue.value=drafts.get(key())??(match?plan.cue||'':'')
    const rows=custom()?draftSession().reps:t.reps
    for(const b of d.querySelectorAll('[data-date]'))b.setAttribute('aria-pressed',b.dataset.date===dateField.value)
    $('[data-reset-lesson]').hidden=!custom()
    $('.lesson-preview').innerHTML=`${t.design?.description?'<p>'+esc(t.design.description)+'</p>':''}
      ${outline(withTargets(rows,t))}${t.courseSet?'<details class="fold"><summary>原课要求与强度</summary><p>'+esc(t.courseSet)+'</p></details>':''}`
    $('[name=start]').hidden=!isToday
    $('[data-save]').classList.toggle('primary',!isToday)
    $('[data-unplan]').hidden=!match
    msg.textContent=''
    $('.lesson-info').textContent=adjusted.has(key())?'内容改好了，保存后只对这天生效。':plan&&!match?'这天原来安排的是「'+named(plan)+'」，保存后换成这份。':''
  }
  $('[data-edit-lesson]').onclick=()=>{
    const session=draftSession()
    openAdjust({session,rows:withTargets(session.reps,chosen()),before:true,accept:({next})=>{
      adjusted.set(key(),lessonRows(next))
      preview()
    }})
  }
  $('[data-reset-lesson]').onclick=()=>{adjusted.set(key(),null);preview()}
  dateField.onchange=()=>{if(current())picker.value=current().id;preview()}
  $('.chips').onclick=e=>{
    const day=e.target.closest('[data-date]')?.dataset.date
    if(day){dateField.value=day;dateField.onchange()}
  }
  picker.onchange=preview
  const abandon=()=>!busy&&(!adjusted.size&&!drafts.size||confirm('放弃还没保存的改动？'))
  d.oncancel=e=>{if(!abandon())e.preventDefault()}
  d.onclick=e=>{if(e.target===d&&abandon())d.close()}
  $('[data-close]').onclick=()=>{if(abandon())d.close()}
  let busy=false
  async function commit(start,remove=false){
    if(busy||!d.open)return
    const t=chosen(), date=dateField.value
    if(!date){msg.textContent='请先选日期。';return}
    if(start&&(date!==today()||await state.db.activeSession(student.id))){
      msg.textContent='有一节课还没下课。请先下课，或者只保存安排。'
      return
    }
    if(busy||!d.open)return
    if(remove&&!confirm('取消这天的安排？训练记录会保留。'))return
    if(!remove&&current()&&current().id!==t.id&&!confirm('这天已经安排了「'+named(current())+'」，换成「'+t.name+'」？'))return
    busy=true
    const lessons={...student.lessons}
    if(remove)delete lessons[date]
    else lessons[date]={id:t.id,cue:cue.value.trim(),...(custom()?{rows:custom()}:{})}
    try{
      await state.db.revise('students',student,{...student,lessons,updatedAt:new Date().toISOString()})
      await refresh()
      d.close()
      await showView('record',start?{templateId:t.id}:{day:date})
      if(!start)toast(remove?'已取消安排':'已安排到 '+(date===today()?'今天':shortDate(date)))
    }catch(e){busy=false;msg.textContent=e.message}
  }
  $('[data-unplan]').onclick=()=>commit(false,true)
  $('form').onsubmit=e=>{e.preventDefault();commit(e.submitter?.name==='start')}
  preview()
  d.onclose=()=>d.remove()
  document.querySelector('main').append(d)
  d.showModal()
}
