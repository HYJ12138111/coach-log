import { analyze, align, sum } from '../lib/splits.js'
import { plot, clock, color } from './split-chart.js'
import { esc } from './dom.js'
import { localTime } from '../lib/time.js'

const change=(numbers,duration=false)=>{
  const a=numbers[0],b=numbers.at(-1)
  if(!Number.isFinite(a)||!Number.isFinite(b)||numbers.length<2)return '—'
  const d=Math.round((b-a)*100)/100
  if(!d)return '持平'
  return (duration?(d>0?'多 ':'少 '):(d>0?'慢 ':'快 '))+Math.abs(d)+' 秒'
}
const button=(key,val,text,on=false,disabled=false)=>
  `<button type="button" data-${key}="${val}" aria-pressed="${on}" ${disabled?'disabled':''}>${esc(text)}</button>`
const options=(items,val)=>items.map(([id,label])=>`<option value="${id}" ${String(id)===String(val)?'selected':''}>${esc(label)}</option>`).join('')
const date=s=>s.date.slice(5).replace('-','/')
const when=s=>s.date+' '+localTime(new Date(s.startedAt))
const display=(v,rate)=>clock(v)+(rate&&v!=null?' /km':'')
const valuesOf=(g,key)=>key.startsWith('r')&&key!=='rest'?g.rows[+key.slice(1)]?.time:g[key]

