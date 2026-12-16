// Times in seconds, distances in metres. Keep measured and inferred values separate.
export const events = {
  '100':100, '200':200, '400':400, '800':800, '1000':1000, '1500':1500,
  '3k':3000, '5k':5000, '10k':10000, half:21097.5, full:42195
}
export const names = {
  '100':'100 m','200':'200 m','400':'400 m','800':'800 m','1000':'1000 m','1500':'1500 m',
  '3k':'3000 m','5k':'5000 m','10k':'10 km',half:'半马',full:'全马',
  e:'轻松跑',lr:'长距离',sub:'次阈值',lt:'阈值',recovery:'恢复跑',sp:'冲刺',
  fly:'飞行 30 m',mas:'实测 MAS',lt1:'LT1',lt2:'LT2',cs:'临界速度'
}
export const distances=[100,200,300,400,500,600,800,1000]
const endurance=['3k','5k','10k','half','full']
const factor={'3k':2.15,'5k':3.7,'10k':7.75}
export function parseTime(raw){
  const s=String(raw??'').trim().replaceAll('：',':').replace(/秒$/,'')
    .replace(/^(\d{1,3})\.(\d{2})\.(\d{1,3})$/,'$1:$2.$3')
  if(!/^(?:\d{1,3}:){0,2}\d{1,6}(?:\.\d{1,3})?$/.test(s))return null
  const parts=s.split(':').map(Number)
  if(parts.slice(1).some(x=>x>=60))return null
  return parts.reduce((a,n)=>60*a+n,0)||null
}
export function clockTime(seconds,digits=0){
  const scale=10**digits,units=Math.round(seconds*scale)
  const minutes=Math.floor(units/(scale*60)),s=(units%(scale*60)/scale).toFixed(digits)
  const mm=minutes>=60?Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0'):minutes
  return mm+':'+s.padStart(digits?digits+3:2,'0')
}
const span=items=>[...new Set(items)].join('–')
export function splitText(row,distance){
  const times=row.range.map(x=>x*distance/1000)
  return times.every(x=>x<60)?span(times.map(x=>x.toFixed(2)))+' 秒':span(times.map(x=>clockTime(x,2)))
}
export function paceText(row){
  if(!row)return '待补成绩'
  if(row.distance<400)return '每 '+row.distance+' m '+splitText(row,row.distance)
  if(row.distance<=1500)return '每 400 m '+(row.range[0]*.4).toFixed(2)+' 秒'
  return span(row.range.map(t=>clockTime(t)))+'/km'
}

function fit(points){
  const x=points.reduce((s,p)=>s+p[0],0)/points.length
  const y=points.reduce((s,p)=>s+p[1],0)/points.length
  const slope=points.reduce((s,p)=>s+(p[0]-x)*(p[1]-y),0)/points.reduce((s,p)=>s+(p[0]-x)**2,0)
  return {slope,offset:y-slope*x}
}
function criticalSpeed(data){
  const pairs=Object.keys(events).filter(k=>events[k]>=800&&data[k]>=120&&data[k]<=900)
    .map(k=>[data[k],events[k]]).sort((a,b)=>a[0]-b[0])
  if(pairs.length<2||pairs.at(-1)[0]<1.8*pairs[0][0])return null
  const {slope:cs,offset:prime}=fit(pairs)
  if(!(cs>0&&prime>0)||pairs.some(([t,d])=>cs>=d/t||Math.abs(cs*t+prime-d)>.05*d))return null
  return {cs,prime,n:pairs.length,tests:pairs.map(p=>p[1]+' m').join('、')}
}
function vdot(d,seconds){
  const t=seconds/60, v=d/t
  const cost=-4.6+.182258*v+.000104*v*v
  const fraction=.8+.1894393*Math.exp(-.012778*t)+.2989558*Math.exp(-.1932605*t)
  return cost/fraction
}

