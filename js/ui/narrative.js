import { setPreview, setHeading } from './sets.js'
import { bigRest } from '../lib/sets.js'
import { parseNarrative } from '../lib/narrative.js'
import { finishSession, startSession, createTemplate, addRep } from '../lib/model.js'
import { localDate, formatDuration, optionalTime } from '../lib/time.js'
import { summarizeReps } from '../lib/quickgen.js'
import { esc, el } from './dom.js'
import { showView, toast } from './app.js'

const example='昨天跑了3个400米，成绩65秒、66秒、67秒，间歇90秒、85秒，RPE 8，状态4星，备注最后一组腿酸。'
const planExample='4组400米，休息90秒，再跑2组200米，休息1分钟。'
const kept=r=>r.change!=='removed'
const sameWork=(a,b)=>a.length===b.length&&a.every((r,i)=>r.distanceM!=null?r.distanceM===b[i].distanceM:r.label===b[i].label)
const sameSets=(a,b)=>a.every((r,i)=>r.setNo===b[i].setNo)
const rating=(max,selected)=>'<option value="">未填</option>'+Array.from({length:max},(_,i)=>
  `<option value="${i+1}" ${selected===i+1?'selected':''}>${i+1}</option>`).join('')

function preview(result,templates,existing,session){
  const {rows,warnings}=result
  const linked=templates.filter(t=>!t.archived&&sameWork(rows,t.reps)&&sameSets(rows,t.reps))
  const n=rows.filter(r=>r.timeSec!=null).length
  const hasPlan=rows.some(r=>r.restSec)
  const defaultId=linked.find(t=>rows.every((r,i)=>!hasPlan||r.restSec===t.reps[i].restSec))?.id
  const chart=rows.map((r,i)=>{
    const old=existing[i]
    const time=old?.timeSec??r.timeSec
    const gap=old?.actualRestSec??r.actualRestSec
    const label=old?.label||r.label
    return `${setHeading(rows,i)}<div class="draft-row" data-row="${i}">
      <div><b>${i+1}</b> ${esc(label)}${bigRest(rows,i)?'<small class="set-hint">大组间歇</small>':''}</div>
      <input class="draft-time" aria-label="第${i+1}组用时" value="${esc(formatDuration(time))}" placeholder="未填" maxlength="14">
      ${i===rows.length-1?'<small>末组</small>':`<input class="draft-gap" aria-label="第${i+1}组实际间歇" value="${esc(formatDuration(gap))}" placeholder="未填" maxlength="14">`}
    </div>`
  }).join('')
  return `<div class="draft-heading"><h3>核对课表</h3><span>${rows.length} ${rows.some(r=>r.setNo)?'趟':'组'} · 识别出 ${n} 个用时</span></div>
    ${setPreview(rows)}
    ${warnings.length?`<div class="draft-warning">${warnings.map(esc).join('<br>')}</div>`:''}
    ${existing.length?'<p>已填的成绩和间歇优先保留，可在下方手动更正。</p>':''}
    ${result.planOnly?'<p>先按训练计划整理。计划间歇不会写入实际间歇，可切换为已完成的训练。</p>':''}
    ${!session?`<label>保存方式<select id="draft-type">
      <option value="done">已完成的训练，保存后对比</option>
      <option value="plan" ${result.planOnly?'selected':''}>只存为新计划</option></select></label>
      ${linked.length?`<label class="done-only">同组数、同距离的计划<select id="draft-link">
        <option value="">另建计划</option>
        ${linked.map(t=>`<option value="${esc(t.id)}" ${defaultId===t.id?'selected':''}>${esc(t.name)} · ${esc(summarizeReps(t.reps))}</option>`).join('')}
      </select></label>`:''}`:''}
    <div id="draft-new" ${session?'hidden':''}>
      <label>计划名称<input id="draft-name" maxlength="80" value="${esc(summarizeReps(rows))}"></label>
      <p>计划内容　${esc(summarizeReps(rows))}</p>
    </div>
    <p class="plan-retain">原文会随新计划保存在本机，方便查看目标配速与训练要求。</p>
    <div class="done-only">
      <div class="draft-row draft-labels"><span>组次与距离</span><span>用时</span><span>实际间歇</span></div>
      ${chart}
      <p>支持秒或分:秒。实际间歇指本组结束到下一组开始，未知请留空。</p>
      <div class="past-grid pair">
        <label>训练日期<input id="draft-date" type="date" value="${esc(session?.date||result.date)}" ${session?'disabled':''}></label>
        <label>整课用时<input id="draft-total" value="${esc(formatDuration(session?.elapsedSec??result.elapsedSec))}" placeholder="完整时自动合计" maxlength="14"></label>
        <label>强度 RPE<select id="draft-rpe">${rating(10,session?.rpe??result.rpe)}</select></label>
        <label>状态（星）<select id="draft-stars">${rating(5,session?.stars??result.stars)}</select></label>
      </div>
      <label>本课备注<textarea id="draft-note" rows="2" maxlength="500">${esc([session?.note,result.note].filter(Boolean).join(' ').slice(0,500))}</textarea></label>
    </div>`
}

