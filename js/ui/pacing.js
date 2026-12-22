import { esc } from './dom.js'
import { computePaces, events, names, distances, clockTime, paceText, splitText, lactateCurve } from '../lib/pacing.js'

const primary=['400','800','1500','3k','5k','10k','half','fly']
const extra=['100','200','1000','full','mas','lt1','lt2']
const all=[...primary,...extra]
const examples=['55.00','2:05','4:10.25','9:15','16:30','35:00','1:20:00','3.20','12.00','25.00','3:10','3:00:00','5.20','4:10','3:42']
const subtitle={mas:'m/s',lt1:'/km',lt2:'/km'}
const fields=keys=>keys.map(k=>`<label>${names[k]} ${subtitle[k]||''}
  <input id="i${k}" data-result="${k}" type="text" autocomplete="off" maxlength="13" spellcheck="false"
    placeholder="如 ${examples[all.indexOf(k)]}" aria-describedby="err-${k}">
  <small id="err-${k}"></small></label>`).join('')

function clean(raw){
  return Object.fromEntries(all.map(k=>[k,typeof raw?.[k]==='string'?raw[k].slice(0,13):'']))
}
function readLocal(key){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
function legacy(){
  const old=readLocal('runlib')
  if(!old)return null
  // V17 persisted the sample even without any user input. Never guess ownership.
  const data=clean({1500:old.a==='4:20'?'':old.a,800:old.b,400:old.c,fly:old.d})
  return Object.values(data).some(Boolean)?data:null
}
function chart(points){
  if(!points||points.length<2)return ''
  const max=Math.max(...points.map(p=>p.value))
  const coords=points.map(p=>[23+233*(p.speed-points[0].speed)/(points.at(-1).speed-points[0].speed),98-75*p.value/max])
  return `<svg viewBox="0 0 280 123" role="img" aria-label="乳酸随跑速变化，横轴为速度，纵轴为血乳酸浓度">
    <path d="M18 12V98H262" stroke="#8ba8bb" fill="none"/>
    <polyline points="${coords.join(' ')}" fill="none" stroke="#1869ce" stroke-width="2"/>
    ${coords.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="3" fill="#1869ce"/><text x="${x}" y="${y-7}">${points[i].value}</text>`).join('')}
    <text x="25" y="114">${points[0].speed.toFixed(1)}</text><text x="140" y="114">速度 (m/s)</text><text x="252" y="114">${points.at(-1).speed.toFixed(1)}</text>
  </svg>`
}
function curveEditor(panel,apply){
  panel.innerHTML=`<summary>乳酸阶梯测试</summary>
    <p>按速度递增填入至少三级。若测试报告已有 LT1、LT2 配速，直接填在上方即可。</p>
    <div class="pace-inputs">${Array.from({length:6},(_,i)=>`<label>第 ${i+1} 级配速<input placeholder="分:秒 /km" maxlength="10"></label>
      <label>乳酸 mmol/L<input aria-label="第 ${i+1} 级乳酸" placeholder="mmol/L" inputmode="decimal" maxlength="6"></label>`).join('')}
      <label>LT1 目标浓度<input inputmode="decimal" placeholder="按测试方案" maxlength="6"></label>
      <label>LT2 目标浓度<input inputmode="decimal" placeholder="按测试方案" maxlength="6"></label></div>
    <div class="curve-view"></div>
    <button type="button" class="btn small" disabled>采用插值配速</button>
    <p>浓度由你的测试方案指定。仅在数据范围内按速度线性插值。只保存采用的配速，原始曲线仅供本次查看。</p>`
  const button=panel.querySelector('button')
  panel.oninput=()=>{
    const a=[...panel.querySelectorAll('input')].map(el=>el.value.trim())
    const result=lactateCurve(Array.from({length:6},(_,i)=>a.slice(i*2,i*2+2)),{lt1:a[12],lt2:a[13]})
    const values={}
    for(const k of ['lt1','lt2'])if(result[k])values[k]=clockTime(result[k],2)
    panel.querySelector('.curve-view').innerHTML=result.error||chart(result.points)+Object.entries(values).map(([k,v])=>names[k]+' '+v+'/km').join(' · ')
    button.disabled=!Object.keys(values).length
    button.onclick=()=>{apply(values);panel.open=false}
  }
}

function overview(r,mode){
  const {levels,estimates,conflict}=r.profile
  const n=levels.length
  if(mode==='best')return ''
  if(!n)return r.mss||r.mas?'<p class="pace-tip">已计算速度指标，请展开下方「能力分析」。</p>':''
  if(n===1)return '<p class="pace-tip">已录入 1 项。再填一项不同距离的同期成绩，即可查看整体强度。建议补 '+(events[levels[0].key]<3000?'3000 m 或 5000 m':'800 m 或 1500 m')+'。</p>'
  if(conflict)return ''
  const hasLong=levels.some(l=>events[l.key]>=3000)
  const hasShort=levels.some(l=>events[l.key]<=1500)
  const tip=!hasShort?'补一项 800 m 或 1500 m，可对照专项速度。':!hasLong?'补 3000 m 或 5000 m，可校准有氧强度。':'已覆盖专项和长距离，可对照两端的速度。'
  const ref=levels.reduce((a,b)=>a.speed>b.speed?a:b)
  const bands=[['轻松跑','e'],['阈值','lt'],['有氧间歇','5k','3k'],['专项','1500','1000','800'],['短距离','400','200','100']]
  const zones=bands.map(([label,...keys])=>{
    const key=keys.find(k=>r.rows[k]?.direct)||keys.find(k=>r.rows[k])
    if(!key)return ''
    const row=r.rows[key]
    return `<button data-split="${key}"><span>${label}${events[key]?' · '+names[key]:''}</span>
      <b>${row.direct?'':'约 '}${paceText(row)}</b></button>`
  }).join('')
  return `<section class="race-levels">
    <h3>整体强度 · ${n} 项近期成绩</h3>
    <p>按 ${names[ref.key]} 均速的百分比对照。点下方配速看分段。</p>
    ${levels.map(l=>`<div class="race-line"><span>${names[l.key]}</span><i><i style="width:${Math.min(100,l.percent)}%"></i></i><b>${l.speed.toFixed(2)} m/s</b><span>${l.percent.toFixed(1)}%</span></div>`).join('')}
    <div class="race-bands">${zones}</div>
    <p>${tip}</p>
    ${estimates.length?`<details class="pace-extra"><summary>两项之间的比赛用时估计</summary>
      <div class="split-times">${estimates.map(e=>`<div><small>${e.distance} m</small><b>${clockTime(e.time,1)}</b></div>`).join('')}</div>
      <p>相邻两项按距离和时间的对数内插。跨项目误差可能很大，不能直接当作间歇目标。</p></details>`:''}
  </section>`
}

function metrics(r){
  const lines=[]
  if(r.cs){
    const {cs,prime,tests,n}=r.cs
    lines.push(`临界速度 CS ${cs.toFixed(2)} m/s（${clockTime(1000/cs)}/km） · D′ ${Math.round(prime)} m。依据 ${tests}，${n===2?'两点估计，建议补第 3 项':'线性拟合，D′ 对计时误差敏感'}。`)
  }else lines.push('当前数据不满足 CS 和 D′ 的拟合条件。请使用同期、用时差异较大的 2–15 分钟全力成绩。')
  if(r.scores.length)lines.push('VDOT 估值　'+r.scores.map(([k,v])=>names[k]+' '+v.toFixed(1)).join(' · '))
  if(r.exponent)lines.push('长距离个人衰减指数 k = '+r.exponent.toFixed(3)+'，由 3000 m 及以上成绩拟合。')
  if(r.mss)lines.push('飞行段均速 '+r.mss.toFixed(2)+' m/s，作为最大冲刺速度的近似。')
  if(r.mas)lines.push('最大有氧速度 MAS '+r.mas.toFixed(2)+' m/s，'+(r.data.mas?'来自录入值。':'按 1500 m 均速的 90% 粗估。'))
  if(r.reserve){
    const {ratio,type,asr}=r.reserve
    lines.push(`无氧速度储备 ASR ${asr.toFixed(2)} m/s · 速度储备比 SRR ${ratio.toFixed(2)}。精英男子 800 m 小样本分型参考为${type}，不用于判定学生类型。`)
  }else if(!r.mss||!r.mas)lines.push('补齐飞行 30 m 和实测 MAS（或 1500 m）可估算 ASR 与 SRR。')
  return lines.map(line=>`<li>${esc(line)}</li>`).join('')
}

const methods=`<details class="pace-extra"><summary>计算方法与局限</summary>
  <p>分段按相同均速换算，超出原比赛距离的用时只作算术对照。实录成绩优先。只有 1000 m 及以下成绩时不推算阈值。</p>
  <p>同期成绩间优先使用相邻两项的对数内插。缺少长距离成绩时，按 1500 m 时间的 2.15、3.70、7.75 倍粗估 3、5、10 km。长距离使用 T₂ = T₁ × (D₂/D₁)ᵏ。默认 k 为 1.06。两项及以上可比的长距离成绩用对数拟合，区间内按相邻两点内插。本站只在 1 &lt; k ≤ 1.20 时启用个人指数。<a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509/" target="_blank" rel="noopener">全马外推可能偏快</a>。</p>
  <p>阈值先用录入的 LT2 配速，否则取 10 km 每公里用时 × 1.03。恢复、轻松、长距离、次阈值是经验比例。LT1 单列供比较，<a href="https://doi.org/10.5960/dzsm.2026.683" target="_blank" rel="noopener">乳酸阈值因人和测试方法而异</a>。</p>
  <p><a href="https://pubmed.ncbi.nlm.nih.gov/30427230/" target="_blank" rel="noopener">CS 与 D′</a> 按距离 = CS × 时间 + D′ 拟合。本工具取 800 m 以上（含）的 2–15 分钟成绩，最长用时至少为最短的 1.8 倍，任一距离残差超过 5% 时不显示。D′ 是模型中的距离参数，不能直接量化耐酸能力。</p>
  <p><a href="https://doi.org/10.1007/s00421-023-05274-5" target="_blank" rel="noopener">VDOT</a> 是比赛表现估值。<a href="https://pubmed.ncbi.nlm.nih.gov/30300023/" target="_blank" rel="noopener">ASR 和 SRR</a> 分别用冲刺速度减去、除以 MAS。上述模型独立展示，不叠加到课程配速。</p>
