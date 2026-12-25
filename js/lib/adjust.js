import { cleanRep, editRep, removeRep, addRep } from './model.js'
import { parseDistance } from './sets.js'

const recorded = r => r.done || r.timeSec!=null || r.actualRestSec!=null ||
  r.hrEnd!=null || r.hrRecover!=null || r.laps?.length || r.note?.trim()
const same = (a,b) => a.label===b.label && a.distanceM===b.distanceM &&
  a.kind===b.kind && a.exerciseType===b.exerciseType && a.setNo===b.setNo && a.target===b.target

// A different final rest is a transition to the next block, not another repeat.
export function segments(rows, running=-1) {
  const all=[]
  const visible=rows.flatMap((r,i)=>r.change==='removed'?[]:[i])
  for(let p=0;p<visible.length;){
    const first=visible[p], r=rows[first], locked=first===running||!!recorded(r)
    const indices=[first]
    while(p+1<visible.length){
      const next=visible[p+1]
      if(next!==visible[p]+1 || !same(r,rows[next]) || rows[visible[p]].restSec!==r.restSec ||
        next===running || (locked!==!!recorded(rows[next])) || first===running)break
      indices.push(next)
      p++
    }
    const last=rows[indices.at(-1)], after=rows[visible[p+1]]
    const boundary=r.setNo && after?.setNo && r.setNo!==after.setNo
    const prior=rows[first-1]
    const rest=indices.length===1&&prior&&prior.setNo===r.setNo&&prior.kind===r.kind&&prior.change!=='removed'&&(boundary||!after)&&!locked?
      prior.restSec:r.restSec
    all.push({indices,locked,running:first===running,base:cleanRep(r),target:r.target,
      count:indices.length,rest,gap:last.restSec,boundary:!!boundary,
      separate:!!boundary||!!after&&(!same(last,after)||last.restSec!==rest),
      last:!after})
    p++
  }
  return all
}

function number(raw,name,limit){
  const n=Number(raw)
  if(!String(raw).trim()||!Number.isSafeInteger(n)||n<0||n>limit)
    throw Error(name+'应为 0 到 '+limit+' 的整数')
  return n
}

export function changesFor(part,values){
  const {base}=part
  const count=number(values.count,'组数',240)
  if(!count)return []
  const rest=number(values.rest,'组内间歇',86400)
  const gap=part.separate?number(values.gap,'段后间歇',86400):part.last&&(part.gap!==part.rest||part.gap===0)?part.gap:rest
  const name=values.label.trim()
  if(!name)throw Error('请填写训练内容')
  const simple=parseDistance(base.label)
  const distance=parseDistance(name)||(/^\d+$/.test(name)&&simple?parseDistance(name+'m'):null)
  if(distance&&!(distance.distanceM>0&&distance.distanceM<=1000000))throw Error('请填写有效距离')
  if(simple&&!distance)throw Error('距离示例为 300m 或 1km')
  const label=name===base.label?name:distance?.label||name
  if(base.distanceM&&!simple&&name!==base.label&&!distance&&values.distanceM==null)throw Error('请填写对应的距离')
  const meters=distance?.distanceM??(values.distanceM!=null?number(values.distanceM,'距离',1000000):base.distanceM)
  if(meters===0)throw Error('距离应为正数')
  return Array.from({length:count},(_,i)=>({
    ...base,label,distanceM:meters,
    restSec:i===count-1?gap:rest
  }))
}

// Apply from the bottom so a removed blank row never shifts another edit's index.
export function reviseSession(session,edits,extra,now){
  let next=session
  const mapping=session.reps.map((_,i)=>i)
  const original=session.reps.filter(r=>r.change!=='removed').length
  const total=edits.reduce((n,e)=>n+e.rows.length-e.indices.length,original+extra.length)
  if(total<1)throw Error('请至少保留一组训练')
  if(total>Math.max(240,original))throw Error('单堂课最多 240 组')
  for(const {indices,rows} of [...edits].reverse()){
    const start=indices[0]
    for(let j=indices.length-1;j>=0;j--){
      const i=indices[j], r=session.reps[i]
      if(recorded(r)||r.change==='removed')throw Error('已有记录的组不能批量修改')
      if(j>=rows.length){
        next=removeRep(next,i,now)
        if(r.origin===null)mapping.splice(i,1)
      }else if(JSON.stringify(cleanRep(r))!==JSON.stringify(cleanRep(rows[j]))){
        next=editRep(next,i,rows[j],now)
      }
    }
    for(let j=indices.length;j<rows.length;j++){
      next=addRep(next,rows[j],start+j,now)
      mapping.splice(start+j,0,-1)
    }
  }
  const shift=next.reps.reduce((n,r)=>Math.max(n,r.setNo||0),0)
  for(const r of extra){
    next=addRep(next,r.setNo?{...r,setNo:r.setNo+shift}:r,next.reps.length,now)
  }
  return {next,indexOf:old=>mapping.indexOf(old)}
}

// More work at the end of a lesson. Its sets count on from those already there.
export function appendRows(session,rows,now){
  if(!rows.length)throw Error('还没有要加的内容')
  return reviseSession(session,[],rows,now).next
}

// Change the order of a lesson without a plan. A long recovery belongs at the set boundary,
// even when its rep moves. null: there is nothing to move.
export function moveRep(session,from,to,now){
  if(from===to||!session.reps[from]||!session.reps[to])return null
  const order=session.reps.map((_,i)=>i)
  order.splice(to,0,...order.splice(from,1))
  const reps=order.map((old,i)=>{
    const {setNo,...rep}=session.reps[old],slot=session.reps[i]
    if(!setNo&&!slot.setNo)return session.reps[old]
    return {...rep,restSec:slot.restSec,...(slot.setNo?{setNo:slot.setNo}:{})}
  })
  return {next:{...session,reps,updatedAt:now.toISOString()},indexOf:old=>order.indexOf(old)}
}

// Persist only the plan changes with a dated lesson. Never copy results between sessions.
export function lessonRows(session){
  return session.reps.map(r=>({...cleanRep(r),origin:r.origin,...(r.change==='removed'?{skip:true}:{})}))
}

export function applyLesson(session,lesson,now){
  if(!Array.isArray(lesson?.rows)||!lesson.rows.length)return session
  const reps=[]
  const seen=new Set()
  for(const row of lesson.rows){
    if(!row?.label)continue
    const i=row.origin
    if(Number.isInteger(i)&&session.reps[i]&&!seen.has(i)){
      seen.add(i)
      let next=editRep(session,i,cleanRep(row),now)
      if(row.skip)next=removeRep(next,i,now)
      reps.push(next.reps[i])
    }else if(!row.skip)reps.push(addRep({...session,reps:[]},row,0,now).reps[0])
  }
  return reps.some(r=>r.change!=='removed')?{...session,reps}:session
}
