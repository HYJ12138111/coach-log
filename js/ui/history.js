import { addRep, editRep, removeRep, restoreRep, updateRepResult, cleanRep, saveAsNewTemplate } from '../lib/model.js'
import { formatDuration, readable, optionalTime, localTime, localDate } from '../lib/time.js'
import { summarizeReps, parseDistance } from '../lib/quickgen.js'
import { el, esc } from './dom.js'
import { icon } from './visual.js'
import { showView, toast } from './app.js'

import { lapFields, lapResult } from './laps.js'
import { isRun } from '../lib/splits.js'

export function planTitle(t) {
  if (!t) return '未关联计划'
  return t.name + (t.supersededBy ? ' · 旧版 ' + summarizeReps(t.reps) : t.archived ? ' · 已归档' : '')
}

const kept = r => r.change !== 'removed'
const count = s => s.reps.filter(kept).length
const dateTime = s => esc(s.date) + '　' + localTime(new Date(s.startedAt))
export const editButton = (s,label='编辑') =>
  `<button class="btn small" data-correct="${esc(s.id)}">${icon('note')}${label}</button>`

export function journal(all,templates,trash) {
  const rows = all.filter(s=>s.status==='done'||s.status==='deleted').sort((a,b)=>b.startedAt.localeCompare(a.startedAt))
  const deleted = rows.filter(s=>s.status==='deleted')
  const list = rows.filter(s=>s.status===(trash?'deleted':'done'))
  return `<section class="card journal" id="journal">
    <div class="row wrap"><h2 class="grow">${trash?'回收站':'训练历史'} <small>${list.length} 节</small></h2>
      <button class="btn small ghost" data-trash="${trash?'0':'1'}">${trash?'返回历史':'回收站（'+deleted.length+'）'}</button></div>
    ${trash?'<p class="muted small">已删除的课不参与统计。恢复后会回到原来的日期和计划。</p>':''}
    ${list.length?`<input type="search" id="journal-filter" placeholder="搜索计划、日期或备注" aria-label="搜索训练历史">
      <ul class="list">${list.map(s=>{
        const name=planTitle(templates.get(s.templateId))
        return `<li class="row" data-match="${esc([name,s.date,s.note,summarizeReps(s.reps.filter(kept))].join(' ').toLowerCase())}">
          <div class="grow"><small>${dateTime(s)} · ${count(s)} 组</small><h3>${esc(name)}</h3>
            <p class="muted small">${esc(s.note||readable(summarizeReps(s.reps.filter(kept))))}</p></div>
          ${trash?`<button class="btn small" data-restore="${esc(s.id)}">恢复</button>`:`<div class="journal-actions">${s.templateId&&s.reps.some(isRun)?`<button class="btn small" data-inspect="${esc(s.id)}">分段对比</button>`:''}${editButton(s)}
            <button class="btn ghost small danger" data-trash-session="${esc(s.id)}">删除</button></div>`}
        </li>`
      }).join('')}</ul><button class="btn small" id="more-history" hidden>显示更多训练</button><p id="journal-none" hidden>没有匹配的训练。</p>`:
      `<p class="muted">${trash?'回收站为空。':'还没有完成的训练。'}</p>`}
  </section>`
}

async function changeStatus(state,s,name,restore=false) {
  if (!restore && !confirm(`删除 ${s.date} 的「${name}」？只移除这一节，可在「总览 → 回收站」恢复。`)) return false
  const updatedAt=new Date().toISOString()
  await state.db.revise('sessions',s,{...s,status:restore?'done':'deleted',updatedAt})
  return true
}