export function mountSplits(root,hist,done,templates,id,demo=false){
  const pool=done.map(analyze).filter(Boolean).sort((a,b)=>a.s.startedAt.localeCompare(b.s.startedAt))
  const list=pool.filter(x=>hist.some(s=>s.id===x.s.id))
  if(!list.length){root.remove();return}
  let anchor=list.find(x=>x.s.id===id)||list.at(-1)
  let group,matched,selected,view,mode,metric,pick,graph
  function reset(groupIndex=anchor.groups.length>1&&anchor.groups[0].rows.length===1?1:0){
    group=anchor.groups[groupIndex]
    matched=pool.flatMap(x=>{
      const data=x.groups.find(g=>g.key===group.key)
      if(!data||!align([data,group]).length||x.s.studentId!==anchor.s.studentId)return []
      // Cross-template matching is opt-in and restricted to identical run structures.
      return [{...data,s:x.s}]
    })
    const same=matched.filter(x=>x.s.templateId===anchor.s.templateId)
    const end=Math.max(4,same.findIndex(x=>x.s.id===anchor.s.id)+1)
    selected=same.slice(end-4,end)
    view=selected.length>=2?'multi':'single'
    mode=view==='multi'?'trend':'auto'
    metric=group.main==null?'total':'main'
    pick=-1
  }
  reset()
  const draw=()=>{
    const multi=view==='multi',many=multi&&selected.length>=2
    const groups=multi?selected:[{...group,s:anchor.s}]
    const first=groups[0],last=groups.at(-1)
    const rows=align(groups)
    const sameLength=groups.every(g=>g.distance===first.distance && g.rows.length===first.rows.length)
    const rate=first.rate
    const canPace=rows.length&&rows.every(r=>r.dist)
    const gaps=!first.km&&first.rows.length>1
    const setNos=[...new Set(first.rows.map(r=>r.set))]
    const sets=setNos.map(set=>rows.filter(r=>r.set===set))
    const half=Math.floor(rows.filter(r=>r.dist===1000).length/2)
    const setMode=setNos.length>=2&&setNos.length<=4&&!setNos.includes(0)&&sets.every(set=>set.every((r,i)=>r.dist===sets[0][i]?.dist))
    const summaries=[
      ...(first.mainLabel!=='实际用时'&&groups.some(g=>g.main!=null)&&(!rate||groups.every(g=>g.rate))?[['main',first.mainLabel]]:[]),
      ...(sameLength?[['total','跑段合计']]:[]),...(gaps?[['rest','恢复合计'],['elapsed','跑段含休息']]:[])
    ]
    const metrics=[...summaries,...rows.map(r=>['r'+r.i,r.text])]
    if(!metrics.some(x=>x[0]===metric))metric=metrics[0]?.[0]
    const oneYear=list.every(x=>x.s.date.slice(0,4)===anchor.s.date.slice(0,4))
    const dates=groups.map(x=>date(x.s))
    const labels=dates.map((d,i)=>dates.indexOf(d)===dates.lastIndexOf(d)?d:'第'+(i+1)+'次')
    const tabs=many?[['trend','训练趋势'],['overlay','逐段叠图']]:
      [['time','逐段用时'],...(setMode?[['sets','分组对照']]:[]),...(first.km&&half?[['half','前后半程']]:[]),
       ...(canPace&&(!first.km||first.rows.at(-1).dist!==1000)?[['pace','每公里配速']]:[]),...(gaps?[['rest','恢复时间']]:[])]
    if(!tabs.some(([k])=>k===mode))mode=rate&&tabs.some(([k])=>k==='pace')?'pace':tabs[0][0]
    const trend=mode==='trend',rest=mode==='rest'||(trend&&['rest','elapsed'].includes(metric))
    const pace=mode==='pace'||(trend&&metric==='main'&&rate)||(mode==='overlay'&&rate&&canPace)
    const toValue=(r,j)=>pace&&r.times[j]!=null?r.times[j]*1000/r.dist:r.times[j]
    const series=(name,rs,j=0)=>({name,values:rs.map(r=>toValue(r,j)),rows:rs})
    let lines,axis
    if(trend){
      lines=[{name:metrics.find(x=>x[0]===metric)?.[1]||'用时',values:groups.map(g=>valuesOf(g,metric||'total'))}]
      axis=labels
    }else if(mode==='sets'){
      lines=sets.map((set,i)=>series('第 '+setNos[i]+' 组',set))
    }else if(mode==='half'){
      const kms=rows.filter(r=>r.dist===1000)
      lines=[series('前 '+half+' km',kms.slice(0,half)),series('后 '+half+' km',kms.slice(-half))]
    }else if(mode==='rest'){
      lines=[{name:'跑后恢复',values:rows.slice(0,-1).map(r=>r.rest),rows:rows.slice(0,-1)}]
    }else{
      lines=groups.map((g,i)=>series(many?labels[i]:pace?'配速':'用时',rows,i))
    }
    if(!axis){
      const n=Math.max(...lines.map(l=>l.values.length))
      axis=Array.from({length:n},(_,i)=>mode==='sets'||mode==='half'?i+1:first.km&&rows[i].dist<1000?'末段':rows[i].tag)
    }
    if(pick<0||pick>=axis.length)pick=trend?axis.length-1:0
    const dateOffset=root.querySelector('.sp-dates')?.scrollTop||0
    const datesUI=matched.map((x,i)=>{
      const on=selected.includes(x)
      const cross=x.s.templateId!==anchor.s.templateId
      return button('spdate',i,(on?'✓ ':'')+when(x.s)+(cross?' · '+(templates.get(x.s.templateId)?.name||'其他计划'):''),on,!on&&selected.length>=4||on&&selected.length===1)
    }).reverse().join('')
    const exact=groups.map(g=>g.main)
    const totals=groups.map(g=>g.total)
    const timed=first.rows.filter(r=>r.time!=null)
    const stats=many?[
      [labels[0]+' '+first.mainLabel,display(first.main,rate)],[labels.at(-1)+' '+last.mainLabel,display(last.main,rate)],
      [rate?'每公里变化':'平均变化',change(exact)],['跑段合计变化',sameLength?change(totals):'距离不同']
    ]:[['已记跑段',timed.length+' / '+first.rows.length],['跑段合计',clock(first.total)],
      ...(first.rows.length>1||rate?[[first.mainLabel,display(first.main,rate)]]:[]),
      ...(gaps?[['恢复合计',clock(first.rest)]]:first.distance?[['分段距离',+(first.distance/1000).toFixed(3)+' km']]:[])]
    const row=(title,values,key,elapsed=false)=>{
      const best=Math.min(...values.filter(Number.isFinite))
      return `<tr ${many?'data-row="'+key+'"':''} class="${trend&&key===metric?'sp-current':''}"><td>${many?button('track',key,title,trend&&key===metric):esc(title)}</td>${values.map(v=>'<td class="'+(!elapsed&&many&&v===best?'sp-best':'')+'">'+clock(v)+'</td>').join('')}${many?'<td>'+change(values,elapsed)+'</td>':''}</tr>`
    }
    const table=many?`<tr><th>分段</th>${labels.map(t=>'<th>'+esc(t)+'</th>').join('')}<th>首末变化</th></tr>`+
      rows.map(r=>row(r.text,r.times,'r'+r.i)).join('')+
      summaries.map(([key,text])=>row(text,groups.map(g=>g[key]),key,['rest','elapsed'].includes(key))).join(''):
      '<tr><th>分段</th><th>实测用时</th><th>配速 /km</th>'+(gaps?'<th>跑后恢复</th>':'')+'</tr>'+
      rows.map(r=>'<tr><td>'+esc(r.text)+'</td><td>'+clock(r.time)+'</td><td>'+clock(r.time&&r.dist?r.time*1000/r.dist:null)+'</td>'+(gaps?'<td>'+clock(r.rest)+'</td>':'')+'</tr>').join('')
    const paired=rows.filter(r=>r.times[0]!=null&&r.times.at(-1)!=null)
    const faster=paired.filter(r=>r.times.at(-1)<r.times[0])
    const best=faster.sort((a,b)=>(a.times.at(-1)-a.times[0])-(b.times.at(-1)-b.times[0]))[0]
    const note=many?(labels.at(-1)+' 比 '+labels[0]+'，'+paired.length+' 个可比段中有 '+faster.length+' 段用时缩短。'+
      (best?best.text+' '+change(best.times)+'。':'')+(!sameLength?'距离不同，只对齐相同位置、相同距离的分段。':'')):
      mode==='half'?'只比较整公里。奇数公里时略过中间一公里。':setNos.some(Boolean)&&mode!=='sets'?'横轴为组号 · 趟次。':first.km?(first.rows.at(-1).dist<1000?'末段 '+first.rows.at(-1).dist+' 米，配速按实际距离换算。':'每个点代表一个整公里。'):'横轴为跑段顺序。'
    root.innerHTML=`<div class="sp-top"><h2>${demo?'模拟示例 · 5 × 800 米':'分段对比'}</h2>
      <div class="sp-tabs">${button('spview','single','单堂分析',!multi)}${button('spview','multi','同课多次',multi)}</div></div>
      <div class="sp-pickers">
        <label>${multi?'匹配参照课':'选择训练'}<select data-anchor>${options(list.map((x,i)=>[i,oneYear?date(x.s)+' '+localTime(new Date(x.s.startedAt)):when(x.s)]).reverse(),list.indexOf(anchor))}</select></label>
        ${anchor.groups.length>1?`<label>分析范围<select data-group>${options(anchor.groups.map((g,i)=>[i,i?'第 '+(g.source+1)+' 趟 · 每公里':'全部跑段']),anchor.groups.indexOf(group))}</select></label>`:''}
        ${demo?'':'<button class="btn small" data-correct="'+esc(anchor.s.id)+'">补录或修改</button>'}
      </div>
      ${multi?`<div class="sp-dates">${datesUI}</div><small>${matched.length<2?'还需完成一次相同结构的训练，下面先看本堂。':selected.length===1?'再选一次训练即可对比。':'已选 '+selected.length+' 次，最多 4 次。按日期比较最早和最近一次。'} 其他计划仅列出跑段结构一致的记录。</small>`:''}
      <div class="sp-stats">${stats.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join('')}</div>
      <div class="sp-top" data-tools><h3>${esc(group.name)}</h3><div class="sp-tabs">${tabs.map(([k,v])=>button('spmode',k,v,k===mode)).join('')}</div>
        ${trend?`<select aria-label="趋势指标" data-metric>${options(metrics,metric)}</select>`:''}</div>
      <div class="sp-key">${lines.map((l,i)=>'<b style="color:'+color(i,lines.length)+'">● '+esc(l.name)+'</b>').join('')}<span>${pace?'分:秒 /km':'分:秒'} · 越高用时越短</span></div>
      <div class="sp-plot"></div><div class="sp-read" aria-live="polite"></div>
      <p class="sp-note">${esc(note)}</p>
      <details open><summary>分段明细${many?' · 点行查看趋势':''}</summary>
      <div class="sp-scroll"><table>${table}</table></div></details>
      <p class="small muted">仅统计实测跑段。缺失项显示 —，未填恢复不按计划值补算。恢复只计跑段之间的间歇。${group===anchor.groups[0]&&group.rows.some(r=>!r.dist)&&!demo&&anchor.groups.length===1?' 有氧跑可在「补录或修改」中填写每公里分段。':''}</p>`
    if(multi)root.querySelector('.sp-dates').scrollTop=dateOffset
    graph=()=>{
      const box=root.querySelector('.sp-plot')
      plot(box,lines,axis,pick)
      const details=lines.map((line,j)=>{
        const name=trend?when(groups[pick].s):line.name+(many?'':' · '+(line.rows[pick]?.text||'未跑此趟'))
        return '<span style="color:'+color(j,lines.length)+'">'+esc(name)+'　'+display(line.values[pick],pace)+'</span>'
      })
      if(mode==='overlay')details.unshift('<strong>'+esc(rows[pick]?.text)+'</strong>')
      if(lines.length>1)details.push('<span>'+change(lines.map(l=>l.values[pick]))+'</span>')
      if(trend&&pick>0)details.push('<span>较上次 '+change(lines[0].values.slice(pick-1,pick+1),rest)+'</span>')
      root.querySelector('.sp-read').innerHTML=details.join('')
    }
    graph()
  }
  root.onchange=e=>{
    const el=e.target
    if(el.matches('[data-anchor]')){anchor=list[+el.value];reset()}
    else if(el.matches('[data-group]'))reset(+el.value)
    else if(el.matches('[data-metric]')){metric=el.value;pick=-1}
    else return
    draw()
  }
  root.onclick=e=>{
    const b=e.target.closest('button,[data-row],[data-point]')
    if(!b)return
    const a=b.dataset
    if(a.point!=null){pick=+a.point;graph();return}
    if(a.spview){view=a.spview;mode=view==='single'?'auto':'trend'}
    else if(a.spdate!=null){
      const target=matched[+a.spdate]
      selected=matched.filter(g=>g===target?!selected.includes(g):selected.includes(g))
      if(selected.length===1)mode='auto'

    }
    else if(a.spmode)mode=a.spmode
    else if(a.track||a.row){metric=a.track||a.row;mode='trend'}
    else return
    pick=-1
    draw()
    if(a.track||a.row)root.querySelector('[data-tools]').scrollIntoView({block:'center'})
  }
  root.onkeydown=e=>{
    if(!e.target.matches('[data-point]'))return
    const buttons=[...root.querySelectorAll('[data-point]')]
    const delta={ArrowLeft:-1,ArrowRight:1,Enter:0,' ':0}[e.key]
    if(delta==null)return
    e.preventDefault()
    pick=Math.max(0,Math.min(buttons.length-1,+e.target.dataset.point+delta))
    graph()
    root.querySelectorAll('[data-point]')[pick]?.focus()
  }
  draw()
  const resize=new ResizeObserver(()=>{
    if(!root.isConnected){resize.disconnect();return}
    graph()
  })
  resize.observe(root)
}

export function preview(container){
  const box=document.createElement('details')
  box.className='card sp-preview'
  box.innerHTML='<summary>查看模拟示例 · 不写入训练记录</summary><section class="splits"></section>'
  container.append(box)
  box.ontoggle=()=>{
    if(!box.open)return
    box.ontoggle=null
    const samples=[[173.4,171.8,171.2,174.4,179.6],[168.6,166.9,165.8,168.4,173.8],[170.4,168.2,167.9,168.3,171.5],[166.8,164.5,163.2,167.4,169.6]].map((times,i)=>{
      const date='2026-11-'+String(3+i*7).padStart(2,'0')
      return {id:i,date,startedAt:date+'T16:00:00',reps:times.map(timeSec=>({kind:'timed',distanceM:800,timeSec,actualRestSec:240}))}
    })
    mountSplits(box.querySelector('.splits'),samples,samples,new Map(),3,true)
  }
}
