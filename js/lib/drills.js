// Joint positions share the strength viewer's space: forward X, up Y, lateral Z.
// Each custom clip is a short demonstration loop, independent of the prescribed dose.
import { moves } from './exercises.js'
import { add, sub, unit, mul, mix, dot, cross, Z } from './mesh.js'

const tau=Math.PI*2, rad=Math.PI/180
const sin=x=>Math.sin(tau*x), cos=x=>Math.cos(tau*x)
const cycle=x=>x-Math.floor(x)
const ease=x=>(1-cos(Math.min(1,Math.max(0,x))*.5))/2
const shift=(p,x,y,z=0)=>add(p,[x,y,z])
const link=(p,length,degrees)=>shift(p,length*Math.sin(rad*degrees),-length*Math.cos(rad*degrees))
const orange=0xf46f34, steel=0x48687a, pale=0xbed5df, teal=0x238b99

// Two equal segments with a preferred bend direction. Limit reach before solving.
function limb(p,start,middle,end,i,target,length,pole){
  const a=p[start+i], delta=sub(target,a), axis=unit(delta)
  const half=Math.min(length-.025,Math.hypot(...delta)/2)
  const bend=unit(sub(pole,mul(axis,dot(axis,pole))))
  p[end+i]=add(a,mul(axis,half*2))
  p[middle+i]=add(add(a,mul(axis,half)),mul(bend,Math.sqrt(length*length-half*half)))
}
function leg(p,i,x,y,pitch=0,z=p['H'+i][2]){
  limb(p,'H','K','A',i,[x,y,z],66,[1,0,0])
  p['D'+i]=[Math.cos(rad*pitch),-Math.sin(rad*pitch),0]
}
function reach(p,i,target,pole=[-1,-1,0]){
  limb(p,'S','E','W',i,target,42,pole)
}
function arm(p,i,swing,bend=90,spread=4){
  const side=i===1?1:-1
  p['E'+i]=shift(link(p['S'+i],43,swing),0,0,side*spread)
  p['W'+i]=link(p['E'+i],40,swing+bend)
}
function body(height,lean=0,x=0){
  const H=[x,height,0], S=link(H,81,180-lean), up=unit(sub(S,H))
  const headDir=unit([Math.sin(lean*rad*.54),1,0])
  const p={H,S,up,headDir,head:add(S,mul(headDir,31)),across:Z,forward:unit(cross(up,Z))}
  for(const i of [1,2]){
    const side=i===1?1:-1
    p['H'+i]=shift(H,0,0,side*13)
    p['S'+i]=shift(S,0,0,side*26)
    arm(p,i,-6,14)
    leg(p,i,x,14)
  }
  return p
}
function wall(g,x,z=0){
  for(const side of [-1,1])g.rod([x,0,z+side*50],[x,217,z+side*50],2,pale)
  for(const y of [5,90,166,215])g.rod([x,y,z-50],[x,y,z+50],2,pale)
}
function stand(id,u){
  const v=ease(Math.min(u,1-u)*3), swing=sin(u)
  if(id==='hipflex'){
    const p=body(73,2,8*v)
    leg(p,1,67,14)
    p.K2=[-5,9,-13];p.A2=[-70,9,-13];p.D2=[-.86,-.51,0]
    arm(p,2,171*v,9)
    reach(p,1,[51,86,21])
    p.props=g=>g.box([0,-1,0],207,2,92,pale)
    return p
  }
  if(id==='wall'){
    const p=body(133,37), x=p.S[0]+78
    p.headDir=p.up;p.head=add(p.S,mul(p.up,31))
    for(const i of [1,2]){
      const f=cycle(u+(i-1)*.5), k=ease((f-.12)/.14)-ease((f-.62)/.14)
      leg(p,i,-81+143*k,29+36*k+10*4*k*(1-k),44*(1-k))
      reach(p,i,[x,166,p['S'+i][2]],[0,-1,0])
    }
    p.props=g=>wall(g,x+4)
    return p
  }
  if(id==='slsquat'){
    const p=body(144-19*v,4+16*v,-14*v)
    leg(p,1,0,14);leg(p,2,35+13*v,34)
    for(const i of [1,2])arm(p,i,45+30*v,12)
    return p
  }
  if(id==='shake'){
    const p=body(144), shrug=ease((u-.42)*4)-ease((u-.68)*13)
    for(const i of [1,2]){
      p['S'+i][1]+=shrug*10+sin(u*9)*2
      arm(p,i,-6+sin(u*9)*4,12+cos(u*9)*10,7)
    }
    return p
  }
  const p=body(144,id==='bandrow'?5:0)
  if(id==='slarm')leg(p,2,-18,53,27)
  for(const i of [1,2]){
    const sign=i===1?1:-1
    if(id==='pallof')reach(p,i,shift(p.S,26+53*v,-16,sign*5),[-1,-1,.35*sign])
    else if(id==='bandrow')reach(p,i,shift(p.S,80-61*v,-8-23*v,sign*28),[-1,-1,.2*sign])
    else arm(p,i,-7+46*sign*swing,90,3)
  }
  if(id==='bandrow'||id==='pallof')p.props=g=>{
    const anchor=id==='pallof'?[48,208,-126]:[150,209,0]
    g.rod([anchor[0],0,anchor[2]],shift(anchor,0,14),3,steel)
    for(const hand of [p.W1,p.W2])g.rod(anchor,hand,2.4,orange)
  }
  return p
}

