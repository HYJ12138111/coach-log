import {physicalButtons,openPhysical} from './physical.js'
import {moves} from '../lib/exercises.js'
import {esc} from './dom.js'
import {build,describe,clock} from '../lib/designer.js'
import {bindSteps,stepCards} from './step-editor.js'

const key=id=>'coach-log:blank-draft:'+id

export function clearDraft(id){
  try{sessionStorage.removeItem(key(id))}catch{}
}
export function mountBlank(box,session,apply){
  const draft={sport:'跑步',steps:[]}
  try{draft.steps=JSON.parse(sessionStorage.getItem(key(session.id)))||[]}catch{}
  const hasRows=!!session.reps.length
  box.innerHTML=`<details class="blank-editor ds" ${!hasRows||draft.steps.length?'open':''}>
    <summary>${hasRows?'拖拽追加训练段':'拖拽编排'}<small>点按添加 · 拖动 ⠿ 排序</small></summary>
    <div class="blank-pad">
      <div class="ds-add ds-line">${['热身','训练','恢复','放松','重复','动作'].map(k=>`<button type="button" data-add="${k}">＋${k}</button>`).join('')}</div>
      ${physicalButtons()}
      <div id="ds-steps"></div><datalist id="ds-moves"></datalist>
      <div class="ds-line blank-submit"><output class="spacer" aria-live="polite"></output>
        <button class="blue" type="button" data-apply>${hasRows?'追加到本课':'加入本课'}</button></div>
    </div>
  </details>`
  const $=q=>box.querySelector(q)
  const panel=$('#ds-steps'),button=$('[data-apply]'),out=$('output')
  function preview(){
    try{sessionStorage.setItem(key(session.id),JSON.stringify(draft.steps))}catch{}
    button.disabled=true
    if(!draft.steps.length){out.textContent='也可在下方直接加一组';return}
    try{
      const stats=build(draft)
      out.textContent=[stats.reps.length+' 条记录',stats.km?stats.km.toFixed(2)+' km':'',stats.time?'已知时长 '+clock(stats.time):''].filter(Boolean).join(' · ')
      button.disabled=false
    }catch(error){out.textContent=error.message}
  }
  function redraw(){
    const suggestions=$('#ds-moves')
    if(!suggestions.children.length&&draft.steps.some(s=>s.type==='动作'||s.parts?.some(p=>p.type==='动作'))){
      suggestions.innerHTML=Object.values(moves).map(m=>`<option value="${esc(m.name)}"></option>`).join('')
    }
    panel.innerHTML=stepCards(draft.steps)||'<div class="blank-drop">把上方训练段拖到这里<br><small>选「重复」可设置趟数和间歇</small></div>'
    preview()
  }
  for(const b of box.querySelectorAll('[data-physical]'))b.onclick=()=>openPhysical(b.dataset.physical,'加入编排',({steps})=>{
    const start=draft.steps.length
    draft.steps.push(...steps)
    redraw()
    requestAnimationFrame(()=>panel.querySelector('[data-path="'+start+'"]')?.scrollIntoView({block:'center'}))
  })
  bindSteps(box,draft,redraw,preview)
  button.onclick=async()=>{
    if(button.disabled)return
    const invalid=box.querySelector(':invalid')
    if(invalid){invalid.reportValidity();return}
    button.disabled=true
    try{
      const {reps}=build(draft)
      await apply(reps,describe(draft.steps))
    }catch(error){out.textContent=error.message;button.disabled=false}
  }
  redraw()
}
