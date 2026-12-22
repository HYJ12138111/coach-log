import { parseDuration, readable } from './time.js'

export const sum = values => values.length && values.every(Number.isFinite)
  ? Math.round(values.reduce((a,b)=>a+b,0)*100)/100 : null
const positive = x => Number.isFinite(x) && x>0
export const isRun = r => r.kind==='timed' && !r.exerciseType && r.change!=='removed'
export function validLaps(laps){
  return Array.isArray(laps) && laps.length>0 && laps.length<=200 &&
    laps.every((x,i)=>positive(x?.timeSec) && Number.isInteger(x.distanceM) &&
      (x.distanceM===1000 || (i===laps.length-1 && x.distanceM>0 && x.distanceM<1000)))
}

// Each item is measured separately. Never reconstruct pace from a planned duration.
export function parseLaps(input){
  if(!input.trim())return null
  const parts=input.trim().split(/[\s、，,;；]+/).filter(Boolean)
  const laps=parts.map((part,i)=>{
    const m=part.match(/^(\d{1,3})(?:米|m)[=＝](.+)$/i)
    const timeSec=parseDuration(m?m[2]:part)
    if(!timeSec || (m && (!Number(m[1]) || i!==parts.length-1)))
      throw Error('请检查第 '+(i+1)+' 段。只在最后一段用 400m=1:58 这样的写法。')
    return {distanceM:m?Number(m[1]):1000,timeSec}
  })
  if(!validLaps(laps))throw Error('请填 1–200 个分段。')
  return laps
}

export function analyze(s){
  const active=s.reps.filter(r=>r.change!=='removed')
  const runs=active.filter(isRun)
  if(!runs.length)return null
  const gaps=runs.slice(0,-1)
  const consecutive=new Set(active.filter((r,i)=>active[i+1]&&isRun(active[i+1])))
  const km=runs.length>1 && gaps.every(r=>consecutive.has(r) && r.distanceM===1000 && !r.setNo &&
    (r.actualRestSec??r.restSec)===0) && runs.at(-1).distanceM>0 && runs.at(-1).distanceM<=1000
  const sets=new Map()
  const rows=runs.map((r,i)=>{
    const dist=validLaps(r.laps)?sum(r.laps.map(x=>x.distanceM)):positive(r.distanceM)?r.distanceM:null
    const set=Number.isSafeInteger(r.setNo)&&r.setNo>0?r.setNo:0
    sets.set(set,(sets.get(set)||0)+1)
    const tag=set?set+'·'+sets.get(set):String(i+1)
    const text=km?(dist===1000?tag+' km':'末段 '+dist+' m'):
      (set?'第 '+set+' 组第 '+sets.get(set)+' 趟':'第 '+tag+' 趟')+' · '+(dist?dist+' m':'计划 '+readable(r.label))
    return {tag,text,dist,set,time:positive(r.timeSec)?r.timeSec:null,
      rest:i<gaps.length && consecutive.has(r) && Number.isFinite(r.actualRestSec) && r.actualRestSec>=0?r.actualRestSec:null}
  })
  // Retain omitted slots in the key so a skipped rep never shifts subsequent matches.
  const key=JSON.stringify([km,s.reps.filter(r=>r.kind==='timed'&&!r.exerciseType).map(r=>
    [r.setNo||0,r.distanceM||String(r.label),r.change==='removed',r.restSec||0])])
  const groups=[summarize(rows,km,key+JSON.stringify(rows.map(r=>r.dist)))]
  runs.forEach((r,i)=>{
    if(!validLaps(r.laps))return
    const laps=r.laps.map(({distanceM:dist,timeSec:time},j)=>({
      tag:String(j+1),text:dist===1000?(j+1)+' km':'末段 '+dist+' m',dist,time,rest:null,set:0
    }))
    const data=summarize(laps,true,key+'#'+i)
    data.source=i
    groups.push(data)
  })
  return {s,groups}
}

function summarize(rows,km,key){
  const distance=sum(rows.map(r=>r.dist))
  const mixed=new Set(rows.map(r=>r.dist)).size>1
  const total=sum(rows.map(r=>r.time))
  const rate=!!distance && (km||mixed||rows.length===1)
  const rest=km?null:sum(rows.slice(0,-1).map(r=>r.rest))
  const main=total==null?null:rate?total*1000/distance:mixed?null:total/rows.length
  const name=km?'每公里':rows.some(r=>r.set)?'分组间歇':mixed?'混合跑段':rows.length===1?'跑段用时':distance?'同距多趟':'计时跑段'
  return {key,rows,km,name,rate,total,rest,main,distance,
    elapsed:sum([total,rest]),mainLabel:rate?'平均配速':rows.length===1?'实际用时':'平均每趟'}
}

// Only show like-for-like rows. A shorter final lap must not stand for a kilometre.
export function align(groups){
  const a=groups[0]
  return a.rows.flatMap((r,i)=>groups.every(g=>g.rows[i]?.dist===r.dist && g.rows[i]?.set===r.set)
    ? [{...r,i,times:groups.map(g=>g.rows[i].time)}] : [])
}