export function openNarrative({state,student,templates=[],session=null,onFill}){
  if(document.querySelector('#narrative'))return
  const existing=session?.reps.filter(kept)||[]
  const d=el(`<dialog id="narrative" class="correction" aria-labelledby="draft-title">
    <form novalidate>
      <header><div class="row"><h2 class="grow" id="draft-title">文字录入</h2>
        <button type="button" class="btn ghost small" id="draft-cancel">取消</button></div>
        <p>${esc(student.name)} · ${session?'填入当前课':'核对后再保存'}</p></header>
      <div class="correction-body">
        <section class="draft-source">
          <label>输入或粘贴整段训练内容
            <textarea id="draft-text" maxlength="3000" rows="4" placeholder="${esc(existing.length?'成绩65、66、67秒，间歇90秒、85秒，RPE 8':example)}"></textarea>
          </label>
          <div class="row wrap"><button type="button" class="btn small ghost" id="draft-example">试用示例</button>
            ${session?'':'<button type="button" class="btn small ghost" id="draft-plan">计划示例</button><button type="button" class="btn small ghost" id="draft-sets">分组示例</button>'}
            <button type="button" class="btn primary small" id="draft-parse">自动填写</button></div>
          <p>${existing.length?'按当前组次顺序报成绩即可。':'多段训练请分段写距离、组数、成绩和间歇。'} 末尾写「备注」可保留训练感受。文字在本机解析。</p>
        </section>
        <section id="draft-preview" hidden></section>
      </div>
      <footer><div role="alert"></div><button type="submit" class="btn primary" hidden>保存并对比</button></footer>
    </form></dialog>`)
  const $=s=>d.querySelector(s)
  const input=$('#draft-text'),panel=$('#draft-preview'),submit=$('[type=submit]'),msg=$('[role=alert]')
  let result,busy=false,edited=false
  const planMode=()=>$('#draft-type')?.value==='plan'
  function sync(){
    for(const node of d.querySelectorAll('.done-only'))node.hidden=planMode()
    $('.plan-retain').hidden=!planMode()
    $('#draft-new').hidden=!!session||(!planMode()&&!!$('#draft-link')?.value)
    submit.textContent=session?'填入当前课':planMode()?'保存为计划':'保存并对比'
  }
  function parse(){
    msg.textContent=''
    panel.hidden=submit.hidden=true
    try{
      result=parseNarrative(input.value,{existing})
      if(existing.length&&!sameWork(existing,result.rows))throw Error('距离或组数与当前课不同。请核对原文，或只写各组用时和间歇。')
      if(existing.length){
        if(result.rows.some(r=>r.setNo)&&!sameSets(existing,result.rows))throw Error('大组划分与当前课不同，请核对分组或另存新计划。')
        result.rows.forEach((r,i)=>{r.setNo=existing[i].setNo;r.restSec=existing[i].restSec})
      }
      panel.innerHTML=preview(result,templates,existing,session)
      panel.hidden=submit.hidden=false
      edited=false
      sync()
      panel.scrollIntoView({block:'start'})
    }catch(err){msg.textContent=err.message}
  }
  function sample(text){
    if(input.value.trim()&&!confirm('用示例替换当前文字和预览？'))return
    input.value=text
    parse()
  }
  $('#draft-example').onclick=()=>sample(existing.length?'成绩'+existing.map((_,i)=>(65+i%3)+'秒').join('、')+'，间歇90秒，RPE 8':example)
  if(!session)$('#draft-plan').onclick=()=>sample(planExample)
  if(!session)$('#draft-sets').onclick=()=>sample('8个300米，分两大组，每组4趟，组内休45秒，大组间休3分钟。')
  input.oninput=()=>{panel.hidden=submit.hidden=true;msg.textContent='';edited=false}
  panel.oninput=()=>{edited=true;msg.textContent=''}
  panel.onchange=e=>{if(e.target.matches('#draft-type,#draft-link'))sync()}
  $('#draft-parse').onclick=()=>{if(!edited||confirm('重新识别将替换预览里的修改，继续吗？'))parse()}
  d.oncancel=e=>{if(busy)e.preventDefault()}
  d.onclose=()=>d.remove()
  $('#draft-cancel').onclick=()=>{if(!busy)d.close()}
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
        await showView('library')
        toast('计划已保存')
        return
      }
      const date=$('#draft-date').value
      if(!date)throw Error('请核对训练日期。')
      const read=(field,label,zero=false)=>{
        if(!field)return null
        try{return optionalTime(field.value,label,zero)}
        catch(err){field.focus();throw err}
      }
      let s=session||startSession({student,template,now})
      if(session&&!existing.length)result.rows.forEach(r=>{s=addRep(s,r,s.reps.length,now)})
      const start=new Date(now)
      if(!session){
        const [y,m,day]=date.split('-').map(Number)
        start.setFullYear(y,m-1,day)
        if(localDate(start)!==date)throw Error('请核对训练日期。')
        s={...s,date,startedAt:start.toISOString()}
      }
      let index=0
      const reps=s.reps.map(r=>{
        if(!kept(r))return r
        const box=$('[data-row="'+index+'"]')
        index++
        const timeSec=read(box.querySelector('.draft-time'),'第'+index+'组用时')
        const actualRestSec=read(box.querySelector('.draft-gap'),'第'+index+'组间歇',true)
        return {...r,timeSec,actualRestSec,done:timeSec!=null||(r.kind==='check'&&r.done)}
      })
      const fields={rpe:Number($('#draft-rpe').value)||null,stars:Number($('#draft-stars').value)||null,note:$('#draft-note').value}
      s={...s,...fields,reps,elapsedSec:read($('#draft-total'),'整课用时'),updatedAt:now.toISOString()}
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
      await showView('compare',{templateId:s.templateId,sessionId:s.id})
      toast('本课已保存')
    }catch(err){msg.textContent=err.message||'保存失败，请重试。'}
    finally{busy=submit.disabled=false}
  }
  document.body.appendChild(d)
  d.showModal()
}
