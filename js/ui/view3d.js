import { model } from '../lib/model3d.js'
import { camera,renderer,dot } from '../lib/mesh.js'
import { perspective } from '../lib/pose.js'

const rad=Math.PI/180
const envelopes=new Map()
// Fit the whole repetition in camera space, keeping a stationary camera
// during take-off and landing. Sample both slow holds and brief flight phases.
export function envelope(m){
 const key=[m.id,m.sec,m.travel].join(':')+(m.right?'-r':'-l')
 if(envelopes.has(key))return envelopes.get(key)
 const pts=[]
 let start=0
 for(const [,duration] of m.phases){
   const samples=m.pose?18:6
   for(let j=0;j<=samples;j++){
     const {shapes}=model(m,start+duration*j/samples,true)
     for(const {a,b,box,r,d,profile} of shapes){
       if(box){
         for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])pts.push([a[0]+x*box[0],a[1]+y*box[1],a[2]+z*box[2],0])
       }else{
         let radius=0
         for(const [,u,v=u] of profile)radius=Math.max(radius,u*r,v*d)
         pts.push([...a,radius],[...b,radius])
       }
     }
   }
   start+=duration
 }
 envelopes.set(key,pts)
 if(envelopes.size>6)envelopes.delete(envelopes.keys().next().value)
 return pts
}
export function bounds(points,view){
 let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity
 for(const p of points){
   const x=dot(view[0],p),y=dot(view[1],p),pad=p[3]+7
   l=Math.min(l,x-pad);r=Math.max(r,x+pad);b=Math.min(b,y-pad);t=Math.max(t,y+pad)
 }
 return [l,b,r,t]
}
export const orbitControls=(flat=true)=>`<div class="st-orbit" role="group" aria-label="演示视角">
  <button type="button" data-angle="auto">3D 斜侧</button>
  <button type="button" data-angle="90">正面</button>
  <button type="button" data-angle="0">侧面</button>
  <button type="button" data-angle="-90">背面</button>
  ${flat?'<button type="button" data-angle="flat">2D</button>':''}
  <button type="button" data-enlarge aria-pressed="false">放大</button>
</div>`
export const viewTools=orbitControls()
export function viewer(root,state,invalidate){
 const canvas=root.querySelector('canvas'),art=canvas.parentElement,svg=art.querySelector('svg')
 const buttons=root.querySelectorAll('[data-angle]'),large=root.querySelector('[data-enlarge]')
 let draw,fit,view,facing,drag,scheduled=0
 const refresh=()=>{
   if(!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;if(canvas.isConnected)invalidate()})
 }
 try{draw=renderer(canvas)}catch{}
 if(!draw)state.angle='flat'
 function set(){
   for(const b of buttons){
     b.setAttribute('aria-pressed',String(b.dataset.angle===state.angle))
     b.disabled=!draw&&b.dataset.angle!=='flat'
   }
   canvas.hidden=state.angle==='flat'
   svg?.toggleAttribute('hidden',!canvas.hidden)
   art.classList.toggle('st-large',state.large)
   large.setAttribute('aria-pressed',String(state.large))
   large.textContent=state.large?'缩小':'放大'
   art.querySelector('.st-drag').hidden=canvas.hidden
   fit=null
 }
 for(const b of buttons)b.onclick=()=>{state.angle=b.dataset.angle;set();invalidate()}
 large.onclick=()=>{state.large=!state.large;set();invalidate()}
 function rotate(yaw,pitch){
   state.angle='manual';state.yaw=yaw;state.pitch=Math.min(72,Math.max(0,pitch))
   set();refresh()
 }
 function angles(){
   if(state.angle==='manual')return [state.yaw,state.pitch]
   if(state.angle==='auto')return [facing==='正面'?65:31,13]
   return [Number(state.angle),4]
 }
 canvas.onpointerdown=e=>{
   if(drag||e.button!==0)return
   drag={x:e.clientX,y:e.clientY,id:e.pointerId,angles:angles()}
   canvas.setPointerCapture(e.pointerId)
 }
 canvas.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return
   rotate(drag.angles[0]+(e.clientX-drag.x)*280/canvas.clientWidth,drag.angles[1]+(e.clientY-drag.y)*.44)
 }
 canvas.onlostpointercapture=()=>{drag=null}
 canvas.onkeydown=e=>{
   const delta={ArrowLeft:[-15,0],ArrowRight:[15,0],ArrowUp:[0,8],ArrowDown:[0,-8]}[e.key]
   if(!delta)return
   e.preventDefault()
   const [yaw,pitch]=angles()
   rotate(yaw+delta[0],pitch+delta[1])
 }
 set()
 const resize=new ResizeObserver(refresh)
 resize.observe(art)
 let key
 return {
   dispose(){resize.disconnect();cancelAnimationFrame(scheduled)},
   paint(m,t,preview){
     if(canvas.hidden)return false
     try{
       const next=m.id+'-'+m.right
       if(!fit||next!==key){
         key=next;facing=m.front?'正面':perspective(m)
         const [yaw,pitch]=angles()
         view=camera(yaw*rad,pitch*rad)
         fit=bounds(envelope(m),view)
       }
       const {shapes,p}=model(m,t,preview)
       // Contact patches establish the ground plane.
       const patch=(x,z,r,d,color)=>shapes.push({a:[x,-3,z],b:[x,-2,z],profile:[[0,0],[0,1],[1,1],[1,0]],color,across:[0,0,1],r,d})
       if(p.H[1]>84)patch((p.A1[0]+p.A2[0])/2,(p.A1[2]+p.A2[2])/2,40,52,0xc1d4dd)
       for(const foot of [p.A1,p.A2]){
         if(foot[1]>41)continue
         patch(foot[0]+6,foot[2],13,23,0xa7bdc9)
       }
       draw(shapes,view,fit,canvas.clientWidth,canvas.clientHeight,1)
       return true
     }catch(error){
       console.warn('3D 视图无法显示，已切换为平面演示',error)
       state.angle='flat';set();return false
     }
   }
 }
}
