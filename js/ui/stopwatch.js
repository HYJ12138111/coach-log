import { demoLink, moveList } from './move-preview.js'
import { restText, bigRest } from '../lib/sets.js'
import { formatDuration, readable } from '../lib/time.js'
import { updateRepResult } from '../lib/model.js'
import { icon } from './visual.js'
import { esc } from './dom.js'
import { toast } from './app.js'

const storageKey = id => 'coach-log:watch:'+id
const pending = s => s.reps.findIndex(r=>r.change!=='removed'&&!r.done)
const identity = (s,i) => JSON.stringify([i,s.reps[i]?.origin,s.reps[i]?.label,s.reps[i]?.kind,s.reps[i]?.setNo])
const display = ms => {
  const t=Math.max(0,Math.floor(ms/10))
  return Math.floor(t/6000)+':'+String(Math.floor(t/100)%60).padStart(2,'0')+'.'+String(t%100).padStart(2,'0')
}

// Store the start instant, never timer ticks. A hidden tab can miss a whole interval.
export function createWatch(owner,save,startTimer,stopTimer,redraw) {
  const key=storageKey(owner.session.id)
  let mark=null, tick, busy=false, focus=false
  try { mark=JSON.parse(sessionStorage.getItem(key)) } catch {}
  function set(value){
    mark=value
    try {
      if(mark) sessionStorage.setItem(key,JSON.stringify(mark))
      else sessionStorage.removeItem(key)
    } catch {}
  }
  function reset(){
    clearInterval(tick)
    set(null)
  }
  function valid(s,i){
    if(!mark||s.reps[i]?.kind!=='timed'||mark.row!==identity(s,i)||!Number.isFinite(mark.at)||mark.at>Date.now())return false
    if(mark.phase==='run')return true
    const r=s.reps[mark.prev]
    return mark.phase==='rest'&&r?.done&&r.change!=='removed'&&r.timeSec===mark.time&&r.actualRestSec==null
  }
  function mount(){
    clearInterval(tick)
    const s=owner.session, i=pending(s), rep=s.reps[i]
    const box=owner.container.querySelector('.field-watch')
    if(!box)return
    if(!valid(s,i))reset()
    box.hidden=!rep
    if(box.hidden){reset();focus=false;return}
    const check=rep.kind==='check'
    const upcoming=s.reps.find((r,j)=>j>i&&!r.done&&r.change!=='removed')
    const cue=s.cue||owner.template?.design?.description
    const prev=s.reps.slice(0,i).reverse().find(r=>r.change!=='removed'&&r.done&&r.timeSec!=null)
    const running=mark?.phase==='run', resting=mark?.phase==='rest'
    box.dataset.phase=mark?.phase||'ready'
    const part=s.reps.slice(0,i+1).filter(r=>r.change!=='removed'&&(rep.setNo?r.setNo===rep.setNo:check||r.kind==='timed'))
    const label=(rep.setNo?'第 '+esc(rep.setNo)+' 大组 · ':'')+'第 '+part.length+(check?' 项':' 趟')
    const target=owner.guidance[i]?.target
    const pause=upcoming&&rep.restSec?(bigRest(s.reps,i)?'大组间歇 ':'休 ')+restText(rep.restSec):''
    box.innerHTML=`<div class="watch-caption">
      <span>${icon('timer')} ${resting?'实际间歇':running?'正在计时':check?'当前动作':'场边秒表'}</span>
      <button data-view-watch>${icon('expand')} ${focus?'收起':'放大'}</button>
      ${mark?'<button data-cancel-watch>取消计时</button>':''}
    </div>
    <div class="watch-controls">
      <div data-demo-list="${esc(moveList(s.reps))}"><b>${resting?'下一趟 · ':''}${esc(readable(rep.label))}</b><small>${label}</small>${demoLink(rep,'动作演示')}</div>
      ${check?'':'<output>0:00.00</output>'}
      <button data-split>${icon(running||check?'check':'play')}${check?'完成本组':running?'到线记时':resting?'再次出发':'出发'}</button>
    </div>
    ${target?'<div class="watch-target">'+esc(target)+'</div>':''}
    ${resting?'':`<div class="watch-next">${pause?'<b>'+esc(pause)+'</b> · ':''}${upcoming?'接着练　'+esc(readable(upcoming.label)):'本课最后一项'}</div>`}
    ${cue?'<p class="watch-cue">'+esc(cue)+'</p>':''}
    <div class="watch-note">${!check&&prev?'上趟 '+formatDuration(prev.timeSec)+(prev.actualRestSec!=null?' · 实休 '+formatDuration(prev.actualRestSec):'')+'　':''}${resting?'出发时保存间歇':running?'到线后自动填入用时':check?'':'<button data-manual>手填成绩 '+icon('arrow')+'</button>'}</div>`
    const idle=owner.container.querySelector('.timer.idle')
    if(idle&&mark)idle.textContent=running?'本趟计时中':'计划休息已结束或未设置'
    const manual=box.querySelector('[data-manual]')
    if(manual)manual.onclick=()=>{
      const input=owner.container.querySelector('tr[data-index="'+i+'"] input.time')
      input?.focus()
      input?.scrollIntoView({block:'center'})
    }
    box.classList.toggle('watch-large',focus)
    box.querySelector('[data-view-watch]').onclick=()=>{
      focus=!focus
      mount()
      if(focus)box.scrollIntoView({block:'center'})
    }
    const cancel=box.querySelector('[data-cancel-watch]')
    if(cancel)cancel.onclick=()=>{
      if(busy||running&&!confirm('取消本趟计时？已记录的成绩会保留。'))return
      reset()
      if(resting)stopTimer()
      redraw()
    }
    if(mark){
      const clock=box.querySelector('output')
      const paint=()=>{
        if(!clock.isConnected)return clearInterval(tick)
        clock.textContent=display(Date.now()-mark.at)
      }
      tick=setInterval(paint,40)
      paint()
    }
    box.querySelector('[data-split]').onclick=async()=>{
      if(busy||!box.isConnected)return
      const current=owner.session, at=Date.now()
      if(i!==pending(current)||identity(s,i)!==identity(current,i))return
      const invalid=owner.container.querySelector('input.invalid')
      if(invalid){invalid.focus();toast('请先修正标红的输入');return}
      if(mark&&!valid(current,i)){reset();mount();toast('计时已重置，请重新出发');return}
      if(check){
        const input=owner.container.querySelector('tr[data-index="'+i+'"] input.done')
        if(input&&!input.checked)input.click()
        return
      }
      const elapsed=mark?Math.round((at-mark.at)/10)/100:0
      if(mark&&elapsed<0.35)return
      let next=current, nextMark={phase:'run',at,row:identity(current,i)}
      if(running){
        next=updateRepResult(current,i,{timeSec:elapsed,done:true},new Date(at))
        const j=pending(next)
        nextMark=next.reps[j]?.kind==='timed'&&next.reps[i].actualRestSec==null?
          {phase:'rest',at,row:identity(next,j),prev:i,time:elapsed}:null
      }else if(resting){
        next=updateRepResult(current,mark.prev,{actualRestSec:elapsed},new Date(at))
      }
      busy=true
      const before=mark
      clearInterval(tick)
      set(nextMark)
      try {
        if(next!==current)await save(next)
      } catch {
        if(owner.session===next){owner.session=current;set(before)}
        toast('计时保存失败，请核对本趟成绩')
        if(box.isConnected)mount()
        return
      } finally {busy=false}
      if(!box.isConnected)return
      stopTimer()
      if(running)startTimer(i,at+rep.restSec*1000)
      redraw()
      if(running&&!nextMark)toast('已记入 '+formatDuration(elapsed))
    }
  }
  // The stopwatch continues while the coach changes the following work.
  function rebase(next,indexOf){
    if(!mark)return
    const i=pending(next)
    if(i<0||next.reps[i].kind!=='timed')return reset()
    const row=identity(next,i)
    if(mark.phase==='rest')set({...mark,row,prev:indexOf(mark.prev)})
    else set({...mark,row})
  }
  return {mount,reset,rebase,running:()=>mark?.phase==='run'?pending(owner.session):-1}
}