export function bindHistory(container,state,all,templates) {
  const filter=container.querySelector('#journal-filter')
  if(filter){
    const more=container.querySelector('#more-history')
    let limit=5
    function filterRows(){
      const key=filter.value.trim().toLowerCase()
      let matches=0
      for(const row of container.querySelectorAll('#journal [data-match]'))row.hidden=!row.dataset.match.includes(key)||++matches>limit
      container.querySelector('#journal-none').hidden=matches>0
      more.hidden=matches<=limit
    }
    more.onclick=()=>{limit+=15;filterRows()}
    filter.oninput=()=>{limit=5;filterRows()}
    filterRows()
  }
  container.addEventListener('click',async e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.hasAttribute('data-trash'))return showView('overview',{trash:b.dataset.trash==='1',history:true})
    const id=b.dataset.correct||b.dataset.trashSession||b.dataset.restore||b.dataset.inspect
    if(!id)return
    const s=all.find(x=>x.id===id)
    if(!s)return
    const name=planTitle(templates.get(s.templateId))
    if(b.dataset.inspect)return showView('compare',{templateId:s.templateId,sessionId:s.id})
    if(b.dataset.correct)return editor(container,state,s,name)
    try {
      if(await changeStatus(state,s,name,!!b.dataset.restore)){
        await showView('overview',{history:true})
        toast(b.dataset.restore?'训练已恢复':'已移入回收站，可随时恢复')
      }
    }catch(err){toast(err.message)}
  })
}

const options=(n,v)=>'<option value="">未评</option>'+Array.from({length:n},(_,i)=>
  `<option value="${i+1}" ${i+1===v?'selected':''}>${i+1}</option>`).join('')

function repFields(r,i) {
  const box=el(`<article class="past-rep">
    <div class="row"><b class="grow">${r.setNo?`第 ${esc(r.setNo)} 大组 · 第 ${i+1} 趟`:`第 ${i+1} 组`}</b>
      <button type="button" class="btn ghost small" data-skip></button></div>
    <div class="past-fields">
      <div class="past-grid result-fields">
        <label>实际用时<input name="time" value="${esc(formatDuration(r.timeSec))}" placeholder="分:秒或秒" maxlength="14"></label>
        <label>实际间歇<input name="actualRest" value="${esc(formatDuration(r.actualRestSec))}" placeholder="计划 ${esc(r.restSec)} 秒" maxlength="14"></label>
        <label>即刻心率<input name="hrEnd" value="${esc(r.hrEnd)}" inputmode="numeric" maxlength="3"></label>
        <label>休息末心率<input name="hrRecover" value="${esc(r.hrRecover)}" inputmode="numeric" maxlength="3"></label>
      </div>
      <label class="row check-result"><input type="checkbox" name="done" ${r.done?'checked':''}> 已完成</label>
      <details ${r.note?'open':''}><summary>${esc(readable(r.label))} · 休 ${esc(r.restSec)} 秒（计划）· 编辑组内容和备注</summary>
        <div class="past-grid">
          <label>内容<input name="label" value="${esc(r.label)}" maxlength="60"></label>
          <label>距离（米）<input name="distance" value="${esc(r.distanceM)}" inputmode="numeric"></label>
          <label>计划休息（秒）<input name="rest" value="${esc(r.restSec)}" inputmode="numeric"></label>
        </div>
        <div class="past-grid pair"><label>记录方式<select name="kind"><option value="timed">计时</option><option value="check">只记完成</option></select></label>
          <label>组备注<input name="note" value="${esc(r.note)}" maxlength="60"></label></div>
      </details>
      ${lapFields(r)}
    </div></article>`)
  const field=k=>box.querySelector('[name='+k+']')
  field('kind').value=r.kind
  function sync(){
    const check=field('kind').value==='check'
    box.querySelector('.check-result').hidden=!check
    box.querySelector('.past-fields').hidden=box.dataset.skipped==='1'
    box.querySelector('[data-skip]').textContent=box.dataset.skipped==='1'?'恢复这组':'移除这组'
  }
  box.dataset.skipped=kept(r)?'0':'1'
  box.querySelector('[data-skip]').onclick=()=>{box.dataset.skipped=box.dataset.skipped==='1'?'0':'1';sync();syncGaps(box.parentElement)}
  field('kind').onchange=sync
  field('label').oninput=()=>{
    const distance=parseDistance(field('label').value)
    if(distance)field('distance').value=distance.distanceM
  }
  field('distance').oninput=()=>{
    if(parseDistance(field('label').value)&&field('distance').value)field('label').value=field('distance').value+'m'
  }
  box.oninput=()=>{box.querySelector('summary').textContent=field('label').value+' · 休 '+field('rest').value+' 秒 · 编辑组内容和备注'}
  sync()
  return box
}

