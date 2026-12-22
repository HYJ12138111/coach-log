export function parseDistance(label) {
  const m = label.trim().match(/^(\d+(?:\.\d+)?)\s*(m|米|km|公里|千米)$/i)
  if (!m) return null
  const n = Number(m[1])
  const isKm = /^(km|公里|千米)$/i.test(m[2])
  return { distanceM: Math.round(isKm ? n * 1000 : n), label: `${m[1]}${isKm ? 'km' : 'm'}` }
}

export function blocks(rows){
  const result=[]
  rows.forEach((r,i)=>{
    const prev=result.at(-1)
    if(prev&&prev.setNo===r.setNo)prev.rows.push(r)
    else result.push({setNo:r.setNo,start:i,rows:[r]})
  })
  return result
}

export function bigRest(rows,i){
  if(!rows[i]?.setNo||rows[i].change==='removed')return false
  let j=i+1
  while(rows[j]?.change==='removed')j++
  return !!rows[j]?.setNo&&rows[i].setNo!==rows[j].setNo
}

export function restText(sec){
  if(!sec)return '未设'
  return sec%60===0?(sec/60)+'分':sec+'秒'
}

export function compactSets(rows){
  const parts=blocks(rows)
  if(parts.length<2||!parts.every(p=>p.setNo))return ''
  const first=parts[0].rows
  const small=first.length>1?first[0].restSec:0,large=first.at(-1).restSec
  if(!parts.every((p,i)=>p.rows.length===first.length&&p.rows.every((r,j)=>
    r.label===first[0].label&&r.restSec===(j<first.length-1?small:i<parts.length-1?large:0))))return ''
  return [parts.length+'×('+first.length+'×'+first[0].label+')',small?'组内休'+restText(small):'',large?'大组间休'+restText(large):''].filter(Boolean).join(' ')
}
