import { drillClips } from '../lib/drills.js'
import { phase } from '../lib/pose.js'
import { orbitControls, viewer } from './view3d.js'
import { esc } from './dom.js'

// One player per open dialog. Only its preview clock is affected by speed changes.
export function attachPlayer(root,drill){
  const clips=drillClips(drill.id)
  const $=selector=>root.querySelector(selector)
  const camera={angle:'auto',large:false}
  let move=clips[0], time=0, speed=move.sec<1.5 ? .5 : 1
  let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches
  let raf=0, last=0, previous=-1, disposed=false
  root.innerHTML=`
    <div class="drill-heading"><strong>3D 动作演示</strong>
      ${clips.length>1?`<div role="group" aria-label="选择动作变式">${clips.map((m,i)=>`<button data-variant="${i}">${m.variant}</button>`).join('')}</div>`:''}
      <span class="drill-time"></span>
    </div>
    <div class="st-art">
      <canvas tabindex="0" role="img" aria-label="${esc(drill.n)}三维演示，可拖动或按方向键调整"></canvas>
      <span class="st-drag">拖动旋转</span>
    </div>
    ${orbitControls(false)}
    <div class="st-force"><b>口令</b><span>${esc(drill.c)}</span></div>
    <div class="st-phases" role="group" aria-label="暂停并查看动作阶段"></div>
    <div class="st-scrub">
      <button data-play></button>
      <input aria-label="演示进度" type="range" min="0" max="1000" step="1" value="0">
      <button data-speed aria-label="切换演示速度"></button>
    </div>
    ${move.context?`<p class="drill-context">${esc(move.context)}</p>`:''}`
  const play=$('[data-play]'),rate=$('[data-speed]'),range=$('input')
  const view=viewer(root,camera,paint)
  const steps=$('.st-phases')
  function dispose(){
    disposed=true
    cancelAnimationFrame(raf)
    view.dispose()
  }
  function paint(){
    if(disposed)return
    if(!view.paint(move,time,true)){
      dispose()
      root.innerHTML='<p class="drill-context">当前设备无法显示三维演示，请查看下方动作要点。</p>'
      return
    }
    const {i,name}=phase(move,time)
    if(i!==previous){
      previous=i
      for(const [index,button] of Array.from(steps.children).entries()){
        button.classList.toggle('now',index===i)
        button.setAttribute('aria-pressed',index===i)
      }
    }
    range.value=Math.round(time/move.sec*1000)
    range.setAttribute('aria-valuetext',name+' '+time.toFixed(1)+' 秒')
    $('.drill-time').textContent=time.toFixed(1)+' / '+move.sec+' s'
  }
  function animate(stamp){
    if(!root.isConnected||!root.closest('dialog')?.open)return dispose()
    if(!last)last=stamp
    const dt=stamp-last
    if(dt>=32){
      last=stamp
      time=(time+Math.min(100,dt)*.001*speed)%move.sec
      paint()
    }
    if(playing&&!disposed)raf=requestAnimationFrame(animate)
  }
  function playback(value){
    cancelAnimationFrame(raf)
    playing=value
    play.textContent=playing?'暂停':'播放'
    last=0
    if(playing&&!disposed)raf=requestAnimationFrame(animate)
  }
  function select(index){
    move=clips[index]
    for(const button of root.querySelectorAll('[data-variant]')){
      button.setAttribute('aria-pressed',Number(button.dataset.variant)===index)
      button.onclick=()=>select(Number(button.dataset.variant))
    }
    steps.replaceChildren()
    let start=0
    for(const [index,[name,duration]] of move.phases.entries()){
      const button=document.createElement('button'),target=move.stops ? move.stops[index]*move.sec : start+duration*.55
      button.textContent=name
      button.onclick=()=>{playback(false);time=target;paint()}
      steps.append(button)
      start+=duration
    }
    time=playing?0:move.sec*.45
    previous=-1
    paint()
    playback(playing)
  }
  play.onclick=()=>playback(!playing)
  rate.textContent=speed+'×'
  rate.onclick=()=>{
    speed=speed===1 ? .5 : speed===.5 ? .25 : 1
    rate.textContent=speed+'×'
  }
  range.oninput=()=>{playback(false);time=move.sec*range.valueAsNumber/1000;paint()}
  select(0)
  return dispose
}