// Interpolate only inside an ascending portion of the entered test.
// Targets are supplied by the user's test protocol, never fixed population values.
export function lactateCurve(rows,goals){
  const points=[]
  for(const [pace,lactate] of rows){
    if(!pace&&!lactate)continue
    const t=parseTime(pace),v=Number(lactate)
    if(!t||t<60||t>1800||!(v>0&&v<=40)||t>=points.at(-1)?.time)
      return {error:'每级都需要配速和乳酸值。请按由慢到快的顺序填写。'}
    points.push({time:t,speed:1000/t,value:v})
  }
  const result={points}
  for(const key of ['lt1','lt2']){
    if(!goals[key])continue
    const target=Number(goals[key])
    const hits=[]
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      if(a.value<=target&&target<=b.value&&b.value>a.value)
        hits.push(1000/(a.speed+(b.speed-a.speed)*(target-a.value)/(b.value-a.value)))
    }
    if(points.length<3||new Set(hits).size!==1)return {error:'至少填写三级，且目标浓度只能有一个上升交点。请核对测试数据。'}
    result[key]=hits[0]
  }
  if(result.lt1&&result.lt2&&result.lt1<=result.lt2)return {error:'请核对 LT1 和 LT2 的目标浓度。'}
  return result
}

// One point per event. Interpolate in log time vs log distance between
// adjacent observations only. Never extend the sprint slope into aerobic work.
function intensityProfile(data,rows,put){
  const keys=Object.keys(events).filter(k=>data[k])
  const fastest=Math.min(...keys.map(k=>rows[k].range[0]))
  const levels=keys.map(k=>({key:k,speed:1000/rows[k].range[0],percent:100*fastest/rows[k].range[0]}))
  const conflict=keys.some((key,i)=>i&&(data[key]<=data[keys[i-1]]||
    (events[keys[i-1]]>=400&&rows[key].range[0]<rows[keys[i-1]].range[0])))
  const estimates=[]
  if(!conflict)for(let i=1;i<keys.length;i++){
    const a=keys[i-1],b=keys[i],lo=events[a],hi=events[b]
    const k=Math.log(data[b]/data[a])/Math.log(hi/lo)
    if(k<.85||k>1.35||hi/lo>8||(lo>=3000&&k>1.2))continue
    for(const d of [150,300,400,600,800,1000,1200,1500,2000,3000,5000,10000]){
      if(d<=lo||d>=hi||(lo<400&&d>400)||(lo<800&&d>1500)||(lo<1500&&d>=3000)||(lo<3000&&d===10000))continue
      const time=data[a]*(d/lo)**k
      const key=Object.keys(events).find(event=>events[event]===d)
      if(key)put(key,[1000*time/d],names[a]+' 与 '+names[b]+' 内插')
      estimates.push({distance:d,time})
    }
  }
  return {levels,conflict,estimates}
}