</details>`

export function mountPacing(root,{student,db,open},onChange){
  const $=s=>root.querySelector(s)
  const guest='coach-log:guest-pace'
  const saved=student?student.paceProfile:readLocal(guest)
  const profile={recent:clean(saved?.recent),best:clean(saved?.best)}
  const old=legacy()
  let mode='recent',selected='',revision=0
  const panel=$('#pace-panel')
  panel.innerHTML=`
    <div class="pace-top"><strong>${esc(student?.name||'访客')} · 成绩档案</strong>
      <small id="pace-save" role="status">${student?'本机保存，随完整备份导出':'仅保存在本浏览器'}</small></div>
    <div class="pace-layout">
      <div class="pace-form">
        <div class="pace-modes" role="group" aria-label="成绩档案">
          <button data-mode="recent" aria-pressed="true">近期成绩</button>
          <button data-mode="best" aria-pressed="false">历史最好</button>
        </div>
        <p id="pace-hint"></p>
        <div class="pace-inputs">${fields(primary)}</div>
        <details class="pace-extra" id="advanced"><summary>短跑、1000 m、全马与实测指标</summary>
          <div class="pace-inputs">${fields(extra)}</div>
          <p>MAS 填米/秒，LT1、LT2 填每公里用时。</p>
          <details class="pace-extra" id="curve"></details>
        </details>
        ${old?'<button class="btn small ghost" id="legacy-pace">查看旧版未归属成绩</button>':''}
      </div>
      <div class="pace-report">
        <div id="paces"></div>
        <details class="pace-extra" id="analysis"><summary>能力分析 · CS、VDOT、速度储备</summary><ul id="asr"></ul></details>
        ${methods}
      </div>
    </div>
    <button type="button" class="btn primary" id="back-to-courses">查看课程配速</button>`
  const inputs=[...panel.querySelectorAll('[data-result]')]
  const wrapper=panel.closest('details')
  // Keep a collapsed calculator in sync with the last saved recent results.
  const restoreRecent=()=>{if(mode!=='recent'||panel.querySelector('[aria-invalid=true]')){mode='recent';loadMode()}}
  wrapper.open=!!open
  const updateRoute=()=>{
    if(!root.isConnected)return
    if(!wrapper.open)restoreRecent()
    const page=wrapper.open?'#pace':'#courses'
    if(location.hash==='#pace'||location.hash==='#courses')history.replaceState(null,'',page)
  }
  wrapper.ontoggle=updateRoute
  $('#back-to-courses').onclick=()=>{
    wrapper.open=false
    wrapper.querySelector('summary').focus({preventScroll:true})
    root.scrollIntoView({block:'start'})
  }
  function persist(){
    const stamp=++revision
    const snapshot={recent:{...profile.recent},best:{...profile.best}}
    const status=$('#pace-save')
    status.textContent='保存中…'
    const success=()=>{if(revision===stamp&&!panel.querySelector('[aria-invalid=true]'))status.textContent=student?'已存本机 · 随完整备份导出':'访客 · 已存本浏览器'}
    const fail=()=>{if(revision===stamp)status.textContent='保存失败，仅本次页面有效'}
    if(student){
      student.paceProfile=snapshot
      student.updatedAt=new Date().toISOString()
      db.put('students',student).then(success,fail)
    }else{
      try{localStorage.setItem(guest,JSON.stringify(snapshot));success()}catch{fail()}
    }
  }

  function showReport(r){
    const order=[...all.filter(k=>events[k]&&r.data[k]),'lt','sub','lt1','e','lr','recovery','cs',...Object.keys(events)]
    const keys=[...new Set(order)].filter(k=>r.rows[k])
    if(!keys.includes(selected))selected=keys[0]
    const active=r.rows[selected]
    const title=mode==='recent'?'近期配速':'历史对照 · 不用于课程'
    const numbers=active?`<div class="split-board">
      <div class="pace-top"><label for="split-select">等速分段</label>
        <select id="split-select">${keys.map(k=>`<option value="${k}" ${k===selected?'selected':''}>${names[k]}${r.rows[k].direct?'':' · 估'}</option>`).join('')}</select></div>
      <div class="split-times">${distances.map(d=>`<div><small>${d} m</small><b>${splitText(active,d)}</b></div>`).join('')}</div>
      <p>${active.source} · ${paceText(active)}。等速换算不代表该距离的预计成绩。</p></div>`:''
    const summary=keys.map(k=>{
      const row=r.rows[k]
      return `<button data-split="${k}" aria-pressed="${selected===k}">
        <span>${names[k]}<small>${row.direct?'实录':'估算'}</small></span>
        <b>${paceText(row)}</b><small>${row.source}</small></button>`
    }).join('')
    $('#paces').innerHTML=`${overview(r,mode)}${numbers}<h3>${title}</h3>
      ${!keys.length?'<p>填入任意比赛成绩即可查看分段，1500 m 可留空。</p>':'<p>点选下方配速切换分段。估算结果仅作参考。</p>'}
      ${r.notes.map(n=>`<p class="pace-tip">${esc(n)}</p>`).join('')}
      <div class="pace-rows">${summary}</div>`
    if(active)$('#split-select').onchange=e=>{selected=e.target.value;showReport(r);$('#split-select').focus({preventScroll:true})}
    for(const button of panel.querySelectorAll('[data-split]'))button.onclick=()=>{
      selected=button.dataset.split
      showReport(r)
      $('.split-board').scrollIntoView({block:'nearest'})
      $('#split-select').focus({preventScroll:true})
    }
    $('#asr').innerHTML=metrics(r)
    $('#analysis').hidden=mode==='best'
  }

  function refresh(save=false){
    const raw=Object.fromEntries(inputs.map(input=>[input.dataset.result,input.value.trim()]))
    const r=computePaces(raw,{single:mode==='best'})
    for(const input of inputs){
      const key=input.dataset.result
      const err=r.errors[key]||''
      input.setAttribute('aria-invalid',!!err)
      $('#err-'+key).textContent=err
      if(!err)profile[mode][key]=raw[key]
    }
    if(save)persist()
    else if($('#pace-save').textContent==='有误的输入未保存')$('#pace-save').textContent=student?'本机保存，随完整备份导出':'仅保存在本浏览器'
    if(Object.keys(r.errors).length)$('#pace-save').textContent='有误的输入未保存'
    showReport(r)
    if(mode==='recent'){
      const first=['1500','800','1000','400','3k','5k','10k','half','full','200','100','lt','lt1'].find(k=>r.rows[k]?.direct)
      $('#preview').textContent=r.profile.levels.length>=2?r.profile.levels.length+' 项 · '+(r.profile.conflict?'请核对成绩':r.rows.lt?'阈值 '+paceText(r.rows.lt):'查看整体强度'):first?names[first]+' · '+paceText(r.rows[first]):r.mss?'飞行段 '+r.mss.toFixed(2)+' m/s':'输入任意一项成绩'
      onChange(r.rows)
    }
  }
  function loadMode(){
    for(const input of inputs)input.value=profile[mode][input.dataset.result]
    for(const b of panel.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode)
    $('#pace-hint').textContent=mode==='recent'?'1 项看分段，2 项起看整体强度。请填同期全力成绩，支持秒、分:秒或时:分:秒。':'仅作历史对照，不会混入近期课程。'
    $('#curve').hidden=mode!=='recent'
    for(const input of inputs)input.parentElement.hidden=mode==='best'&&!events[input.dataset.result]
    $('#advanced>p').hidden=mode==='best'
    $('#back-to-courses').textContent=mode==='best'?'查看课程配速（使用近期成绩）':'查看课程配速'
    if(extra.some(k=>profile[mode][k]))$('#advanced').open=true
    selected=''
    refresh()
  }
  for(const b of panel.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;loadMode()}
  for(const input of inputs)input.oninput=()=>{
    if(events[input.dataset.result]&&input.value.trim())selected=input.dataset.result
    refresh(true)
  }
  curveEditor($('#curve'),values=>{
    for(const [key,value] of Object.entries(values))$('#i'+key).value=value
    refresh(true)
  })
  if(old)$('#legacy-pace').onclick=()=>{
    const keys=all.filter(k=>old[k]&&!profile[mode][k]&&(events[k]||mode==='recent'))
    if(!keys.length){$('#pace-save').textContent='没有可补入的旧成绩';return}
    const list=keys.map(k=>names[k]+' '+old[k]).join('、')
    if(!confirm('旧版成绩未绑定学生，已排除默认值。确认将 '+list+' 补入当前档案的空白项？'))return
    for(const k of keys)$('#i'+k).value=old[k]
    refresh(true)
  }
  loadMode()
}