// Periodic cubic interpolation of ankle paths, relative to the moving pelvis.
function path(points,u){
  const n=points.length,k=cycle(u)*n,i=Math.floor(k),t=k-i
  const at=j=>points[(i+n+j)%n]
  return at(0).map((b,a)=>{
    const prev=at(-1)[a],c=at(1)[a],next=at(2)[a]
    return b+.5*t*(c-prev+t*(2*prev-5*b+4*c-next+t*(3*(b-c)+next-prev)))
  })
}
const run=[[15,16,3],[-14,14,0],[-44,27,31],[-67,59,56],[-55,92,64],[-8,91,39],[43,75,12],[53,41,0]]
const quick=[[4,17,6],[-7,16,4],[-16,23,18],[-20,35,28],[-12,43,25],[4,45,18],[15,37,6],[13,24,4]]
const high=[[5,17,5],[-9,16,4],[-19,26,22],[-23,59,38],[3,88,22],[40,89,8],[62,81,0],[39,45,3]]
const heel=[[6,17,6],[-9,16,4],[-26,28,24],[-52,71,55],[-61,112,74],[-37,96,56],[-6,63,20],[11,30,7]]
const march=[[0,15,0],[-6,16,4],[-12,23,18],[-14,24,23],[-12,26,27],[24,70,8],[64,85,0],[42,47,2]]
const wheel=[[0,16,4],[-31,36,25],[-48,85,61],[-13,112,49],[37,101,21],[65,80,0],[102,69,-4],[62,38,3]]
function gait(id,u){
  const skip=id==='askip', walk=id==='amarch'||skip
  const transition=['smalltoacc','strides','fatigue','lastcue'].includes(id)
  const t=transition?cycle(4*u-.12*sin(u)):u
  const build=transition?ease(u*2.2)*ease((1-u)*4):1
  const power=id==='smallstep'?0:transition?build:1
  const lift=walk?5-5*cos(2*t)+(skip?14*Math.max(0,-cos(2*t)):0):0
  const h=walk?143+lift:141-6*sin(2*t)*(.45+.55*power)
  const p=body(h,walk?1:id==='resisted'?17:id==='hill'?10:id==='highknee'?2:5)
  const pattern=walk?march:id==='highknee'?high:id==='buttkick'?heel:run
  for(const i of [1,2]){
    const side=i===1?1:-1,f=cycle(t+(i-1)*.5)
    const effort=id==='smalltoacc'?power:transition ? .6+.4*power : power
    let [x,y,a]=mix(path(quick,f),path(pattern,f),effort)
    if(id==='straightleg'){
      const angle=25*cos(f+.2)
      x=130*Math.sin(angle*rad);y=h-130*Math.cos(angle*rad);a=1
    }
    if(id==='wheel') [x,y,a]=i===1?path(wheel,f):[0,15+11*(1-cos(2*t)),12]
    if(skip)y+=Math.max(0,lift-10)
    if(id==='hill')y+=x*.065
    if(id==='resisted')x-=12
    leg(p,i,x,Math.max(14+Math.sin(a*rad)*22,y),a,side*(id==='line'?12:10))
    const scale=(id==='curve'?(i===1?1.18:.78):1)*(id==='hill'?1.13:1)
    arm(p,i,-7+scale*(23+22*effort)*sin(f+.04),87+5*sin(f),4)
  }
  if(walk){
    // Keep a forefoot grounded throughout the march. Only the skip has flight.
    const clearance=Math.min(...[1,2].map(i=>{
      const [x,y]=p['D'+i]
      return p['A'+i][1]-13.5*x+26*y
    }))
    const delta=(skip?Math.max(0,lift-10):0)-clearance
    for(const k of ['H','S','head','H1','H2','A1','A2','K1','K2','S1','S2','E1','E2','W1','W2'])p[k][1]+=delta
  }
  if(id==='curve'){
    // Lean the entire chain about the stance foot.
    const a=-8*rad
    for(const [k,[x,y,z]] of Object.entries(p))p[k]=[x,y*Math.cos(a)-z*Math.sin(a),y*Math.sin(a)+z*Math.cos(a)]
  }
  if(id==='barefoot')p.bare=true
  p.props=g=>track(g,p,id,t)
  return p
}
function track(g,p,id,t){
  if(id==='carry')for(const w of [p.W1,p.W2])g.rod(shift(w,0,-12),shift(w,0,12),2.7,orange)
  if(id==='line') {
    g.box([0,-5,0],235,3,92,teal)
    g.box([0,-3,0],235,2,6,0xffffff)
  }
  if(id==='curve')for(let i=-5;i<5;i++){
    const pt=n=>[n*24,-4,45-n*n*1.6]
    g.rod(pt(i),pt(i+1),2.7,teal)
  }
  if(id==='hill')for(const z of [-38,38])g.rod([-122,-12,z],[122,4,z],2.5,steel)
  if(id==='barefoot')g.box([0,-4,0],211,3,93,0x82af77)
  if(id==='resisted')for(const z of [-18,18])g.rod(shift(p.H,0,4,z),[-137,158,0],3,orange)
  if(id==='markers')for(let i=-1;i<=1;i++){
    const x=90*(i+.5-cycle(2*t+.5))
    g.rod([x,0,-28],[x,5,-28],12,orange,7)
  }
  if(id==='lookrun'){
    g.rod([150,0,-20],[150,217,-20],2,steel)
    g.box([150,205,-20],7,23,28,orange)
  }
  if(id==='metronome')for(const sign of [-1,1]){
    const active=sign===(t<.5?1:-1)
    g.ball([0,0,sign*35],10,active?orange:pale,undefined,3)
  }
}

