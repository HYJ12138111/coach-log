import { parseDuration, localDate } from './time.js'
import { parseDistance, bigRest } from './sets.js'

// Normalize only the working copy. Never evaluate pasted text or alter the note.
function numberCN(word) {
  const digits='零一二三四五六七八九'
  const s=word.replace(/[〇]/g,'零').replace(/两/g,'二')
  if(!/[十百千万]/.test(s))return [...s].map(c=>digits.indexOf(c)).join('')
  let total=0,n=0
  for(const c of s){
    const weight={十:10,百:100,千:1000,万:10000}[c]
    if(weight){total+=(n||1)*weight;n=0}
    else n=digits.indexOf(c)
  }
  return String(total+n)
}

function normalize(raw){
  return raw.normalize('NFKC').toLowerCase()
    .replace(/′′|''/g,'秒').replace(/一共/g,'共')
    .replace(/([0-9零〇一二两三四五六七八九十百]+)点([零〇一二两三四五六七八九0-9]+)/g,'$1.$2')
    .replace(/([一二两三四五六七八九十\d]+)千米/g,'$1公里')
    .replace(/(\d)(?=[一二两三四五六七八九十]+大?组)/g,'$1,') // 4个300一组: not 3001
    .replace(/[零〇一二两三四五六七八九十百千万]+/g,numberCN)
    .replace(/(?:小组(?:之间|间(?=休|间))?|组内|每?趟之间|趟间(?=休|间|\d)|趟与趟之间)(?:的)?(?:间歇|休息|休|间隔)?/g,'小间歇')
    .replace(/(?:大组(?:之间|间(?=休|间))?|2组之间)(?:的)?(?:间歇|休息|休|间隔)/g,'大间歇')
    .replace(/大组之间(?=\d)/g,'大间歇')
    .replace(/(\d)组(?=间歇|间休|休息)/g,'$1组,')
    .replace(/[,，、；;。+＋\n]/g,',').replace(/组与组之间|组间休息|组间休|组间歇|组间间歇|趟间歇|间歇休息|间休|组休|间隔|组间/g,'间歇')
    .replace(/乘以|乘|[xX*✖]/g,'×').replace(/(\d)\s*['′’]\s*(\d)/g,'$1分$2').replace(/["″”]/g,'秒')
    .replace(/(\d+)\s*分(?:钟)?半/g,'$1分30秒').replace(/半分钟/g,'30秒')
    .replace(/(\d+)秒(\d{1,2})(?![0-9分秒米])/g,'$1.$2秒')
    .replace(/(\d+)\s*(?:个|趟|次|组)(?:的)?\s*(\d{3,5})(?![0-9.米mk公])/g,'$1组$2米')
    .replace(/(\d{2,5})\s*×\s*(\d{1,2})(?![0-9米mk])/g,'$1米×$2')
    .replace(/(\d{1,2})\s*×\s*(\d{3,5})(?![0-9米mk])/g,'$1组$2米')
    .replace(/(\d{3,5})(?:跑了|跑|做了)?(\d{1,2})(?:组|趟|次|个)/g,(v,a,b)=>/跑|做/.test(v)?a+'米×'+b:v)
    .replace(/(\d)\s*k(?!m)/g,'$1km')
    .replace(/(\d)\s+(?=\d)/g,'$1,').replace(/\s+/g,'')
    .replace(/(\d{1,2}(?:个|次|趟|组)\d+(?:米|m|km|公里)),?(?:为|是)?1大?组,?(?:共|跑|做|共跑)?(\d{1,2})大?组/g,'轮$2,$1')
    .replace(/(\d+)(?:个|次|趟)1大?组/g,'每组$1趟')
    // The distance can be stated twice: a total, then the same distance per set.
    .replace(/(\d+(?:个|次|趟|组|×)(\d+(?:\.\d+)?(?:米|km|m|公里)),?(?:(?:分成|分为|分|共)?\d+大?组跑?,?)?(?:每|1)大?组跑?\d+(?:个|次|趟|×))\2/g,'$1')
    .replace(/(\d{1,2})大?组,?(?=\d+(?:个|次|趟|×)\d+(?:米|km|m|公里))/g,'轮$1,')
    .replace(/(\d{1,2})(?:大?组(?:跑)?,?每大?组(?:跑)?|×\()(?=\d+(?:(?:个|次|组|趟|×)\d+)?(?:米|m|km|公里))/g,'轮$1,')
}

const duration=/\d{1,3}:\d{1,2}(?::\d{1,2})?(?:\.\d+)?|\d+(?:\.\d+)?小时(?:\d+分(?:钟)?)?(?:\d+秒)?|\d+(?:\.\d+)?分(?:钟)?(?:\d+(?:\.\d+)?秒?)?|\d+(?:\.\d+)?(?:秒|s|min)?/g
function seconds(token){
  if(token.includes(':'))return parseDuration(token)
  const tail=token.match(/分(?:钟)?([\d.]+)秒?$/)
  if(tail&&Number(tail[1])>=60)return null
  if(/小时|分|min/.test(token)){
    const n=Number(token.match(/([\d.]+)小时/)?.[1]||0)*3600+Number(token.match(/([\d.]+)(?:分|min)/)?.[1]||0)*60+
      Number(token.match(/(?:小时|分(?:钟)?)([\d.]+)秒?$/)?.[1]||0)
    return Math.round(n*100)/100
  }
  return Number(token.replace(/秒|s/g,''))
}

const header=/(?:(?<!第)(\d{1,2})(?:组|趟|个|次|×)(?:的|每组)?)?(\d+(?:\.\d+)?)(公里|km|米|m(?!in))(?:(?:跑了|跑|做了|做|共|一共)?(?:×(\d{1,2})|(\d{1,2})(?:组|趟|个|次)))?/g
const cues=/第\d+(?:组|趟|个|次)|(?:计划|预计|目标|实际)?(?:间歇|休息|休|恢复|歇|组后休|停|r(?=\d))|(?:每组|每趟|全都|都是|都跑|均为|每个|每次)|(?:分别|用时|成绩|跑了|跑出|时间|跑完|耗时|各跑|完成|跑)|(?:要求|平均|配速|目标|控制在|心率|心跳|步频|步幅|温度|海拔|热身|放松)|(?:总共|整课|总用时|合计)/
const tokens=new RegExp(cues.source+'|'+duration.source,'g')

function makeRows(m){
  const n=Number(m[1]||m[4]||m[5]||1)
  const d=parseDistance(m[2]+m[3])
  if(!d||!d.distanceM||d.distanceM>200000||n<1||n>50)throw Error('请核对距离和组数，每段可填 1–50 组。')
  return Array.from({length:n},()=>({...d,kind:'timed',restSec:0,timeSec:null,actualRestSec:null}))
}

function fillSegment(text,rows,hasNext,warnings){
  text=text.replace(/(?:前|后)(\d+)(?:组|趟|个)(?:都是|都跑|均为|都|跑)?([\d.:]+(?:分(?:钟)?[\d.]*)?秒?)/g,(all,count,time)=>{
    if(+count>rows.length||!+count)return all
    const start=all.startsWith('前')?1:rows.length-Number(count)+1
    return Array.from({length:Number(count)},(_,i)=>'第'+(start+i)+'组'+time).join(',')
  })
  text=text.replace(/最后1(?:组|趟|个)/g,'第'+rows.length+'组')
  let mode='time',index=null,cursor=0,uniform=false,planned=false
  const rests=[]
  let previous=null,skipStart=0
  for(const m of text.matchAll(tokens)){
    const word=m[0]
    if(word.startsWith('第')){
      index=Number(word.match(/\d+/)[0])-1
      mode='time';uniform=false;previous=null
      continue
    }
    if(/间歇|休|歇|恢复|停|^r/.test(word)){
      mode='rest'
      planned=/计划|预计|目标/.test(word)
      if(index===rows.length-1||/每组|组间|全部|统一|每趟/.test(text.slice(Math.max(0,m.index-3),m.index)))index=null
      previous=null;uniform=false
      continue
    }
    if(mode==='skip'&&!/要求|平均|配速|目标|控制在|心率|心跳|步频|步幅|温度|海拔|热身|放松/.test(word)){
      const context=text.slice(skipStart,m.index)
      if(!/实际|实跑/.test(context)&&!(/[,]/.test(context)&&/成绩|用时|分别|跑了/.test(word)))continue
      mode='time';uniform=false;previous=null
    }
    if(/^(每|全都|都是|都跑|均为)/.test(word)){
      uniform=true
      if(mode==='rest'&&rests.length)mode='time'
      continue
    }
    if(/要求|平均|配速|目标|控制在|心率|心跳|步频|步幅|温度|海拔|热身|放松/.test(word)){
      skipStart=m.index;mode='skip';uniform=false;warnings.add('目标、均值或身体指标请核对原文和备注，不计作分组成绩。');continue
    }
    if(!/^\d/.test(word)){
      if(word==='分别'&&mode==='rest'&&!previous)continue
      mode='time';previous=null
      continue
    }
    const value=seconds(word)
    const between=text.slice(previous?.end??0,m.index)
    const after=text.slice(m.index+word.length)
    if(/^(?:组|次|趟|个|公里|米|月|日|号|度|星|圈|天|点|%)/.test(after)){
      warnings.add('有未归入分组的数字，请检查原文。');continue
    }
    if(mode==='rest'&&previous&&previous.mode==='rest'&&(/跑|成|用时/.test(between)||rows.length>1&&text.slice(m.index).match(duration)?.length===rows.length)){
      mode='time'
    }
    if(value==null||!Number.isFinite(value)||value>86400||(mode==='time'&&value<=0)){
      warnings.add('有时间格式无法识别，请在表中补填。');continue
    }
    if(mode==='rest'){
      rests.push({value,planned,index})
    }else{
      if(uniform){
        for(const r of rows)if(r.timeSec==null)r.timeSec=value
        uniform=false
      }else{
        const at=index??cursor
        if(!rows[at]||rows[at].timeSec!=null)warnings.add('用时的数量或顺序与组数不符，请逐组核对。')
        else rows[at].timeSec=value
        cursor=at+1
      }
    }
    previous={mode,end:m.index+word.length}
  }
  for(const plan of [true,false]){
    const items=rests.filter(x=>x.planned===plan)
    const field=plan?'restSec':'actualRestSec'
    const length=plan?rows.length:rows.length-(hasNext&&rows.length===1?0:1)
    const general=items.filter(x=>x.index==null)
    if(general.length===1){
      for(let i=0;i<length;i++)rows[i][field]=general[0].value
      if(!length)warnings.add('末组后没有下一组，未记录该段间歇。')
    }else if(general.length){
      const slots=hasNext?rows.length:length
      general.slice(0,slots).forEach((x,i)=>{rows[i][field]=x.value})
      if(general.length!==length&&general.length!==slots)warnings.add('间歇段数与组数不一致，请检查每段间歇。')
    }
    for(const x of items.filter(x=>x.index!=null)){
      if(x.index<(hasNext?rows.length:length)&&x.index>=0)rows[x.index][field]=x.value
      else warnings.add('组次与间歇不匹配，已留空。')
    }
  }
}

function fillGrouped(text,rows,hasNext,warnings){
  // Explicit set numbers keep partial results in the intended set.
  const labels=[...text.matchAll(/第(\d+)大组/g)]
  if(!labels.length)return fillSegment(text,rows,hasNext,warnings)
  fillSegment(text.slice(0,labels[0].index),rows,hasNext,warnings)
  for(const [i,m] of labels.entries()){
    const set=rows.filter(r=>r.setNo===Number(m[1]))
    if(!set.length)throw Error('找不到第 '+m[1]+' 大组，请核对大组编号。')
    fillSegment(text.slice(m.index+m[0].length,labels[i+1]?.index),set,false,warnings)
  }
}

function readSetRests(content,group,warnings,recording=false){
  if(recording&&!/[大小]间歇/.test(content))return content
  const inside=content.includes('小间歇')
  const gaps={restSec:{},actualRestSec:{}}
  content=content.replace(new RegExp('(实际|计划|预计|目标)?(小间歇|大间歇|间歇|休息|休)[:为是]?('+duration.source+')','g'),(_,type,key,v)=>{
    const field=type==='实际'||(!type&&recording)?'actualRestSec':'restSec'
    const gap=key==='大间歇'||(inside&&key==='间歇')?'large':'small'
    const value=seconds(v)
    if(!Number.isFinite(value)||value<0||value>86400)throw Error('请检查组内和大组间歇的时长。')
    if(gaps[field][gap]!=null&&gaps[field][gap]!==value)throw Error('同一类间歇出现多个时长，请分别注明组内休和大组间休。')
    gaps[field][gap]=value
    return ','
  })
  group.slice(0,-1).forEach((r,j)=>{
    const gap=bigRest(group,j)?'large':'small'
    r.restSec=gaps.restSec[gap]??r.restSec
    r.actualRestSec=gaps.actualRestSec[gap]??null
  })
  if(!recording&&gaps.restSec.large==null&&gaps.actualRestSec.large==null)warnings.add('未指定大组间歇，换组时不会倒计时。')
  return content
}

export function parseNarrative(raw,{now=new Date(),existing=[]}={}){
  if(!raw.trim())throw Error('请先输入一段训练内容。')
  if(raw.length>3000)throw Error('这段内容太长，请分成单节训练录入。')
  const warnings=new Set()
  const noteStart=raw.search(/备注|感受|感觉|体感|最后感觉|(?:后程|最后(?:一|两|几|[0-9])?组)(?=腿|很|有点|特别|比较|明显|状态)/)
  let note=noteStart===-1?'':raw.slice(noteStart).replace(/^(?:备注|感受|感觉|体感|最后感觉)[：:，,\s]*/,'').trim()
  let text=normalize(noteStart===-1?raw:raw.slice(0,noteStart))
  const date=new Date(now)
  if(text.includes('前天'))date.setDate(date.getDate()-2)
  else if(text.includes('昨天')||text.includes('昨日'))date.setDate(date.getDate()-1)
  text=text.replace(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})[日号]?|(\d{4})-(\d{2})-(\d{2})/,(_,y,m,d,y2,m2,d2)=>{
    const mo=Number(m||m2),day=Number(d||d2)
    date.setFullYear(Number(y||y2||now.getFullYear()),mo-1,day)
    if(date.getDate()!==day||date.getMonth()!==mo-1)throw Error('日期无法识别，请核对年月日。')
    return ','
  })
  let rpe=null,stars=null,elapsedSec=null
  text=text.replace(/(?:rpe|主观强度|强度|疲劳度)[:为是]?(\d+)(?:分)?/g,(_,v)=>{
    if(+v>=1&&+v<=10)rpe=+v
    else warnings.add('RPE 请填 1 到 10。')
    return ','
  }).replace(/(?:状态|评分|星级)[:为是]?(\d+)星?|(\d+)颗?星/g,(_,a,b)=>{
    const v=Number(a||b)
    if(v>=1&&v<=5)stars=v
    else warnings.add('状态请填 1 到 5 星。')
    return ','
  })
  text=text.replace(new RegExp('(?:总用时|总时间|整课|总时长|总共用时|合计用时|全程用时|总耗时)(?:用时|耗时|时间)?[:为是]?('+duration.source+')','g'),(_,v)=>{
    elapsedSec=seconds(v)
    if(!elapsedSec)warnings.add('总用时无法识别，请核对。')
    return ','
  })
  for(const section of raw.slice(0,noteStart===-1?raw.length:noteStart).split(/[,，。；;\n]/)){
    if(/心率|心跳|配速|平均|要求|步频|目标/.test(section)){
      note=[section.trim(),note].filter(Boolean).join('。')
    }
  }
  const sections=[...text.matchAll(header)]
  const rows=[]
  if(sections.length){
    const prefix=text.slice(0,sections[0].index)
    if(/\d/.test(prefix.replace(/轮\d+,$/,'')))warnings.add('首段距离前还有数字，请核对是否遗漏。')
    sections.forEach((m,i)=>{
      const part=makeRows(m)
      const repeat=text.slice(0,m.index).match(/轮(\d+),$/)
      let rounds=Number(repeat?.[1]||1),size=part.length
      let content=text.slice(m.index+m[0].length,sections[i+1]?.index).replace(/轮\d+,$/,'')
      // A count after the distance is a total. A prefix repeats the entire block.
      const split=content.match(/(?:分(?:成|为)?|共)(\d+)大?组(?:跑|完成)?|(?<![第\d])(\d+)大组(?:跑|完成)?/)
      if(split)content=content.replace(split[0],',')
      const per=content.match(/(?:每大?组|(?<![第\d])1大?组)(?:跑|有|为)?(\d+)(?:个|趟|次|组)/)
      if(split||per){
        if(per)content=content.replace(per[0],',')
        rounds=split?Number(split[1]||split[2]):part.length/Number(per[1])
        size=per?Number(per[1]):part.length/rounds
        if(repeat||!Number.isInteger(size)||!Number.isInteger(rounds)||size<1||rounds<1||size*rounds!==part.length)
          throw Error('总趟数与分组不符，请核对大组数 × 每组趟数是否等于 '+part.length+' 趟。')
      }
      if(!rounds||rounds*size+rows.length>120)throw Error('分组太多，请检查数字或分开录入。')
      const offset=rows.reduce((n,r)=>r.setNo||n,0)
      const group=Array.from({length:rounds*size},(_,j)=>({...part[0],...(rounds>1?{setNo:offset+1+Math.floor(j/size)}:{})}))
      if(rounds>1){
        content=readSetRests(content,group,warnings,existing.length>0)
      }
      fillGrouped(content,group,i<sections.length-1,warnings)
      rows.push(...group)
    })
  }else if(existing.length){
    for(const r of existing)rows.push({...(r.setNo?{setNo:r.setNo}:{}),label:r.label,distanceM:r.distanceM,kind:r.kind,restSec:r.restSec,timeSec:null,actualRestSec:null})
    if(rows.some(r=>r.setNo))text=readSetRests(text,rows,warnings,true)
    fillGrouped(text,rows,false,warnings)
  }else throw Error('还没认出距离和组数。可以写「400米3组」或「3个400米」。')
  if(rows.length>120)throw Error('分组太多，请检查数字或分开录入。')
  const timed=rows.filter(r=>r.timeSec!=null)
  if(timed.length&&timed.length<rows.length)warnings.add('部分组没有用时，空白项可在预览里补填。')
  if(rows.some(r=>r.timeSec&&r.distanceM/r.timeSec>13))warnings.add('有分组用时明显偏短，请检查分秒。')
  if(sections.length>1)warnings.add('有多段训练，请核对不同距离之间的过渡间歇。')
  const planOnly=!existing.length&&((!timed.length&&!elapsedSec&&rpe==null&&stars==null&&!/实际[大小]?间歇/.test(text))||/明天|明日|下周|计划跑/.test(text))
  if(planOnly){
    for(let i=0;i<rows.length;i++){
      const row=rows[i]
      if(row.actualRestSec!=null&&!row.restSec)row.restSec=row.actualRestSec
      else if(!row.setNo&&!row.restSec&&i>0&&rows[i-1].distanceM===row.distanceM&&(!rows[i+1]||rows[i+1].distanceM!==row.distanceM))row.restSec=rows[i-1].restSec
      row.actualRestSec=null
    }
  }
  return {rows,planOnly,date:localDate(date),rpe,stars,elapsedSec,note,warnings:[...warnings]}
}
