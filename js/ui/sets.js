import { blocks, bigRest, restText } from '../lib/sets.js'
import { esc } from './dom.js'
import { formatDuration, readable } from '../lib/time.js'

export function restLabel(rows,i){
  const r=rows[i]
  if(!r.setNo)return r.restSec?'休'+restText(r.restSec):''
  if(!rows.slice(i+1).some(r=>r.change!=='removed'))return '末趟'
  return (bigRest(rows,i)?'大组间歇 ':'休 ')+restText(r.restSec)
}

export function setHeading(rows,i,results=false){
  const r=rows[i]
  if(!r.setNo||rows[i-1]?.setNo===r.setNo)return ''
  const group=blocks(rows.slice(i))[0].rows.filter(row=>row.change!=='removed')
  const times=group.map(x=>x.timeSec).filter(x=>x!=null)
  const mean=results&&group.length&&times.length===group.length?' · 平均 '+formatDuration(times.reduce((a,b)=>a+b,0)/times.length):''
  return `<div class="set-heading">第 ${esc(r.setNo)} 大组 · ${group.length} 趟${mean}</div>`
}

export function setPreview(rows){
  if(!rows.some(r=>r.setNo))return ''
  const parts=blocks(rows)
  const meters=rows.reduce((sum,r)=>sum+r.distanceM,0)
  const seconds=rows.slice(0,-1).reduce((sum,r)=>sum+r.restSec,0)
  const total=rows.slice(0,-1).every(r=>r.restSec>0)?' · 共休 '+restText(seconds):''
  return `<div class="set-preview">
    <strong>${parts.filter(p=>p.setNo).length} 大组 · ${meters.toLocaleString('zh-CN')} 米${total}</strong>
    ${parts.map(({setNo,start,rows:group})=>{
      const last=start+group.length-1
      const uniform=group.every(r=>r.label===group[0].label)
      const gap=group.slice(0,-1).every(r=>r.restSec===group[0].restSec)?restText(group[0].restSec):'分趟设置'
      return `<div class="set-block">
        <div class="row wrap"><b class="grow">${setNo?'第 '+esc(setNo)+' 大组':'其他训练'}</b><b>${group.length} × ${uniform?esc(readable(group[0].label)):'混合距离'}</b></div>
        <div class="set-track">${group.map((_,j)=>'<span>'+(start+j+1)+'</span>').join('')}</div>
        ${group.length>1?'<small>组内休 '+esc(gap)+' · '+(group.length-1)+' 次</small>':''}
      </div>
      ${bigRest(rows,last)?'<div class="set-break">第 '+(last+1)+' 趟后 · 大组间歇 '+esc(restText(group.at(-1).restSec))+'</div>':''}`
    }).join('')}
  </div>`
}