function syncGaps(list) {
  const last=[...list.children].filter(box=>box.dataset.skipped==='0').at(-1)
  for(const box of list.children){
    const input=box.querySelector('[name=actualRest]')
    input.disabled=box===last
    if(!input.dataset.hint)input.dataset.savedValue=input.value
    if(input.disabled&&input.value){input.dataset.savedValue=input.value;input.value=''}
    if(!input.disabled&&input.dataset.wasLast==='1')input.value=input.dataset.savedValue||''
    input.dataset.wasLast=input.disabled?'1':'0'
    if(!input.dataset.hint)input.dataset.hint=input.placeholder
    input.placeholder=input.disabled?'末组无间歇':input.dataset.hint
  }
}

function readRep(s,box,i,now) {
  const field=k=>box.querySelector('[name='+k+']')
  const value=k=>field(k).value.trim()
  const fail=(key,msg)=>{
    box.querySelector('details').open=true
    field(key).focus()
    throw new Error('第 '+(i+1)+' 组'+msg)
  }
  const kind=value('kind'),label=value('label')
  const distanceM=value('distance')?Number(value('distance')):null
  const restSec=Number(value('rest'))
  if(!label)fail('label','请填写内容')
  if(distanceM!=null&&!(Number.isFinite(distanceM)&&distanceM>0))fail('distance','距离应为正数')
  if(!Number.isSafeInteger(restSec)||restSec<0)fail('rest','休息时间应为非负整数')
  let timeSec,actualRestSec
  try {timeSec=optionalTime(value('time'),'用时')}catch(err){fail('time',err.message)}
  try {actualRestSec=field('actualRest').disabled?null:optionalTime(value('actualRest'),'间歇',true)}catch(err){fail('actualRest',err.message)}
  function heart(key){
    if(!value(key))return null
    const v=Number(value(key))
    if(!Number.isInteger(v)||v<30||v>240)fail(key,'心率请填 30–240 的整数')
    return v
  }
  if(!kept(s.reps[i]))s=restoreRep(s,i,now)
  s=editRep(s,i,{kind,label,distanceM,restSec},now)
  const result=lapResult(box,s.reps[i],timeSec)
  return updateRepResult(s,i,{...result,actualRestSec,done:kind==='check'?field('done').checked:result.timeSec!==null,
    hrEnd:heart('hrEnd'),hrRecover:heart('hrRecover'),note:value('note')},now)
}

