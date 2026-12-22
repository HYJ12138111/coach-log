import { clock } from '../lib/designer.js'
import { parseDuration } from '../lib/time.js'
import { segments, changesFor, reviseSession } from '../lib/adjust.js'
import { parseDistance } from '../lib/sets.js'
import { parseQuickPlan, summarizeReps } from '../lib/quickgen.js'
import { el, esc } from './dom.js'
import { icon } from './visual.js'
import { openPhysical } from './physical.js'
import { moves } from '../lib/exercises.js'

function segmentCard(part,i){
  const r=part.base
  const title=r.setNo?'第 '+r.setNo+' 大组':r.exerciseType||'训练段 '+(i+1)
  const run=!!parseDistance(r.label)
  const dose=r.exerciseType&&r.label.match(/^(.+?)( 每侧)? (\d+次|\d+:\d\d:\d\d)(?: · ([\d.]+)kg)?$/)
  const hold=dose&&!dose[3].endsWith('次')
  return `<article class="adjust-part" data-part="${i}">
    <div class="row"><b class="grow">${esc(title)}</b><button type="button" data-omit>跳过这段</button></div>
    <div class="adjust-fields">
      <label class="adjust-name">${run?'每趟距离（m 或 km）':r.exerciseType?'动作名称':'训练内容'}
        <input name="label" value="${esc(dose?dose[1]:r.label)}" maxlength="120" ${r.exerciseType?'list="adjust-moves"':''}></label>
      ${dose?`<label>${dose[2]?'每侧':''}${hold?'时长（秒）':'次数'}
        <input name="dose" type="number" inputmode="numeric" data-hold="${!!hold}" data-side="${!!dose[2]}" value="${esc(hold?parseDuration(dose[3]):parseInt(dose[3]))}"></label>
        <label>负重（kg）<input name="weight" type="number" inputmode="decimal" step="0.1" value="${esc(dose[4]||0)}"></label>`:''}
      ${r.distanceM&&!run?`<label>距离（米）<input type="number" inputmode="numeric" name="distanceM" value="${esc(r.distanceM)}"></label>`:''}
      <div class="adjust-count">${run?'趟数':'组数'}<span>
        <button type="button" data-delta="-1" aria-label="减一组">−</button>
        <input type="number" inputmode="numeric" min="0" max="240" aria-label="组数或趟数" name="count" value="${part.count}">
        <button type="button" data-delta="1" aria-label="加一组">＋</button></span></div>
      <label class="adjust-rest">组内间歇（秒）<input type="number" inputmode="numeric" name="rest" value="${esc(part.rest)}"></label>
      ${part.separate?`<label>${part.boundary?'大组间歇':'段后间歇'}（秒）<input type="number" inputmode="numeric" name="gap" value="${esc(part.gap)}"></label>`:''}
    </div>
    <small class="adjust-was">原安排　${part.count} × ${esc(r.label)}${part.target?' · '+esc(part.target):''}</small>
  </article>`
}

