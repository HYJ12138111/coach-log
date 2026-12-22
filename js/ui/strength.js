import { moves, plans, fieldPlans } from '../lib/exercises.js'
import { trainingMethods } from '../lib/catalog.js'
import { icon } from './visual.js'
import { muscleGuide } from './muscles.js'
import { draw, phase, perspective } from '../lib/pose.js'
import { viewer, viewTools } from './view3d.js'

const mmss = s => [Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')
const restTypes = ['换边','组间间歇','动作间歇']
const sessions = new Map()
let audio
function beep() {
  if (!audio || audio.state !== 'running') return
  const osc = audio.createOscillator(), gain = audio.createGain()
  osc.frequency.value = 740
  gain.gain.setValueAtTime(.11,audio.currentTime)
  gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.32)
  osc.connect(gain).connect(audio.destination)
  osc.start(); osc.stop(audio.currentTime+.34)
}
function newPlan(index) {
  return plans[index][3].split(' ').map(part=>{
    const [id,sets,reps]=part.split(':'), m=moves[id]
    return {...m, sets:+sets||m.sets, reps:+reps||m.reps, done:0, right:false, original:id}
  })
}
const dose=m=>m.sets+' 组 × '+(m.side?'每侧 ':'')+m.reps+(m.hold?' 秒':' 次')
const duration=m=>m.hold?m.reps:m.reps*m.sec
const ground=new Set('bridge dead onebridge longbridge slider thrust sideplank plank push bear climber bird ballbridge sideleg bandbridge cablerow press bandleg bandhold heelhold starplank dbdead'.split(' '))
function box(m){
  if(['jump','box','stickover','minihops'].includes(m.id))return '22 -72 416 403'
  if(['press','ref_spanish','ref_copen','ref_hambridge','ref_nordic'].includes(m.id))return '14 10 432 324'
  if(ground.has(m.id))return '15 95 430 240'
  if(['hingeone','lower','drive','step','snap','hipdrop','hopstick','crossrdl','pogo','singlepogo','yreach','skater'].includes(m.id))return '10 -28 440 363'
  return '46 9 370 321'
}
const thumbnails=new Map()
function thumb(m){
  if(!thumbnails.has(m.id)){
    const sample={pogo:.25,carry:1,hopstick:1.18,linehop:.25,ecc:3,snap:1.5,bandbridge:3,adduct:.8,walkover:.75,stickover:.95}
    Object.assign(sample,{minihops:.325,singlepogo:.25,yreach:5,skater:1,bandtravel:1})
    thumbnails.set(m.id,draw(m,sample[m.id]??m.phases[0][1],true))
  }
  return thumbnails.get(m.id)
}
const facets={group:'部位',equipment:'器械',level:'难度'}
const catalog=4
const fieldStart=plans.indexOf(fieldPlans[0])
const advancedStart=plans.findIndex(([name])=>name==='单腿平衡与伸髋')
const kitCount=Object.values(moves).filter(m=>m.kit).length
const refCount=Object.values(moves).filter(m=>m.reference).length
const valuesFor=(m,k)=>k==='group'?m.groups:k==='equipment'?m.tools:[m[k]]
const total=Object.keys(moves).length
export function renderStrength(root,student,previewMove=null) {
  const key=student||'guest'
  // Plan previews share the library player but have no timer or stored progress.
  const s=previewMove?{index:catalog,pos:0,mode:'ready',lists:{[catalog]:[{...previewMove,done:0,right:false}]}}:
    sessions.get(key)||{index:fieldStart,lists:plans.map((_,i)=>newPlan(i)),pos:0,swap:15,gap:120,sound:true,mode:'ready',paused:false}
  if(!previewMove)sessions.set(key,s)
  const $=sel=>root.querySelector(sel)
  const list=()=>s.lists[s.index], current=()=>list()[s.pos]
  const next=()=>s.index===catalog?-1:list().findIndex((m,j)=>j>s.pos&&m.done<m.sets)
  const resting=()=>restTypes.includes(s.mode)
  const timing=()=>s.mode!=='ready'
  const cameraState={angle:'auto',large:false}
  let display
  let demo=!matchMedia('(prefers-reduced-motion: reduce)').matches, preview=0, speed=1, last=0, lastLabel='',lastDraw=''
  let wake, asking=false, lastAsk=0
  async function stayAwake(retry=false){
    if(!navigator.wakeLock||wake||asking||!root.isConnected||document.hidden)return
    if(retry&&Date.now()-lastAsk<3000)return
    asking=true;lastAsk=Date.now()
    try {
      const lock=await navigator.wakeLock.request('screen')
      wake=lock
      lock.addEventListener('release',()=>{if(wake===lock)wake=null})
      if(!root.isConnected||!timing()||s.paused) lock.release()
    } catch {} finally { asking=false }
  }
  function unlock(){
    try{
      const Audio=window.AudioContext||window.webkitAudioContext
      if(s.sound && Audio){audio??=new Audio();audio.resume().catch(()=>{})}
    } catch {}
    stayAwake()
  }
  if(previewMove)root.insertAdjacentHTML('beforeend','<section class="st"><div class="st-pane"></div></section>')
  else root.insertAdjacentHTML('beforeend',`
    <section class="st">
      <div class="st-intro"><div><div class="kicker">STRENGTH　 /　中长跑</div><h1>力量训练库</h1></div>
      <button class="btn small" id="st-browse">全部 ${total} 项</button>
      <select aria-label="训练阶段和专项组合" id="st-plan">
        <optgroup label="哑铃、弹力带、瑜伽垫与低栏">${fieldPlans.map(([name],i)=>`<option value="${fieldStart+i}">${name}</option>`).join('')}</optgroup>
        ${plans.slice(0,fieldStart).map(([name,sub],i)=>`${i===0?'<optgroup label="阶段计划">':i===4?'</optgroup><optgroup label="动作目录">':i===5?'</optgroup><optgroup label="专项组合">':i===advancedStart?'</optgroup><optgroup label="进阶选练">':''}<option value="${i}">${name}${i===0?' · 各 1 组':i<4?' · '+sub:''}</option>`).join('')}</optgroup>
      </select>
      <button class="btn small" id="st-audio"></button></div>
      <div class="st-field" role="group" aria-label="按训练目标选择组合">
        ${fieldPlans.map(([,label],i)=>`<button type="button" data-field="${fieldStart+i}">${label}</button>`).join('')}
      </div>
      <div id="st-categories" hidden>
        <div class="st-scopes">
          <button id="st-kit" type="button" aria-pressed="false">只看手边器材 · ${kitCount}</button>
          <button id="st-ref" type="button" aria-pressed="false">进阶动作库 · ${refCount}</button>
        </div>
        <div class="st-methods" role="group" aria-label="训练方法，多选取交集">
          ${trainingMethods.map(tag=>`<button type="button" aria-pressed="false" data-method="${tag}">${tag}<span></span></button>`).join('')}
        </div>
        <div class="st-result" role="status"></div>
      </div>
      <div class="st-tip"></div>
      <div id="st-filter" hidden>
        <input id="st-search" type="search" autocomplete="off" placeholder="搜中英文名、肌群或视频" aria-label="搜索全部动作">
        ${Object.entries(facets).map(([k,v])=>`<select aria-label="${v}" id="st-${k}"><option value="">全部${v}</option>${[...new Set(Object.values(moves).flatMap(m=>valuesFor(m,k)))].map(value=>`<option>${value}</option>`).join('')}</select>`).join('')}
        <button class="btn small" id="st-clear">清空筛选</button>
        <select id="st-pick" aria-label="按名称跳到动作"></select>
      </div>
      <div class="st-grid">
        <aside><div class="st-order"><strong>动作列表</strong><span></span></div><div class="st-list"></div></aside>
        <div class="st-pane"></div>
      </div>
      <details class="st-info st-research"><summary>研究依据 · 后程还能不能顶住？</summary>
      <p><a href="https://acsm.org/resistance-training-guidelines-update-2026/" target="_blank" rel="noopener noreferrer">器材与进阶 · ACSM 2026</a>　成人力量训练可使用自由重量、弹力带和自重。以哑铃深蹲、硬拉和分腿蹲为主要力量练习。重量偏轻时，熟练后可改做单腿组合。组次与休息是练习示例。</p>
      <p><a href="https://pubmed.ncbi.nlm.nih.gov/42387592/" target="_blank" rel="noopener noreferrer">田径弹跳训练 · 2026</a>　研究支持弹跳训练改善部分跳跃和短跑指标。低栏迈步练协调，越栏定住练落地控制，不能据此推断最后一圈会快多少。</p>
      <p>后程抬腿困难可能有多种原因。先和教练在相似跑课中对照末两组用时、动作稳定性和次日恢复。不要靠缩短间歇或练到力竭来判断效果。</p>
      <p><a href="https://pubmed.ncbi.nlm.nih.gov/30741859/" target="_blank" rel="noopener noreferrer">800 米专项 · 2021</a>　13 名高水平男子跑者训练 25 周，两组 800 米表现均有改善。样本小，未设只跑步的对照组，无法判定单个动作的贡献。</p>
      <p><a href="https://pubmed.ncbi.nlm.nih.gov/38627351/" target="_blank" rel="noopener noreferrer">跑步表现 · 2024</a>　汇总研究支持较大负荷或组合力量训练，证据确定性从很低到中等。<a href="https://pubmed.ncbi.nlm.nih.gov/38165636/" target="_blank" rel="noopener noreferrer">跑步经济性综述</a>也提示效果受跑速影响。初学先练技术，负荷由教练把关。</p>
      <p><a href="https://pubmed.ncbi.nlm.nih.gov/40016936/" target="_blank" rel="noopener noreferrer">疲劳后表现 · 2025</a>　28 名男子跑者的试验中，力量与弹跳组合改善了 90 分钟跑后的高强度持续能力。该测试与中距离比赛末段不同。</p>
      <p><a href="https://pubmed.ncbi.nlm.nih.gov/41662339/" target="_blank" rel="noopener noreferrer">慢速与等长练习 · 2026</a>　部分力量与跳跃指标改善，跑步表现及经济性未显著改善。组次、节奏与间歇是可调示例，单项练习没有直接验证“耐酸”效果。</p>
      <p><a href="https://pubmed.ncbi.nlm.nih.gov/33499791/" target="_blank" rel="noopener noreferrer">小腿肌腱训练 · 2021</a>　专项干预提示踝跖屈力量与跑步能耗值得关注。这里的徒手提踵只用于练习支撑，不能等同于研究负荷。</p></details>
      <details class="st-info"><summary>使用提示与训练安排</summary>
      <p>预览时点「下蹲」等阶段即可定格，再拖动进度条细看。点倍速可切换半速和四分之一速。肌群图用于定位，稳定肌也会出力。主练与辅助的分工会随姿势和负荷改变。</p>
      <p>动作参考　<a href="https://orthoinfo.aaos.org/en/recovery/hip-conditioning-program/" target="_blank" rel="noopener">髋部肌群 · AAOS</a>　<a href="https://www.acefitness.org/resources/everyone/exercise-library/14/bird-dog/" target="_blank" rel="noopener">鸟狗式 · ACE</a>　<a href="https://pubmed.ncbi.nlm.nih.gov/38156065/" target="_blank" rel="noopener">直膝和屈膝提踵</a>　<a href="https://www.nsca.com/education/articles/kinetic-select/power-clean/" target="_blank" rel="noopener">高翻 · NSCA</a></p>
      <p>阶段按恢复情况选择，无需按周自动升级。先热身，跑量大时从首次体验开始，和教练确认安排。若影响跑课，先减组或暂停。疼痛或异常无力时停止。</p>
      <p>在 3D 画面上左右拖动旋转，上下拖动调整俯视角度。点「3D 斜侧」恢复默认视角。点「2D」查看带橙色观察点的平面演示。</p>
      <p>三维动画按动作要点和关键姿势建模，关节位置、器械和节奏为示意，未使用真人动作捕捉。负重与跳跃请教练现场指导。单侧动作先左后右，换边间歇结束后点开始。全部动作页仅单项跟练。</p>
      <p>专项组合是可选的短练习，和阶段计划择一安排。先选能控制的动作，组次与间歇均可调整。静态动作的演示含入位过程，正式计时全程保持。</p>
      <p>编排参考 <a href="https://pubmed.ncbi.nlm.nih.gov/38165636/" target="_blank" rel="noopener">中长跑力量训练综述</a> · <a href="https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/core-strength/art-20546851" target="_blank" rel="noopener">躯干练习示范</a>。具体组合和剂量是练习示例。</p>
      <p>组数和进度仅在当前打开的页面内按学生分开保留，刷新会重置，不写入跑课统计。请保持页面在前台，系统静音或锁屏可能使提示音失效。</p></details>
    </section>`)
  const sound=()=>{
    $('#st-audio').setAttribute('aria-pressed',String(s.sound))
    $('#st-audio').innerHTML=icon(s.sound?'audio':'mute')+'<span>'+(s.sound?'提示音 开':'提示音 关')+'</span>'
    $('#st-audio').setAttribute('aria-label',s.sound?'关闭提示音':'开启提示音')
  }
  if(!previewMove){
    sound()
    $('#st-audio').onclick=()=>{s.sound=!s.sound;sound();if(s.sound){unlock();beep()}}
  }
  const filters=Object.keys(facets)
  s.methods??=new Set()
  function matches(m){
    if(s.kitOnly&&!m.kit||s.refOnly&&!m.reference)return false
    for(const method of s.methods)if(!m.methods.includes(method))return false
    for(const k of filters){
      const value=$('#st-'+k).value
      if(value&&!valuesFor(m,k).includes(value))return false
    }
    const terms=$('#st-search').value.trim().toLowerCase().split(/\s+/)
    const title=[m.name,m.reference,m.en,m.gear,m.target,m.coach.primary,m.coach.secondary,m.level,...m.tools,...m.groups,...m.methods,m.demo?'真人视频示范':''].join(' ').toLowerCase()
    return terms.every(term=>title.includes(term))
  }
  function menu(){
    $('#st-plan').value=s.index
    const all=s.index===catalog
    $('.st-field').hidden=all
    for(const b of root.querySelectorAll('[data-field]'))b.setAttribute('aria-pressed',String(s.index===+b.dataset.field))
    $('#st-categories').hidden=!all
    $('#st-kit').setAttribute('aria-pressed',String(!!s.kitOnly))
    $('#st-ref').setAttribute('aria-pressed',String(!!s.refOnly))
    $('.st-tip').textContent=all?'手边器材包括瑜伽垫、哑铃、弹力带、软低栏和徒手练习。器材筛选表示这个动作会用到它，完整要求见动作标题。进阶负重和跳跃须由教练确认。':plans[s.index][2]
    $('#st-filter').hidden=!all
    $('#st-browse').innerHTML=icon(all?'arrow':'library')+(all?'返回组合':'全部 '+total+' 项')
    const found=list().map((m,j)=>j).filter(j=>!all||matches(list()[j]))
    if(all){
      for(const b of root.querySelectorAll('[data-method]')){
        const tag=b.dataset.method, on=s.methods.has(tag)
        const count=found.filter(j=>list()[j].methods.includes(tag)).length
        b.setAttribute('aria-pressed',String(on))
        b.querySelector('span').textContent=count
        b.disabled=timing()||(!on&&!count)
      }
      $('.st-result').textContent=found.length+' 项 · '+(s.methods.size?'同时符合 '+[...s.methods].join(' ＋ ')+'，再点取消':'训练方法可多选，显示同时符合的动作')
      $('#st-pick').innerHTML=found.map(j=>`<option value="${j}">${found.length} 项 · ${list()[j].name}</option>`).join('')||'<option>无匹配动作</option>'
      $('#st-pick').disabled=!found.length
      if(found.length)$('#st-pick').value=s.pos
    }
    $('.st-pane').hidden=!found.length
    $('.st-order span').textContent=all?found.length+' 项':list().filter(m=>m.done===m.sets).length+' / '+list().length+' 完成'
    $('.st-list').innerHTML=list().map((m,j)=>{
      if(!found.includes(j))return ''
      return `<button data-move="${j}" aria-pressed="${s.pos===j}"><svg aria-hidden="true" viewBox="${box(m)}">${thumb(m)}</svg><span><b>${m.name}</b><small>${dose(m)}</small></span><em>${m.done===m.sets?'✓':m.done?m.done+'/'+m.sets:String(j+1).padStart(2,'0')}</em></button>`
    }).join('')||'<p class="muted">没有找到，试试“蹲”或“哑铃”。</p>'
    const active=$('.st-list [aria-pressed=true]'), parent=$('.st-list')
    if(active){
      const a=active.getBoundingClientRect(),b=parent.getBoundingClientRect()
      if(a.top<b.top||a.bottom>b.bottom)parent.scrollTop+=a.top-b.top
      if(a.left<b.left||a.right>b.right)parent.scrollLeft+=a.left-b.left
    }
  }
  function choose(index,pos){
    if(timing()&&!confirm('切换会结束当前计时，已完成的组数保留。继续吗？')){ $('#st-plan').value=s.index;return }
    if(index===catalog&&s.index!==catalog){s.previous=[s.index,s.pos];clearFilters()}
    s.index=index;s.pos=pos;s.mode='ready';s.paused=false;wake?.release()
    preview=0;render()
  }
  function clearFilters(){
    s.kitOnly=false
    s.refOnly=false
    s.methods.clear()
    for(const k of [...filters,'search'])$('#st-'+k).value=''
  }
  function filter(){
    const first=list().findIndex(matches)
    if(first>=0&&!matches(current())){s.pos=first;preview=0}
    render()
  }
  if(!previewMove){
    for(const b of root.querySelectorAll('[data-field]'))b.onclick=()=>{
      if(+b.dataset.field!==s.index)choose(+b.dataset.field,0)
    }
    $('#st-kit').onclick=()=>{s.kitOnly=!s.kitOnly;filter()}
    $('#st-ref').onclick=()=>{s.refOnly=!s.refOnly;filter()}
    for(const b of root.querySelectorAll('[data-method]'))b.onclick=()=>{
      const tag=b.dataset.method
      if(s.methods.has(tag))s.methods.delete(tag)
      else s.methods.add(tag)
      filter()
    }
    $('#st-plan').onchange=e=>choose(+e.target.value,0)
    $('#st-browse').onclick=()=>s.index===catalog?choose(...(s.previous||[0,0])):choose(catalog,0)
    $('#st-pick').onchange=e=>choose(catalog,+e.target.value)
    $('#st-clear').onclick=()=>{clearFilters();filter()}
    $('#st-search').oninput=filter
    for(const k of filters)$('#st-'+k).onchange=filter
    $('.st-list').onclick=e=>{
      const b=e.target.closest('[data-move]')
      if(b&&+b.dataset.move!==s.pos)choose(s.index,+b.dataset.move)
    }
  }
  // A plan slot keeps its own versions. Switching never resets another movement's work.
  function guidance(m){
    const catalogView=s.index===catalog
    const {why,ready,easier,harder}=m.path||{}
    if(!why&&m.original===m.id)return ''
    const choices=new Map()
    if(easier)choices.set(easier,'退阶')
    if(harder)choices.set(harder,'进阶')
    if(!catalogView&&m.original!==m.id)choices.set(m.original,'还原')
    const buttons=[...choices].map(([id,label])=>{
      const inList=list().some(x=>x.id===id)
      return `<button type="button" class="btn small soft" data-variant="${id}">${label} · ${moves[id].name}${!catalogView&&inList?'（查看）':''}</button>`
    }).join('')
    return `<div class="st-path">
      ${why?`<div><b>练习目的</b> ${why}</div><div><b>进阶条件</b> ${ready}</div>`:''}
      ${buttons?`<div class="row wrap">${buttons}</div><small>${catalogView?'点选查看对应动作。':'替换后采用新动作的组次，不增加项目。计时中无法切换。'}</small>`:''}
    </div>`
  }
  function changeVariant(id){
    if(timing()||!moves[id])return
    const j=list().findIndex(x=>x.id===id)
    if(j>=0){
      if(s.index===catalog&&!matches(list()[j])){
        const keepKit=s.kitOnly&&moves[id].kit
        clearFilters();s.kitOnly=keepKit
      }
      choose(s.index,j)
    }else{
      const m=current()
      if(m.right||m.done)return
      s.variants??=new Map()
      const key=s.index+'-'+s.pos+'-'
      s.variants.set(key+m.id,m)
      list()[s.pos]=s.variants.get(key+id)||{...moves[id],original:m.original,done:0,right:false}
      preview=0;render()
    }
    $('.st-pane').scrollIntoView({block:'start'})
  }
  function render(){
    const m=current()
    display?.dispose()
    lastDraw=lastLabel=''
    if(!previewMove)menu()
    const num=(k,n,v,max,min=0)=>`<label>${n}<input type="number" inputmode="numeric" min="${min}" max="${max}" data-val="${k}" value="${v}"></label>`
    $('.st-pane').innerHTML=`
      <div class="st-stage">
        <div class="st-title"><h2>${m.name}</h2><small><b>${m.level}</b> ${m.target}　/　${m.gear}</small></div>
        <div class="st-art">
          <svg role="img" aria-label="${m.name}${perspective(m)}演示" viewBox="${box(m)}"></svg>
          <canvas tabindex="0" role="img" aria-label="${m.name}三维演示，拖动或用方向键调整视角"></canvas>
          <span class="st-drag">拖动旋转</span>
          <b id="st-phase"></b><span id="st-time"></span>
        </div>
        ${viewTools}
        <div class="st-force"><b>发力</b><span></span></div>
        <div class="st-phases" role="group" aria-label="点选动作阶段，暂停查看发力细节"></div>
        <div class="st-scrub"><button id="st-play"></button><input aria-label="演示进度" type="range" min="0" max="1000" value="0"><button id="st-speed">${speed}×</button></div>
      </div>
      ${previewMove?'':`<div class="st-desk">
        <div class="st-clock">
          <span id="st-status" role="status"></span>
          <div class="st-dial">
            <svg viewBox="0 0 220 220" aria-hidden="true">
              <circle cx="110" cy="110" r="105" stroke="#31556b" stroke-width="5"/>
              <circle class="st-arc" cx="110" cy="110" r="105" stroke="#8bdfdd" stroke-width="5" stroke-linecap="round" stroke-dasharray="659.735" transform="rotate(-90 110 110)"/>
              <circle cx="110" cy="110" r="94" stroke="#6690a0" stroke-width="5" stroke-dasharray="1 8.84366"/>
            </svg>
            <strong id="st-digits"></strong>
          </div>
          <span id="st-count"></span>
        </div>
        <div class="st-actions"><button id="st-main" class="btn primary"></button><button id="st-reset" class="btn" aria-label="重置当前动作" title="重置当前动作">${icon('reset')}<span>重置</span></button>
          <button id="st-add" class="btn">＋15 秒</button><button id="st-skip" class="btn">跳过间歇</button></div>
        <div class="st-desc"></div>
        <details id="st-edit"><summary>${icon('settings')}调整组次和间歇</summary><div>
          ${num('sets','组数',m.sets,12,1)}${num('reps',m.hold?'保持秒数':m.side?'每侧次数':'次数',m.reps,120,1)}
          ${num('rest','组间秒数',m.rest,600)}${m.side?num('swap','换边秒数',s.swap,300):''}
          ${s.index!==catalog?num('gap','动作间秒数',s.gap,600):''}
        </div></details>
      </div>`}
      <section class="st-cues"><div class="st-cue-head"><h3>动作要领</h3>
        ${m.demo?`<a class="btn soft small" href="${m.demo[1]}" target="_blank" rel="noopener noreferrer" aria-label="查看${m.name}真人视频，在新窗口打开">视频 · ${m.demo[0]} ↗</a>`:''}</div>
        ${muscleGuide(m.coach)}
        <div class="st-steps">${m.phases.map(([label],i)=>`<div><b>${label}</b>${m.coach.cues[i]}</div>`).join('')}</div>
        ${s.index===catalog?`<div class="st-tags">${[...new Set([...m.methods,...m.groups,...m.tools])].map(tag=>`<span>${tag}</span>`).join('')}</div>
          ${m.reference?`<small>进阶动作库 · ${m.reference} / ${m.en}</small>`:''}`:''}
        <ol>${m.notes.map(n=>`<li>${n}</li>`).join('')}</ol><p>${m.avoid}</p>${previewMove?'':guidance(m)}</section>`
    display=viewer($('.st-stage'),cameraState,()=>{lastDraw='';paint()})
    for(const b of root.querySelectorAll('[data-variant]'))b.onclick=()=>changeVariant(b.dataset.variant)
    $('#st-play').onclick=()=>{demo=!demo;controls()}
    $('#st-speed').onclick=()=>{speed=speed===1?.5:speed===.5?.25:1;$('#st-speed').textContent=speed+'×'}
    $('.st-phases').onclick=e=>{
      const b=e.target.closest('[data-phase]')
      if(!b||timing())return
      const i=+b.dataset.phase
      preview=m.phases.slice(0,i).reduce((n,[,dur])=>n+dur,0)+m.phases[i][1]*.5
      demo=false;controls()
      $('.st-phases button[data-phase="'+i+'"]').focus({preventScroll:true})
    }
    $('.st-scrub input').oninput=e=>{preview=m.sec*e.target.value/1000;demo=false;controls()}
    if(previewMove)return controls()
    $('#st-edit').onchange=e=>{
      const k=e.target.dataset.val
      if(!k)return
      const v=Math.min(+e.target.max,Math.max(k==='sets'?Math.max(1,m.done+(m.right?1:0)):+e.target.min,Math.round(+e.target.value)))
      if(k==='swap'||k==='gap')s[k]=v
      else m[k]=v
      e.target.value=v
      menu();controls()
    }
    $('#st-main').onclick=()=>{
      if(timing()){
        if(s.paused){s.end=Date.now()+s.left*1000;s.paused=false;unlock()}
        else {s.left=remaining();s.paused=true;wake?.release()}
        controls()
      }else if(m.done===m.sets){
        if(next()>=0)choose(s.index,next())
        else {m.done=0;m.right=false;render()}
      }else{
        begin('准备',3);unlock()
        if(innerWidth<=700||innerHeight<750) $('.st-pane').scrollIntoView({block:'start'})
      }
    }
    $('#st-reset').onclick=()=>{
      if((m.done||m.right||timing())&&!confirm('重置本动作的计时和已完成组数？'))return
      m.done=0;m.right=false;s.mode='ready';s.paused=false;preview=0;wake?.release();render()
    }
    $('#st-add').onclick=()=>{s.total+=15;s.end+=15000;if(s.paused)s.left+=15;paint()}
    $('#st-skip').onclick=()=>finishRest()
    lastDraw='';controls()
  }
  function controls(){
    const m=current(), finished=m.done===m.sets
    $('#st-play').innerHTML=icon(demo?'pause':'play')+(demo?'暂停演示':'播放演示')
    if(!previewMove){
      $('#st-kit').disabled=$('#st-ref').disabled=timing()
      for(const b of root.querySelectorAll('[data-method]'))b.disabled=timing()||(!s.methods.has(b.dataset.method)&&b.querySelector('span').textContent==='0')
      for(const el of root.querySelectorAll('#st-filter > *'))el.disabled=timing()||$('.st-pane').hidden&&el.id==='st-pick'
      for(const b of root.querySelectorAll('[data-variant]')){
        const locked=s.index!==catalog&&(m.done>0||m.right)&&!list().some(x=>x.id===b.dataset.variant)
        b.disabled=timing()||locked
        if(locked)$('.st-path small').textContent='已记录的组数会保留。若要替换动作，请先重置本项。'
      }
      $('#st-main').textContent=timing()?(s.paused?'继续':'暂停'):finished?(next()>=0?'下一动作':'再练一次'):m.right?'开始右侧':m.done?'开始下一组':'开始跟练'
      $('#st-main').insertAdjacentHTML('afterbegin',icon(timing()&&!s.paused?'pause':finished?'arrow':'play'))
      $('.st').classList.toggle('is-timing',timing())
      for(const el of root.querySelectorAll('.st-scrub > *'))el.disabled=timing()
      $('#st-add').hidden=$('#st-skip').hidden=!resting()
      $('#st-edit').hidden=timing()
      $('.st-clock').classList.toggle('is-rest',resting())
      $('.st-desc').textContent=dose(m)+' · '+(m.sets>1?'组间 '+m.rest+' 秒':'单组')+(m.side?' · 换边 '+s.swap+' 秒':'')+(next()>=0?' · 动作间 '+s.gap+' 秒':'')
    }
    $('.st-phases').innerHTML=m.phases.map(([n,d],i)=>`<button type="button" data-phase="${i}" ${timing()?'disabled':''}>${n} <b>${m.hold&&previewMove?'':(m.hold?m.reps:d)+'s'}</b></button>`).join('')
    lastLabel=''
    paint()
  }
  const remaining=()=>s.paused?s.left:Math.max(0,(s.end-Date.now())/1000)
  function begin(mode,seconds){
    s.mode=mode;s.paused=false;s.total=seconds;s.end=Date.now()+seconds*1000
    if(!seconds)finishRest()
    else controls()
  }
  function finishRest(){
    const advance=s.mode==='动作间歇'&&next()>=0
    s.mode='ready';s.paused=false;preview=0;wake?.release()
    if(advance)s.pos=next()
    render()
  }
  function advance(){
    if(s.sound)beep()
    const m=current()
    if(resting())return finishRest()
    if(s.mode==='准备')return begin('跟练',duration(m))
    if(m.side&&!m.right){m.right=true;return begin('换边',s.swap)}
    m.right=false;m.done++;menu()
    if(m.done<m.sets)return begin('组间间歇',m.rest)
    if(next()>=0)return begin('动作间歇',s.gap)
    finishRest()
  }
  function paint(){
    const m=current(),run=s.mode==='跟练',r=resting(),done=m.done===m.sets
    const left=timing()?remaining():done?0:duration(m),elapsed=run?s.total-left:0
    const t=run?(m.hold?elapsed*m.sec/m.reps:elapsed%m.sec):timing()?0:preview
    const frame=phase(m,t),wall=m.hold&&!timing(),cue=wall&&t<2?'进入姿势':wall&&t>m.sec-2?'还原':frame.name
    const tag=frame.i+'-'+s.mode+'-'+s.paused+'-'+m.id+cue
    if(tag!==lastLabel){
      lastLabel=tag
      $('#st-phase').textContent=r?'休息':s.mode==='准备'?'准备':cue
      $('.st-phases').querySelectorAll('button').forEach((n,i)=>{
        n.classList.toggle('now',i===frame.i&&!r)
        n.setAttribute('aria-pressed',String(i===frame.i&&!r))
      })
      $('.st-force b').textContent=r?'间歇':'发力'
      $('.st-force span').textContent=r?'放松呼吸，准备下一个动作阶段':m.coach.cues[frame.i]
      if(!previewMove)$('#st-status').textContent=(s.paused?'已暂停 · ':'')+(timing()?s.mode:done?'动作完成':'准备跟练')+(m.side&&!done&&!r?(m.right?' · 右侧':' · 左侧'):'')
    }
    const drawKey=m.id+'-'+(m.hold&&cue==='保持'&&m.id!=='ref_suitcase'?'hold':Math.round(t*30))+(m.right?'r':'l')
    if(drawKey!==lastDraw){
      lastDraw=drawKey
      if(!display.paint(m,t,wall))$('.st-art svg').innerHTML='<path d="M20 305 H450" stroke="#acc1c5" stroke-width="1"/><g'+(m.right?' transform="translate(460 0) scale(-1 1)"':'')+'>'+draw(m,t,false,wall)+'</g>'
    }
    $('#st-time').textContent=wall?'入位示意':m.hold?m.reps+'s 保持':m.sec+'s / 次'
    $('.st-scrub input').value=Math.round(t/m.sec*1000)
    if(previewMove)return
    $('#st-digits').textContent=mmss(Math.ceil(left))
    $('.st-arc').style.strokeDashoffset=timing()?659.735*(1-left/s.total):0
    const count='第 '+Math.min(m.done+1,m.sets)+' / '+m.sets+' 组'
    $('#st-count').textContent=r?(s.mode==='动作间歇'?'下一项 · '+list()[next()].name:s.mode==='换边'?'休息后换右侧 · '+count:'接下来 · '+count):done?'已完成 '+m.done+' 组':count+'　'+(m.hold?'保持':run?'第 '+(1+Math.floor(elapsed/m.sec))+' / '+m.reps+' 次':(m.side?'每侧 ':'')+m.reps+' 次')
  }
  function loop(ts){
    if(!root.isConnected){
      display?.dispose()
      if(timing()&&!resting()&&!s.paused){s.left=remaining();s.paused=true}
      wake?.release()
      return
    }
    if(ts-last>=32){
      // iOS drops the wake lock when the app leaves the foreground; take it back while a timer runs.
      if(timing()&&!s.paused&&!wake)stayAwake(true)
      if(timing()&&!s.paused&&remaining()<=0)advance()
      if(!timing()&&demo)preview=(preview+Math.min(.1,(ts-last)/1000)*speed)%current().sec
      if((timing()&&!s.paused)||(!timing()&&demo))paint()
      last=ts
    }
    requestAnimationFrame(loop)
  }
  render();requestAnimationFrame(loop)
}
