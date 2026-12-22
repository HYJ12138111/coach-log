import { applyLesson, lessonRows } from '../lib/adjust.js'
import { startSession } from '../lib/model.js'
import { openAdjust } from './adjust.js'
import { demoLink } from './move-preview.js'
import { build } from '../lib/designer.js'
import { esc, el } from './dom.js'
import { icon } from './visual.js'
import { refresh, showView, toast } from './app.js'
import { localDate, readable } from '../lib/time.js'
import { restText } from '../lib/sets.js'
import { editPlan, lineText } from '../lib/plan-edit.js'
import { latestPlan } from '../lib/follow.js'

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

// Sets stay sets, also when strength work follows the running.
const inWords=reps=>editPlan({reps}).tree.filter(n=>n.name!=='恢复结束').map(lineText).join(' ＋ ')

export function lessonCard(student,templates,mine,all=templates) {
  const plan=student.lessons?.[today()]
  const t=templates.find(x=>x.id===plan?.id)
  const done=t&&mine.some(s=>s.date===today()&&latestPlan(s.templateId,all)===t.id)
  const detail=t?(plan.cue||(Array.isArray(plan.rows)?inWords(plan.rows.filter(r=>r&&!r.skip)):t.design?.description)||inWords(t.reps)):
    plan?'原计划已归档，请重新选课。':templates.length?'选一份课表，写下今天的要求。':'从已有课程选课，或自己编排。'
  return `<section class="field-sky lesson-card" data-today="${today()}">
    <div class="field-date">${today().slice(5).replace('-',' / ')}　${esc(student.name)} · ${done?'今日已练':plan?.rows?'今日教案 · 已调整':'今日教案'}</div>
    <h1>${t?esc(t.name):'今天练什么？'}</h1>
    <p>${esc(readable(detail))}</p>
    <div class="row">
      ${t?`<button class="btn primary" data-start-template="${esc(t.id)}">${icon('play')} ${done?'再练一次':'开始训练'}</button>`:''}
      ${templates.length?`<button class="btn ${t?'':'primary'}" data-lesson="${esc(t?.id)}">${icon('record')} ${t?'看教案':'安排教案'}</button>`:''}
      ${!t?'<a class="btn '+(templates.length?'':'primary')+'" href="#courses">选一堂课 '+icon('arrow')+'</a>':''}
    </div></section>`
}

export function openLesson(state,student,templates,id,date=today()) {
  const d=el(`<dialog class="lesson-sheet" aria-label="训练教案"><form>
    <header class="row"><h2 class="grow">${esc(student.name)} · 训练教案</h2><button type="button" data-close aria-label="关闭">${icon('close')}</button></header>
    <div class="lesson-body">
      <label>上课日期<input type="date" required value="${esc(date)}"></label>
      <label>选用计划<select>${templates.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
      <div class="row lesson-tools">
        <button class="btn small" type="button" data-edit-lesson>${icon('note')} 调整训练内容</button>
        <button class="btn ghost small" type="button" data-reset-lesson hidden>恢复原计划</button>
      </div>
      <div class="lesson-preview"></div>
      <label>本次要求<textarea placeholder="例如，前两趟控制节奏，最后一组提醒摆臂" maxlength="500"></textarea></label>
      <small class="lesson-info"></small>
      <button type="button" data-unplan hidden>取消这天的安排</button>
    </div>
    <footer class="row"><button class="btn grow" type="submit">保存安排</button><button class="btn primary grow" type="submit" name="start">保存并开课</button></footer>
  </form></dialog>`)
  const $=q=>d.querySelector(q)
  const dateField=$('input'), picker=$('select'), cue=$('textarea')
  const drafts=new Map(),adjusted=new Map()
  function draftSession(){
    const now=new Date()
    return applyLesson(startSession({student,template:chosen(),now}),{rows:custom()},now)
  }
  const key=()=>dateField.value+'_'+picker.value
  const current=()=>student.lessons?.[dateField.value]
  const chosen=()=>templates.find(t=>t.id===picker.value)
  const custom=()=>adjusted.has(key())?adjusted.get(key()):current()?.id===picker.value?current().rows:null
  picker.value=id||current()?.id||templates[0].id
  cue.oninput=()=>drafts.set(key(),cue.value)
  function preview(){
    const plan=current()
    if(!chosen())picker.selectedIndex=0
    const t=chosen()
    const match=plan?.id===t.id
    cue.value=drafts.get(key())??(match?plan.cue||'':'')
    const rows=custom()?draftSession().reps:t.reps
    $('[data-reset-lesson]').hidden=!custom()
    $('.lesson-preview').innerHTML=`${t.design?.description?'<p>'+esc(t.design.description)+'</p>':''}
      ${outline(withTargets(rows,t))}${t.courseSet?'<details><summary>原课要求与强度</summary>'+esc(t.courseSet)+'</details>':''}`
    $('[name=start]').hidden=dateField.value!==today()
    $('[data-unplan]').hidden=!match
    $('.lesson-info').textContent=adjusted.has(key())?'已调整，点击下方保存后生效。':plan&&!match?'保存后将替换当天教案，训练记录保留。':'每天可安排一份教案，其他课程随时可加练。'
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
  picker.onchange=preview
  const abandon=()=>!adjusted.size||confirm('放弃尚未保存的教案调整？')
  d.oncancel=e=>{if(!abandon())e.preventDefault()}
  $('[data-close]').onclick=()=>{if(abandon())d.close()}
  let busy=false
  async function commit(start,remove=false){
    if(busy||!dateField.value||!d.open)return
    const t=chosen(), date=dateField.value
    if(start&&(date!==today()||await state.db.activeSession(student.id))){
      toast('请先结束当前训练，再开新课')
      $('.lesson-info').textContent='已有进行中的训练。请先完成，或只保存教案。'
      return
    }
    if(busy||!d.open)return
    if(remove&&!confirm('取消当天教案？已有训练记录会保留。'))return
    if(!remove&&current()&&current().id!==t.id&&!confirm('替换这天已有的教案？'))return
    busy=true
    const lessons={...student.lessons}
    if(remove)delete lessons[date]
    else lessons[date]={id:t.id,cue:cue.value.trim(),...(custom()?{rows:custom()}:{})}
    try{
      await state.db.revise('students',student,{...student,lessons,updatedAt:new Date().toISOString()})
      await refresh()
      d.close()
      await showView('record',start?{templateId:t.id}:{})
      if(!start)toast(remove?'已取消安排':date+' 教案已保存')
    }catch(e){busy=false;$('.lesson-info').textContent=e.message}
  }
  $('[data-unplan]').onclick=()=>commit(false,true)
  $('form').onsubmit=e=>{e.preventDefault();commit(e.submitter?.name==='start')}
  preview()
  d.onclose=()=>d.remove()
  document.querySelector('main').append(d)
  d.showModal()
}