export function openAdjust({session,rows,running=-1,before=false,accept}){
  if(document.querySelector('.adjust-sheet[open]'))return
  const groups=segments(rows,running)
  const locked=groups.filter(p=>p.locked).reduce((n,p)=>n+p.count,0)
  const editable=groups.filter(p=>!p.locked)
  const d=el(`<dialog class="lesson-sheet adjust-sheet" aria-label="${before?'调整教案':'调整本课'}"><form novalidate>
    <header class="row"><h2 class="grow">${before?'调整教案':'调整本课'}</h2><button type="button" data-close aria-label="取消调整">${icon('close')}</button></header>
    <div class="lesson-body adjust-body">
      <p class="adjust-caption">${before?'仅调整所选日期的教案，原计划保留。':locked?'已保留 '+locked+' 组有记录或计时中的训练。下方只改剩余内容。':'仅调整这堂课，原计划保留。'}</p>
      ${editable.map(segmentCard).join('')}
      <section class="adjust-add">
        <label>追加训练（可选）<input name="extra" placeholder="例如 200m×4 休60s"></label>
        <div class="row"><button type="button" data-extra="0">＋ 身体练习</button><button type="button" data-extra="1">＋ 力量训练</button></div>
        <div class="adjust-extra"></div>
      </section>
      ${before?'':`<label>本课要求<textarea name="cue" maxlength="500" placeholder="可填写今天的节奏或动作要求">${esc(session.cue)}</textarea></label>`}
      <datalist id="adjust-moves"></datalist>
    </div>
    <footer><div class="adjust-total" aria-live="polite"></div>
      <div class="row"><button type="button" class="btn" data-reset>重置</button>
      <button type="submit" class="btn primary grow">${before?'应用到教案':'保存本课调整'}</button></div></footer>
  </form></dialog>`)
  const $=q=>d.querySelector(q)
  const cards=[...d.querySelectorAll('[data-part]')]
  const extra=[]
  if(editable.some(p=>p.base.exerciseType)){
    $('#adjust-moves').innerHTML=Object.values(moves).map(m=>`<option value="${esc(m.name)}">${esc(m.gear)}</option>`).join('')
  }
  let busy=false,dirty=false
  function read(){
    const edits=cards.map((card,i)=>{
      const values=Object.fromEntries([...card.querySelectorAll('input')].map(x=>[x.name,x.value]))
      if(card.dataset.omitted==='true')values.count=0
      if(card.querySelector('.adjust-rest').hidden)values.rest=editable[i].rest
      if(values.dose!=null&&+values.count>0){
        const {hold,side}=card.querySelector('[name=dose]').dataset
        if(!values.label.trim())throw Error('请填写动作名称')
        if(!Number.isInteger(+values.dose)||+values.dose<1||+values.dose>86400)throw Error('次数或时长应为正整数')
        if(!Number.isFinite(+values.weight)||+values.weight<0||+values.weight>2000)throw Error('请检查负重')
        values.label=values.label.trim()+(side==='true'?' 每侧 ':' ')+(hold==='true'?clock(+values.dose):+values.dose+'次')+
          (+values.weight?' · '+Number(values.weight)+'kg':'')
      }
      return {indices:editable[i].indices,rows:changesFor(editable[i],values)}
    })
    const text=$('[name=extra]').value.trim()
    const added=text?parseQuickPlan(text):[]
    const result=reviseSession(session,edits,[...added,...extra.flatMap(x=>x.reps)],new Date())
    if(!before)result.next={...result.next,cue:$('[name=cue]').value.trim(),updatedAt:new Date().toISOString()}
    return result
  }
  function message(text,error=false){
    $('.adjust-total').textContent=text
    $('.adjust-total').classList.toggle('danger',error)
    $('[type=submit]').disabled=busy||error
  }
  function preview(){
    for(const card of cards){
      const part=editable[Number(card.dataset.part)]
      card.querySelector('.adjust-rest').hidden=+card.querySelector('[name=count]').value<2&&(part.separate||part.last)
    }
    try{
      const kept=read().next.reps.filter(r=>r.change!=='removed')
      const meters=kept.reduce((sum,r)=>sum+(r.distanceM||0),0)
      const count=kept.length-locked
      const unit=kept.every(r=>r.kind==='timed')?' 趟':' 组'
      message((locked?'剩余 '+count+unit+' · ':'')+'全课 '+kept.length+unit+(meters?' · '+meters+' 米':''))
    }catch(e){message(e.message,true)}
  }
  function redraw(){
    $('.adjust-extra').innerHTML=extra.map((x,i)=>`<div class="row">
      <span class="grow">${esc(summarizeReps(x.reps))}</span><button type="button" data-drop="${i}">移除</button></div>`).join('')
    preview()
  }
  function omit(card,skipped){
    card.dataset.omitted=String(skipped)
    card.querySelector('.adjust-fields').hidden=skipped
    card.querySelector('[data-omit]').textContent=skipped?'恢复这段':'跳过这段'
  }
  function close(){
    if(!busy&&(!dirty||confirm('放弃未保存的训练调整？')))d.close()
  }
  d.oncancel=e=>{e.preventDefault();close()}
  d.onclose=()=>d.remove()
  d.oninput=()=>{dirty=true;preview()}
  d.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||busy||b.type==='submit')return
    if(b.hasAttribute('data-close'))return close()
    if(b.hasAttribute('data-reset')){
      $('form').reset()
      cards.forEach(card=>omit(card,false))
      extra.length=0
      dirty=false
      redraw()
      return
    }
    if(b.dataset.extra!=null)return openPhysical(b.dataset.extra,'加入调整',course=>{
      extra.push(course);dirty=true;redraw()
    })
    const card=b.closest('[data-part]')
    if(b.dataset.delta){
      const n=card.querySelector('[name=count]')
      n.value=Math.min(240,Math.max(0,Number(n.value)+Number(b.dataset.delta)))
    }else if(b.hasAttribute('data-omit'))omit(card,card.dataset.omitted!=='true')
    else if(b.dataset.drop!=null)extra.splice(Number(b.dataset.drop),1)
    dirty=true
    redraw()
  }
  $('form').onsubmit=async e=>{
    e.preventDefault()
    if(busy)return
    try{
      const result=read()
      busy=true
      $('[type=submit]').disabled=true
      await accept(result)
      d.close()
    }catch(err){busy=false;message(err.message,true)}
  }
  preview()
  document.body.append(d)
  d.showModal()
}
