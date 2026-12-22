import {parseDuration,formatDuration} from './time.js'
import {blocks} from './sets.js'

export const days=['周一','周二','周三','周四','周五','周六','周日']
export const clock=n=>[Math.floor(n/3600),Math.floor(n/60)%60,Math.round(n)%60].map(x=>String(x).padStart(2,'0')).join(':')
export const timed=(type,sec)=>({type,unit:'时间',value:clock(sec)})
export const distance=m=>({type:'训练',unit:'距离',value:m/1000})
export const movement=()=>({type:'动作',name:'',unit:'次数',value:10,weight:0,sets:3,rest:60})
export const repeat=(count,parts)=>({type:'重复',count,parts,skip:true})
export const starter=(sport)=>sport!=='跑步'?[{...movement(),exerciseType:sport}]:[timed('热身',600),repeat(4,[distance(400),timed('恢复',90)]),timed('放松',600)]

export function fromRows(rows){
  const steps=[]
  for(const {rows:part} of blocks(rows)){
    let i=0
    while(i<part.length){
      const r=part[i]
      if(!r.distanceM)throw Error('请用距离和趟数录入跑步课')
      let j=i+1
      while(j<part.length&&part[j].distanceM===r.distanceM&&part[j-1].restSec===r.restSec)j++
      const run=distance(r.distanceM)
      if(j-i>1)steps.push(repeat(j-i,r.restSec?[run,timed('恢复',r.restSec)]:[run]))
      else steps.push(run)
      if(part[j-1].restSec&&part[j-1]!==rows.at(-1))steps.push(timed('恢复',part[j-1].restSec))
      i=j
    }
  }
  return steps
}
function check(n,max=999){
  if(!Number.isInteger(+n)||+n<1||+n>max)throw Error('请输入 1 至 '+max+' 的整数')
  return +n
}
export function build(d){
  const reps=[],bars=[]
  let seconds=0,meters=0,partial=false,setNo=0
  const multi=d.steps.filter(s=>s.parts).length>1
  let lastAction
  function add(s,group){
    const action=s.type==='动作'
    if(action&&lastAction?.exerciseType&&reps.length){
      reps.at(-1).restSec=+lastAction.rest
      seconds+=+lastAction.rest
    }
    lastAction=action?s:null
    const n=action?check(s.sets,50):1
    const sec=s.unit==='时间'?parseDuration(s.value):0
    const m=s.unit==='距离'?Math.round(+s.value*1000):0
    if(s.unit==='时间'&&(!sec||sec>86400))throw Error('请检查时间，支持 时:分:秒 或秒数')
    if(s.unit==='距离'&&!(m>0&&m<=200000))throw Error('请填写有效距离，单位为公里')
    if(s.unit==='次数')check(s.value,10000)
    if(action&&(!s.name.trim()||!(s.rest>=0&&s.rest<=86400)||!(s.weight>=0&&s.weight<=2000)))throw Error('请核对动作名称、重量和休息')
    const val=m?(m>=1000?m/1000+'km':m+'m'):sec?clock(Math.round(sec)):s.unit==='次数'?s.value+'次':'自由'
    const label=(action?s.name+(s.side?' 每侧':'')+' ':s.type==='训练'?'':s.type+' ')+val+(action&&+s.weight?' · '+s.weight+'kg':'')
    let target=''
    if(s.metric==='配速'){
      const a=parseDuration(s.low),b=parseDuration(s.high)
      if(!a||!b||a>b)throw Error('请按从快到慢输入配速，例如 3:00 至 3:10')
      const range=(a,b)=>a===b?a:a+'–'+b
      const split=pace=>formatDuration(pace*m/1000)
      target=m?'目标 '+range(split(a),split(b))+(b*m/1000<60?' 秒':'')+' · ':''
      target+=range(s.low,s.high)+'/km'
      if(m)seconds+=(a+b)*m/2000
    }else if(!sec)partial=true
    if(s.metric==='心率'&&!(+s.low>0&&+s.high<=250&&+s.low<=+s.high))throw Error('请核对心率上下限')
    if(s.metric==='心率')target='心率 '+s.low+'–'+s.high+' bpm'
    if(s.metric?.startsWith('%')&&s.goal)target=s.metric+' '+s.goal
    seconds+=sec*n*(s.side?2:1)+(action?(n-1)*s.rest:0)
    meters+=m*n
    if(sec&&s.type==='恢复'&&reps.length){
      reps.at(-1).restSec+=sec
      bars.push(12)
      return
    }
    for(let j=0;j<n;j++){
      if(reps.length>=240)throw Error('单节课最多 240 条记录，请拆分课程')
      reps.push({label,...(target?{target}:{}),distanceM:m||null,kind:s.type==='训练'||m?'timed':'check',restSec:j<n-1?+s.rest:0,
        ...(action&&s.exerciseType?{exerciseType:s.exerciseType}:{}),
        ...(group&&multi?{setNo:group}:{})})
      bars.push(action?50:s.type==='训练'?95:s.type==='恢复'?15:42)
    }
  }
  for(const s of d.steps){
    if(!s.parts){add(s,0);continue}
    if(!s.parts.length||s.parts.every(p=>p.type==='恢复'))throw Error('重复组中需要训练内容')
    const count=check(s.count,50)
    setNo++
    for(let i=0;i<count;i++)for(const [j,p] of s.parts.entries()){
      if(s.skip&&i===count-1&&j===s.parts.length-1&&p.type==='恢复')continue
      add(p,setNo)
    }
  }
  if(!reps.length)throw Error('请添加训练内容')
  if(reps.at(-1).restSec)reps.push({label:'恢复结束',distanceM:null,kind:'check',restSec:0})
  const est=d.estimate
  if(est&&(!Number.isFinite(est.time)||!Number.isFinite(est.km)))throw Error('请核对运动时间与距离')
  return {reps,bars,time:est?.time??Math.round(seconds),km:est?.km??meters/1000,load:d.load!==''&&d.load!=null?Number(d.load):null,partial:!est&&partial}
}

export function describe(steps){
  return steps.map(s=>{
    if(s.parts)return s.count+' × ('+describe(s.parts)+')'+(s.skip&&s.parts.at(-1)?.type==='恢复'?' 末趟不休':'')
    const value=s.unit==='自由'?'自由':s.value+(s.unit==='距离'?'km':s.unit==='次数'?'次':'')
    return (s.name||s.type)+(s.side?' 每侧 ':' ')+value+(s.sets?' × '+s.sets+'组'+(+s.weight?' · '+s.weight+'kg':'')+(+s.rest?' · 休'+s.rest+'秒':''):'')+(s.metric&&s.metric!=='不设置'?' '+(s.metric.startsWith('%')?s.metric+' '+s.goal:s.low+'–'+s.high+(s.metric==='配速'?'/km':' bpm')):'')
  }).join(' / ')
}