export function computePaces(raw,{single=false}={}){
  const data={},errors={},rows={},notes=[]
  for(const key of [...Object.keys(events),'fly','lt1','lt2','mas']){
    const text=String(raw[key]??'').trim()
    if(!text)continue
    const value=key==='mas'?Number(text):parseTime(text)
    const metres=events[key]||(key==='fly'?30:1000)
    if(key==='mas'?!(value>=1&&value<=10):(!value||value<metres/14||value>metres*1.8)){
      errors[key]=key==='mas'?'请用 m/s':'请核对用时'
    }else data[key]=value
  }
  if(data.lt1&&data.lt2&&data.lt1<=data.lt2){
    errors.lt2='LT2 配速应快于 LT1'
    delete data.lt2
  }
  const put=(key,range,source,direct=false)=>{rows[key]={key,range,source,direct,distance:events[key]}}
  for(const key of Object.keys(events))if(data[key])put(key,[1000*data[key]/events[key]],'录入成绩',true)
  if(single)return {data,errors,rows,notes,profile:{levels:[]},scores:[]}
  const profile=intensityProfile(data,rows,put)
  if(profile.conflict)notes.push('较长项目用时更短或均速更快，已暂停综合评估。请核对距离、计时和测试时期。')
  const points=endurance.filter(k=>data[k])
  const consistent=points.every((k,i)=>!i||rows[k].range[0]>=rows[points[i-1]].range[0])
  const exponent=points.length>=2?fit(points.map(k=>[Math.log(events[k]),Math.log(data[k])])).slope:null
  const personal=!profile.conflict&&consistent&&exponent>1&&exponent<=1.2
  if(points.length>=2&&!personal)notes.push('长距离成绩的衰减关系不稳定，已停用个人指数。请核对是否来自同一时期和相似条件。')
  if(consistent&&!profile.conflict){
    for(const key of endurance){
      if(rows[key])continue
      let time,source
      if(points.length){
        const d=events[key]
        const left=points.filter(k=>events[k]<d).at(-1),right=points.find(k=>events[k]>d)
        const ref=left||right
        if(left&&right&&!personal)continue
        const interpolate=left&&right&&personal
        const k=interpolate?Math.log(data[right]/data[left])/Math.log(events[right]/events[left]):personal?exponent:1.06
        time=data[ref]*(d/events[ref])**k
        source=interpolate?names[left]+' 与 '+names[right]+' 内插':names[ref]+' 外推 · k '+k.toFixed(3)
      }else if(data['1500']){
        time=data['1500']*(factor[key]||7.75*(events[key]/10000)**1.06)
        source='1500 m 比例'+(factor[key]?'':'外推')
      }
      if(time){
        const pace=time*1000/events[key]
        const valid=profile.levels.every(({key:k})=>events[k]<800||(events[k]<events[key]?pace>=rows[k].range[0]:pace<=rows[k].range[0]))
        if(valid)put(key,[pace],source)
      }
    }
  }
  const threshold=data.lt2||rows['10k']?.range[0]*1.03
  if(data.lt1)put('lt1',[data.lt1],'录入 LT1 配速',true)
  if(threshold){
    const source=data.lt2?'录入 LT2 配速':data['10k']?'10 km 成绩 × 1.03':'10 km 估值 × 1.03（'+rows['10k'].source+'）'
    put('lt',[threshold],source,!!data.lt2)
    for(const [key,a,b] of [['recovery',1.35,1.5],['e',1.25,1.4],['lr',1.22,1.35],['sub',1.05,1.08]])
      put(key,[a*threshold,b*threshold],'阈值 × '+a+'–'+b)
    if(!points.length&&!data.lt2)notes.push('当前有氧配速只按 1500 m 粗估。短距离成绩仅参与专项速度对照和区间内插。')
    if(data['1500']&&points.length&&!data.lt2){
      const alt=data['1500']*7.75/10*1.03
      notes.push('仅按 1500 m 推算的阈值为 '+clockTime(alt)+'/km。当前优先用长距离成绩，估算为 '+clockTime(threshold)+'/km。')
    }
  }else if(!profile.conflict&&points.length)notes.push('现有成绩无法稳定估算 10 km 配速，请核对数据或补充实测 LT2。')
  else if(!profile.conflict&&profile.levels.length)notes.push('估算有氧配速还需要 1500 m 或更长距离的近期成绩，也可直接填测试报告的 LT2 配速。')
  const cs=profile.conflict?null:criticalSpeed(data)
  if(cs)put('cs',[1000/cs.cs],cs.n+' 项计时拟合')
  const mas=data.mas||(data['1500']?1350/data['1500']:null)
  const mss=data.fly?30/data.fly:null
  let reserve
  if(mas&&mss){
    if(mss>mas){
      const ratio=mss/mas
      const type=ratio>=1.58?'偏速度型':ratio>=1.48?'800 m 均衡型':ratio>=1.36?'偏耐力型':'低于该研究分型范围'
      reserve={ratio,type,asr:mss-mas}
    }else notes.push('冲刺速度未超过最大有氧速度，请检查飞行段时间和 MAS。')
  }
  const scores=[...points,'1500'].filter(k=>data[k]).map(k=>[k,vdot(events[k],data[k])]).filter(([,v])=>v>0)
  return {data,errors,rows,notes,profile,cs,mas,mss,reserve,scores,exponent:personal?exponent:null}
}