function circleAtWall(u){
  const p=body(144,3)
  leg(p,1,...path(wheel,u))
  reach(p,2,[26,182,-92],[0,-1,0])
  arm(p,1,-8+42*cos(u),90)
  p.props=g=>{
    for(const x of [-35,75])g.rod([x,0,-96],[x,205,-96],2,pale)
    g.rod([-35,182,-96],[75,182,-96],3,steel)
  }
  return p
}
function calf(u,bent,single){
  const lift=u<.25?ease(u*4):1-ease((u-.25)/.75)
  const a=-12+53*lift, x=12-23*Math.cos(a*rad), y=28+(a<0?11:24)*Math.sin(a*rad)+14*Math.cos(a*rad)
  const p=body(y+(bent?126:131),0,x)
  for(const i of [1,2]){
    leg(p,i,x,y,a)
    if(i===2&&single)leg(p,i,x-36,y+41,36)
  }
  reach(p,2,[67,193,-26],[0,-1,0])
  p.props=g=>{g.box([34,14,0],68,28,95,pale);wall(g,70)}
  return p
}
function rope(u){
  const jump=Math.max(0,1-((u-.5)/.32)**2)
  const p=body(143+17*jump,2)
  for(const i of [1,2]){
    leg(p,i,0,15+19*jump,4+21*jump)
    reach(p,i,[16,154+17*jump,(i===1?1:-1)*53],[-1,-1,0])
  }
  p.props=g=>{
    let prev=p.W1
    for(let j=1;j<=22;j++){
      const f=j/22,w=Math.sin(Math.PI*f),v=sin(u),c=cos(u)
      const next=shift(mix(p.W1,p.W2,f),w*171*v,w*c*(c>0?142:166))
      g.rod(prev,next,1.7,orange);prev=next
    }
  }
  return p
}

