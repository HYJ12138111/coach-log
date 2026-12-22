import { moves } from '../lib/exercises.js'
import { summarizeReps } from '../lib/quickgen.js'
import { el, esc } from './dom.js'
import { renderStrength } from './strength.js'
import { icon } from './visual.js'

const names=new Map(Object.values(moves).map(m=>[m.name,m]))
// Older saved plans only carry the formatted name, repetitions and optional load.
// Match a complete library name, never a substring of a different exercise.
export function resolveMove(r){
  if(r.kind==='timed'||r.change==='removed')return null
  const text=String(r.name??r.label??'').trim()
  const name=text.replace(/\s+(?:每侧\s*)?(?:\d+次|\d+:\d\d(?::\d\d)?)(?:\s*·\s*\d+(?:\.\d+)?kg)?$/i,'')
  const saved=Object.hasOwn(moves,r.moveId)?moves[r.moveId]:null
  return saved?.name===name?saved:names.get(text)||names.get(name)||null
}

export function demoLink(r,caption='看演示'){
  const m=resolveMove(r)
  if(!m)return ''
  return `<button type="button" class="move-link" data-watch-move="${esc(m.id)}" aria-haspopup="dialog" aria-label="查看${esc(m.name)}动作演示">${icon('play')}${esc(caption)}</button>`
}

export function moveList(reps){
  return [...new Set(reps.map(r=>resolveMove(r)?.id).filter(Boolean))].join(' ')
}
export function courseDemo(reps){
  const ids=moveList(reps)
  if(!ids)return ''
  const list=ids.split(' ')
  return `<div class="move-course" data-demo-list="${esc(ids)}">${demoLink(moves[list[0]],'动作演示 · '+list.length)}</div>`
}
export function lessonSummary(reps){
  const parts=[]
  let plain=[]
  function flush(){
    if(plain.length)parts.push(esc(summarizeReps(plain)))
    plain=[]
  }
  for(let i=0;i<reps.length;i++){
    const r=reps[i]
    if(!resolveMove(r)){plain.push(r);continue}
    flush()
    let count=1
    while(reps[i+1]?.label===r.label&&reps[i+1].restSec===r.restSec&&resolveMove(reps[i+1])){
      count++;i++
    }
    parts.push(demoLink(r,r.label+(count>1?' × '+count:''))+(r.restSec?' 休'+esc(r.restSec)+'s':''))
  }
  flush()
  return parts.join(' + ')
}

export function bindMovePreviews(){
  document.addEventListener('click',e=>{
    const opener=e.target.closest('[data-watch-move]')
    if(!opener)return
    e.preventDefault()
    e.stopPropagation()
    const id=opener.dataset.watchMove
    if(!Object.hasOwn(moves,id)||document.querySelector('.move-preview[open]'))return
    const group=opener.closest('[data-demo-list],.lesson-outline,#ds-steps,.phys-list,.plan-item,.live,.reps')
    const ids=group?.dataset.demoList?.split(' ')||[...(group?.querySelectorAll('[data-watch-move]')||[])].map(b=>b.dataset.watchMove)
    const playlist=[...new Set(ids.concat(id))].filter(x=>Object.hasOwn(moves,x))
    const dlg=el(`<dialog class="move-preview" aria-label="力量训练库动作演示">
      <header><b>力量训练库</b><button type="button" class="btn small" autofocus>关闭演示 ${icon('close')}</button></header>
      ${playlist.length>1?`<nav aria-label="本课动作">${playlist.map(x=>`<button type="button" data-jump="${esc(x)}">${esc(moves[x].name)}</button>`).join('')}</nav>`:''}
      <div class="move-body"></div></dialog>`)
    const body=dlg.querySelector('.move-body')
    function show(key){
      const root=document.createElement('div')
      body.replaceChildren(root)
      body.scrollTop=0
      for(const b of dlg.querySelectorAll('[data-jump]')){
        const on=b.dataset.jump===key
        b.setAttribute('aria-pressed',String(on))
        if(on)b.parentElement.scrollLeft=b.offsetLeft-(b.parentElement.clientWidth-b.offsetWidth)/2
      }
      renderStrength(root,null,moves[key])
    }
    dlg.querySelector('header button').onclick=()=>dlg.close()
    for(const b of dlg.querySelectorAll('[data-jump]'))b.onclick=()=>show(b.dataset.jump)
    dlg.onclose=()=>{
      dlg.remove()
      if(opener.isConnected)opener.focus({preventScroll:true})
    }
    document.body.append(dlg)
    dlg.showModal()
    show(id)
  },true)
}
