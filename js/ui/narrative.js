import { setHeading } from './sets.js'
import { bigRest } from '../lib/sets.js'
import { parseNarrative } from '../lib/narrative.js'
import { cleanRep, finishSession, startSession, createTemplate, addRep } from '../lib/model.js'
import { localDate, formatDuration, optionalTime } from '../lib/time.js'
import { summarizeReps } from '../lib/quickgen.js'
import { planBrief } from './plan-editor.js'
import { lane } from './lane.js'
import { esc, el } from './dom.js'
import { icon } from './visual.js'
import { shortDate } from './plans.js'
import { showView, state as app, toast } from './app.js'

const samples=[
  ['报成绩','3个400米，成绩65秒、66秒、67秒，间歇90秒、85秒，RPE 8，状态4星，备注最后一组腿酸。'],
  ['只写计划','4组400米，休息90秒，再跑2组200米，休息1分钟。'],
  ['分大组','8个300米，分两大组，每组4趟，组内休45秒，大组间休3分钟。']
]
const kept=r=>r.change!=='removed'
const sameWork=(a,b)=>a.length===b.length&&a.every((r,i)=>r.distanceM!=null?r.distanceM===b[i].distanceM:r.label===b[i].label)
const sameSets=(a,b)=>a.every((r,i)=>r.setNo===b[i].setNo)
const rating=(max,selected)=>'<option value="">未填</option>'+Array.from({length:max},(_,i)=>
  `<option value="${i+1}" ${selected===i+1?'selected':''}>${i+1}</option>`).join('')

// A result told while looking at a past day belongs to that day, unless the words name another one.
export function readTold(text,{date=null,existing=[],now=new Date()}={}){
  const real=()=>parseNarrative(text,{now,existing})
  if(!date)return real()
  const there=parseNarrative(text,{now:new Date(date+'T12:00'),existing})
  return there.date!==date||/今天|今日/.test(text.split(/备注|感受|感觉|体感/)[0])?real():there
}

function preview(result,templates,existing,session){
  const {rows,warnings}=result
  const linked=templates.filter(t=>!t.archived&&sameWork(rows,t.reps)&&sameSets(rows,t.reps))
  const n=rows.filter(r=>r.timeSec!=null).length
  const hasPlan=rows.some(r=>r.restSec)
  const defaultId=linked.find(t=>rows.every((r,i)=>!hasPlan||r.restSec===t.reps[i].restSec))?.id
  const rpe=session?.rpe??result.rpe, stars=session?.stars??result.stars
  const note=[session?.note,result.note].filter(Boolean).join(' ').slice(0,500)
  const table=rows.map((r,i)=>{
    const old=existing[i]
    const time=old?.timeSec??r.timeSec
    const gap=old?.actualRestSec??r.actualRestSec
    return `${setHeading(rows,i)}<div class="draft-row" data-row="${i}">
      <span><b>${i+1}</b> ${esc(old?.label||r.label)}${bigRest(rows,i)?'<small>大组间歇</small>':''}</span>
      <input class="draft-time" aria-label="第${i+1}组用时" value="${esc(formatDuration(time))}" placeholder="未填" maxlength="14">
      ${i===rows.length-1?'<small>末组</small>':`<input class="draft-gap" aria-label="第${i+1}组实际间歇" value="${esc(formatDuration(gap))}" placeholder="未填" maxlength="14">`}
    </div>`
  }).join('')
  return `${session?'':`<div class="tabs" role="group" aria-label="保存成什么"><button type="button" data-kind="done">练完的成绩</button><button type="button" data-kind="plan">只存成计划</button></div>`}
    <section class="draft-sum"><h3>${rows.length} ${rows.some(r=>r.setNo)?'趟':'组'}${n?` · 认出 ${n} 个用时`:''}</h3>${lane(rows)}${planBrief(rows.map(cleanRep),4)}</section>
    ${warnings.length?`<p class="draft-warning">${warnings.map(esc).join('<br>')}</p>`:''}
    <div class="draft-pair">
      <label class="done-only">哪天练的<input id="draft-date" type="date" max="${localDate(new Date())}" value="${esc(session?.date||result.date)}" ${session?'disabled':''}></label>
      <label class="done-only">整课用时<input id="draft-total" value="${esc(formatDuration(session?.elapsedSec??result.elapsedSec))}" placeholder="可不填" maxlength="14"></label>
      ${!session&&linked.length?`<label class="done-only draft-wide">归到哪份计划<select id="draft-link">
        ${linked.map(t=>`<option value="${esc(t.id)}" ${defaultId===t.id?'selected':''}>${esc(t.name)} · ${esc(summarizeReps(t.reps))}</option>`).join('')}
        <option value="" ${defaultId?'':'selected'}>新建一份计划</option></select></label>`:''}
      <label id="draft-new" class="draft-wide">计划名称<input id="draft-name" maxlength="80" value="${esc(summarizeReps(rows))}"></label>
    </div>
    <section class="done-only">
      ${existing.length?'<p class="muted">课里已填的用时和间歇优先保留，可以在这里改。</p>':''}
      <div class="draft-row draft-labels"><span>第几组</span><span>用时</span><span>间歇</span></div>
      ${table}
    </section>
    <details class="fold done-only" ${rpe||stars||note?'open':''}><summary>RPE、状态、备注</summary>
      <div class="draft-pair">
        <label>强度 RPE<select id="draft-rpe">${rating(10,rpe)}</select></label>
        <label>状态（星）<select id="draft-stars">${rating(5,stars)}</select></label>
        <label class="draft-wide">备注<textarea id="draft-note" rows="2" maxlength="500">${esc(note)}</textarea></label>
      </div></details>`
}