function editor(container,state,original,name) {
  if (container.querySelector('.correction[open]'))return
  const students=state.students.filter(s=>!s.archived||s.id===original.studentId)
  const dialog=el(`<dialog class="correction" aria-labelledby="correct-title">
    <form novalidate>
      <header><div class="row"><h2 class="grow" id="correct-title">编辑训练记录</h2><button type="button" class="btn ghost small" data-cancel>取消</button></div>
        <p>${esc(name)} · 仅修改本次</p></header>
      <div class="correction-body">
        <div class="past-grid pair">
          <label>训练日期<input type="date" id="past-date" value="${esc(original.date)}"></label>
          <label>学生<select id="past-student">${students.map(s=>`<option value="${esc(s.id)}" ${s.id===original.studentId?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>
        </div>
        <label>整课用时（含间歇，可选）<input id="past-total" value="${esc(formatDuration(original.elapsedSec))}" placeholder="留空时按完整分组和间歇合计" maxlength="14"></label>
        <div id="past-reps"></div>
        <button type="button" class="btn small" data-add>${icon('plus')} 加一组</button>
        <p class="small muted">改动距离、间歇或组数后，原计划保持不变。原计划的均时只统计符合计划的计时组。</p>
        <div class="past-grid pair">
          <label>训练强度 RPE<select id="past-rpe">${options(10,original.rpe)}</select></label>
          <label>状态（1–5 星）<select id="past-stars">${options(5,original.stars)}</select></label>
        </div>
        <label>本课备注<textarea id="past-note" maxlength="500">${esc(original.note)}</textarea></label>
        <label class="row"><input type="checkbox" id="past-fork"> 将本次训练归入新计划，单独对比</label>
        <label hidden id="fork-label">新计划名称<input id="past-plan" maxlength="40" placeholder="输入新计划名"></label>
      </div>
      <footer><div role="alert"></div><div class="row">
        <button type="button" class="btn ghost danger" data-remove>删除本课</button>
        <span class="grow"></span><button type="submit" class="btn primary">保存修改</button>
      </div></footer>
    </form></dialog>`)
  const $=sel=>dialog.querySelector(sel)
  const list=$('#past-reps')
  let draft=original,dirty=false,busy=false
  original.reps.forEach((r,i)=>list.append(repFields(r,i)))
  syncGaps(list)
  dialog.oninput=()=>{dirty=true}
  dialog.onclick=e=>{if(e.target.closest('[data-skip]'))dirty=true}
  dialog.onclose=()=>dialog.remove()
  dialog.oncancel=e=>{
    if(busy||dirty&&!confirm('放弃这次未保存的修改？'))e.preventDefault()
  }
  $('[data-cancel]').onclick=()=>{
    if(!busy&&(!dirty||confirm('放弃这次未保存的修改？')))dialog.close()
  }
  $('#past-fork').onchange=()=>{$('#fork-label').hidden=!$('#past-fork').checked}
  $('[data-add]').onclick=()=>{
    const base=draft.reps.filter(kept).at(-1)||{label:'400m',distanceM:400,restSec:90}
    const i=draft.reps.length
    draft=addRep(draft,cleanRep(base),i,new Date())
    const box=repFields(draft.reps[i],i)
    list.append(box)
    syncGaps(list)
    box.scrollIntoView({block:'nearest'})
    dirty=true
  }
  async function submit(remove) {
    if(busy)return
    busy=true
    $('[role=alert]').textContent=''
    try{
      if(remove){
        if(!await changeStatus(state,original,name))return
        dialog.close()
        await showView('overview',{trash:true,history:true})
        toast('已移入回收站')
        return
      }
      const date=$('#past-date').value
      if(!date)throw new Error('请选择训练日期')
      const now=new Date()
      const start=new Date(original.startedAt)
      const [year,month,day]=date.split('-').map(Number)
      if(date!==original.date)start.setFullYear(year,month-1,day)
      if(date!==original.date&&localDate(start)!==date)throw new Error('请核对训练日期')
      const studentId=$('#past-student').value
      const moved=studentId!==original.studentId
      if(!studentId)throw new Error('请选择学生')
      let s={...draft,date,elapsedSec:optionalTime($('#past-total').value,'整课用时'),startedAt:date===original.date?original.startedAt:start.toISOString(),
        studentId,rpe:Number($('#past-rpe').value)||null,stars:Number($('#past-stars').value)||null,
        note:$('#past-note').value,updatedAt:now.toISOString()}
      // An added row can be removed outright. Walk backwards so the original
      // indices still match the form while applying the rest of the changes.
      for(let i=list.children.length-1;i>=0;i--){
        const box=list.children[i]
        if(box.dataset.skipped==='1'){
          if(kept(s.reps[i]))s=removeRep(s,i,now)
        }else s=readRep(s,box,i,now)
      }
      if(!count(s))throw new Error('请至少保留一组，或点「删除本课」。')
      let template=null
      if($('#past-fork').checked){
        const result=saveAsNewTemplate(s,$('#past-plan').value,now)
        template=result.template
        s=result.session
      }
      if(moved&&!confirm('将这节课移到「'+$('#past-student').selectedOptions[0].textContent+'」？原学生的统计会同步更新。'))return
      await state.db.revise('sessions',original,s,template)
      dialog.close()
      if(!moved&&state.view==='compare')await showView('compare',{templateId:s.templateId,all:state.params.all,sessionId:s.id,referenceId:container.querySelector('#match-prior')?.value})
      else if(state.view==='record')await showView('record',{day:s.date})
      else await showView('overview',{history:true})
      toast(moved?'本课已移到所选学生':'本课已更新')
    }catch(err){$('[role=alert]').textContent=err.message||'未能保存，请重试'}
    finally{busy=false}
  }
  $('[data-remove]').onclick=()=>submit(true)
  $('form').onsubmit=e=>{e.preventDefault();submit(false)}
  container.append(dialog)
  dialog.showModal()
}
