import { parseLaps, validLaps, sum } from '../lib/splits.js'
import { formatDuration, parseDuration } from '../lib/time.js'
import { esc } from './dom.js'

export function lapFields(r){
  if(r.kind!=='timed'||r.exerciseType)return ''
  const saved=validLaps(r.laps)
  const planned=parseDuration(r.label)
  if(!saved && (r.distanceM ? r.distanceM<1000 : planned!=null && planned<240))return ''
  const value=saved?r.laps.map(x=>(x.distanceM===1000?'':x.distanceM+'m=')+formatDuration(x.timeSec)).join(' '):''
  return `<details class="lap-input" ${saved?'open':''}><summary>每公里分段${saved?' · 已录入 '+r.laps.length+' 段':'（选填）'}</summary>
    <p>依次填每公里用时，用空格或换行隔开。末段不足一公里可写 400m=1:58。实际用时留空时自动合计。</p>
    <textarea name="laps" aria-label="每公里实测用时" placeholder="5:18 5:12 5:09 400m=1:58" maxlength="3400">${esc(value)}</textarea></details>`
}
export function lapResult(box,r,timeSec){
  const field=box.querySelector('[name=laps]')
  if(!field||r.kind!=='timed')return {timeSec,laps:null}
  try{
    const laps=parseLaps(field.value)
    if(!laps)return {timeSec,laps:null}
    const total=sum(laps.map(x=>x.timeSec))
    const before=validLaps(r.laps)?sum(r.laps.map(x=>x.timeSec)):null
    if(timeSec==null || (timeSec===before && total!==before))timeSec=total
    if(Math.abs(timeSec-total)>Math.max(1,laps.length*.5))
      throw Error('分段合计 '+formatDuration(total)+'，与实际用时不符。请核对，或清空该组实际用时后自动合计。')
    return {timeSec,laps}
  }catch(err){
    field.closest('details').open=true
    field.focus()
    throw err
  }
}