function clip(id,labels,seconds,pose,options={}){
  const phases=labels.split(' ').map((label,i,all)=>[label,seconds/all.length])
  return {id:'drill_'+id,sec:seconds,phases,pose:t=>pose(t/seconds),...options}
}
const reuse=(key,options={})=>({...moves[key],...options})
const standard={
  deadbug:'dead',goblet:'goblet',bss:'bulgarian',trapdl:'ref_tbdl',sldl:'hingeone',
  sidelying:'sideleg',monster:'bandtravel',pogo:'pogo',bound:'ref_bound',hurdlehops:'minihops'
}
const stationary={
  hipflex:['卷收骨盆 保持 还原',6],pallof:['推直 抗旋 收回',6],bandrow:['拉向肋骨 夹背 还原',4],
  slsquat:['下蹲 稳住 起身',4],mirrorarm:['右臂前摆 左臂前摆',1.6],slarm:['右臂前摆 左臂前摆',1.6],
  shake:['抖动 耸肩 放松',3]
}
const running={
  amarch:['支撑 提踵 抬膝 下踩',2.4],askip:['踏地 弹跳 提膝 下踩',1.3],
  highknee:['落地 折叠 提膝 下压',.75],straightleg:['下扒 后摆 前摆 落地',1],
  smallstep:['点地 回收',.75],buttkick:['着地 收腿 踢臀 还原',.84],
  wheel:['折叠 提膝 前伸 下扒',1.5],carry:['前摆 后摆',1],
  strides:['加速 快跑 放松',3.6],metronome:['右脚落地 左脚落地',.8],
  markers:['右脚落地 左脚落地',.86],smalltoacc:['小步 过渡 加速 放松',3.6],
  line:['右脚落地 左脚落地',.96],lookrun:['支撑 腾空',.98],barefoot:['落地 送髋',1],
  hill:['蹬伸 回收',.94],resisted:['推地 送髋',1],curve:['外侧支撑 内侧支撑',.92],
  fatigue:['提速 稳住 放松',3.6],lastcue:['进入末段 听口令 保持姿势',3.6]
}
const context={
  metronome:'橙点表示左右脚交替，演示速度不代表目标步频。',
  curve:'从正面看整体内倾和两臂摆幅。弯道仅作方向参照。',
  lastcue:'示意末段跑姿，实际口令见下方。',fatigue:'示意末段跑姿，疲劳条件和训练量见下方。',
  markers:'观察落脚与标志碟的关系。图中间距不按比例。',
  barefoot:'草地动作示意，场地要求见下方。'
}
export function drillClips(id){
  if(standard[id])return [reuse(standard[id])]
  if(id==='bridge')return ['bridge','onebridge'].map((key,i)=>reuse(key,{variant:i?'单腿':'双腿',sec:5,phases:[['抬髋',1],['保持',2],['下放',2]]}))
  if(id==='calf')return ['直膝','屈膝','单腿'].map((variant,i)=>clip(id+i,'提起 慢落',4,u=>calf(u,i===1,i===2),{variant,phases:[['提起',1],['慢落',3]]}))
  if(id==='hop')return [reuse('singlepogo',{variant:'原地'}),reuse('ref_slhop',{variant:'向前'})]
  if(id==='hoplanding')return [reuse('hopstick',{travel:56})]
  if(id==='sideplank')return [reuse('sideplank',{sec:6,phases:[['抬髋',2],['保持',2],['还原',2]]})]
  if(id==='suitcase')return [reuse('ref_suitcase',{sec:2,phases:[['迈步',1],['换步',1]]})]
  if(id==='wall')return [clip(id,'提膝 换腿 提膝 换腿',2,u=>stand(id,cycle(u+.25)),{
    phases:[['右膝提起',.74],['换左腿',.26],['左膝提起',.74],['换右腿',.26]]
  })]
  if(id==='wallcycle')return [clip(id,'折叠 提膝 前伸 下扒',2,circleAtWall)]
  if(id==='rope')return [clip(id,'摇绳 起跳 过绳 落地',.7,rope)]
  const [labels,duration]=stationary[id]||running[id]
  const build=stationary[id]?stand:gait
  const demo=clip(id,labels,duration,u=>build(id,u),{
    front:['mirrorarm','slarm','shake','slsquat','line','curve'].includes(id),
    context:context[id],
    stops:({amarch:[.035,.235,.745,.93],askip:[.025,.25,.745,.93],highknee:[.01,.42,.72,.91],wheel:[.3,.55,.75,.93]})[id]
  })
  const cuts=({amarch:[0,.12,.5,.82,1],wheel:[0,.38,.62,.82,1]})[id]
  if(cuts)demo.phases.forEach((part,i)=>{part[1]=(cuts[i+1]-cuts[i])*duration})
  return [demo]
}