/* text: read right away. date: the past day being looked at. session + onFill: fill the lesson in progress instead. */
export function openNarrative({state,student,templates=[],session=null,text='',date=null,onFill}){
  if(document.querySelector('#narrative'))return
  const existing=session?.reps.filter(kept)||[]
  const shown=existing.length?[['报成绩','成绩'+existing.map((_,i)=>(65+i%3)+'秒').join('、')+'，间歇90秒，RPE 8']]:session?samples.slice(0,1):samples
  const d=el(`<dialog id="narrative" class="sheet" aria-labelledby="draft-title">
    <form novalidate>
      <header><h2 id="draft-title">${session?'文字录入':'补录训练'} <small></small></h2>
        <button type="button" id="draft-cancel" aria-label="关闭">${icon('close')}</button></header>
      <div class="sheet-body">
        <section>
          <textarea id="draft-text" aria-label="练了什么" maxlength="3000" rows="3" ${text?'':'autofocus'} placeholder="例如：${esc(existing.length?'65、66、67秒，间歇90秒、85秒，RPE 8':'3个400米，65、66、67秒，间歇90秒，备注最后一组腿酸')}"></textarea>
          <div class="draft-act"><details class="fold"><summary>怎么写</summary>
              ${shown.map(([name,line],i)=>`<button type="button" data-sample="${i}"><b>${name}</b>${esc(line)}</button>`).join('')}
              <p class="muted">${existing.length?'按组次顺序报成绩就行。':'几段训练就分段写距离、组数、成绩和间歇。'}最后写「备注」可以留下感受。</p></details>
            <button type="button" class="btn primary" id="draft-parse">识别</button></div>
          <p role="alert"></p>
        </section>
        <section id="draft-preview" hidden></section>
      </div>
      <footer hidden><button type="submit" class="btn primary grow" hidden>保存成绩</button></footer>
    </form></dialog>`)
  const $=s=>d.querySelector(s)
  const input=$('#draft-text'),panel=$('#draft-preview'),submit=$('[type=submit]'),msg=$('[role=alert]')
  let result,read='',kind='done',busy=false,edited=false
  const planMode=()=>!session&&kind==='plan'
  // What went wrong is said next to the button that was pressed.
  function reveal(on){
    panel.hidden=submit.hidden=$('footer').hidden=!on
    $('#draft-parse').hidden=on
    on?$('footer').prepend(msg):$('.draft-act').before(msg)
    $('h2 small').textContent=student.name+(date&&!on?' · '+shortDate(date):'')
  }
  function sync(){
    for(const b of d.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',b.dataset.kind===kind)
    for(const node of d.querySelectorAll('.done-only'))node.hidden=planMode()
    $('#draft-new').hidden=!!session||(!planMode()&&!!$('#draft-link')?.value)
    submit.textContent=session?'填入当前课':planMode()?'保存计划':'保存成绩'
  }
  function parse(){
    msg.textContent=''
    if(edited&&!confirm('重新识别会换掉下面改过的内容，继续吗？')){input.value=read;return reveal(true)}
    reveal(false)
    try{
      result=readTold(input.value,{date,existing})
      if(existing.length&&!sameWork(existing,result.rows))throw Error('距离或组数与当前课不同。请核对原文，或只写各组用时和间歇。')
      if(existing.length){
        if(result.rows.some(r=>r.setNo)&&!sameSets(existing,result.rows))throw Error('大组划分与当前课不同，请核对分组或另存新计划。')
        result.rows.forEach((r,i)=>{r.setNo=existing[i].setNo;r.restSec=existing[i].restSec})
      }
      panel.innerHTML=preview(result,templates,existing,session)
      read=input.value
      kind=result.planOnly&&!date?'plan':'done'
      edited=false
      reveal(true)
      sync()
      panel.scrollIntoView({block:'start'})
    }catch(err){msg.textContent=err.message}
  }
  const abandon=()=>!busy&&(!edited&&input.value.trim()===text.trim()||confirm('放弃刚才写的内容？'))
  input.oninput=()=>{reveal(result&&input.value===read);msg.textContent=''}
  panel.oninput=()=>{edited=true;msg.textContent=''}
  panel.onchange=e=>{if(e.target.matches('#draft-link'))sync()}
  $('#draft-parse').onclick=parse
  d.onclick=e=>{
    const b=e.target.closest('button')
    if(b?.dataset.kind){kind=b.dataset.kind;msg.textContent='';sync()}
    if(b?.dataset.sample&&(!input.value.trim()||confirm('用示例替换当前文字？'))){
      input.value=shown[b.dataset.sample][1]
      parse()
    }
  }
  d.oncancel=e=>{if(!abandon())e.preventDefault()}
  d.onclose=()=>d.remove()
  $('#draft-cancel').onclick=()=>{if(abandon())d.close()}
  $('form').onsubmit=async e=>{
    e.preventDefault()
    if(busy||submit.hidden||panel.hidden)return
    busy=submit.disabled=true
    msg.textContent=''
    try{
      const now=new Date()
      const linked=templates.find(t=>t.id===$('#draft-link')?.value)
      const template=session?null:!planMode()&&linked?linked:createTemplate($('#draft-name').value,result.rows,now)
      if(planMode()){
        if(!result.planOnly&&!confirm('只保存计划内容，不保存这次成绩和实际间歇，继续吗？'))return
        await state.db.put('templates',{...template,courseSet:input.value.trim()})
        d.close()
        await showView(app.view,app.params)
        toast('计划已保存')
        return
      }
      const day=$('#draft-date').value
      if(!day)throw Error('请核对训练日期。')
      if(!session&&day>localDate(now))throw Error('训练日期在今天之后，请核对。')
      const value=(field,label,zero=false)=>{
        if(!field)return null
        try{return optionalTime(field.value,label,zero)}
        catch(err){field.closest('details')?.setAttribute('open','');field.focus();throw err}
      }
      let s=session||startSession({student,template,now})
      if(session&&!existing.length)result.rows.forEach(r=>{s=addRep(s,r,s.reps.length,now)})
      const start=new Date(now)
      if(!session){
        const [y,m,n]=day.split('-').map(Number)
        start.setFullYear(y,m-1,n)
        if(localDate(start)!==day)throw Error('请核对训练日期。')
        s={...s,date:day,startedAt:start.toISOString()}
      }
      let index=0
      const reps=s.reps.map(r=>{
        if(!kept(r))return r
        const box=$('[data-row="'+index+'"]')
        index++
        const timeSec=value(box.querySelector('.draft-time'),'第'+index+'组用时')
        const actualRestSec=value(box.querySelector('.draft-gap'),'第'+index+'组间歇',true)
        return {...r,timeSec,actualRestSec,done:timeSec!=null||(r.kind==='check'&&r.done)}
      })
      const fields={rpe:Number($('#draft-rpe').value)||null,stars:Number($('#draft-stars').value)||null,note:$('#draft-note').value}
      s={...s,...fields,reps,elapsedSec:value($('#draft-total'),'整课用时'),updatedAt:now.toISOString()}
      if(session){
        await state.db.revise('sessions',session,s)
        d.close()
        onFill(s)
        toast('已填入当前课')
        return
      }
      if(!s.elapsedSec&&!reps.some(r=>r.timeSec!=null)&&!confirm('还没有用时，仍保存为已完成的训练？'))return
      await state.db.addCompleted(finishSession(s,fields,now),linked?null:template)
      d.close()
      await showView('record',{day})
      toast('已保存到 '+(day===localDate(now)?'今天':shortDate(day)))
    }catch(err){msg.textContent=err.message||'保存失败，请重试。'}
    finally{busy=submit.disabled=false}
  }
  reveal(false)
  document.body.appendChild(d)
  d.showModal()
  if(text){input.value=text;parse()}
}
