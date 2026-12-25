import {types,planType,preset} from './physical.js'
import {editPlan,fmtSec} from '../lib/plan-edit.js'
import {openPlanEditor,planBrief,saveHint} from './plan-editor.js'
import {summarizeReps} from '../lib/quickgen.js'
import {build,days,starter,describe,fromRows} from '../lib/designer.js'
import {validateBackup,mergeBackup} from '../lib/backup.js'
import {createTemplate} from '../lib/model.js'
import {readyPlans,planLessons,weeklyKm} from '../lib/plans.js'
import {parseNarrative} from '../lib/narrative.js'
import {courseChoices} from './courses.js'
import {courseDemo} from './move-preview.js'
import {bindDrag} from './drag.js'
import {lane} from './lane.js'
import {startLesson} from './plans.js'
import {followPlans} from '../lib/follow.js'
import {plans} from '../lib/exercises.js'
import {icon} from './visual.js'
import {esc,el} from './dom.js'
import {showView,toast,currentStudent} from './app.js'

const opts=(list,value)=>list.map(x=>`<option ${x===value?'selected':''}>${esc(x)}</option>`).join('')
const metrics={time:['时间','分钟'],km:['距离','公里'],load:['负荷','TL']}
function amount(key,n){
  if(key==='km')return Math.round(n*100)/100+' 公里'
  if(key==='load')return '负荷 '+n
  const m=Math.max(1,Math.round(n/60))
  return m<60?m+' 分钟':Math.floor(m/60)+' 小时'+(m%60?' '+m%60+' 分':'')
}
function total(list,key){
  const values=list.map(t=>t.stats[key]).filter(v=>v!=null)
  return values.length?values.reduce((a,b)=>a+b,0):null
}
// Time is a lower bound when a lesson holds distances without a pace.
const facts=(stats,partial)=>[stats.time?amount('time',stats.time)+(partial?'以上':''):'',stats.km?amount('km',stats.km):'',stats.load!=null?amount('load',stats.load):''].filter(Boolean)

function lessonCard(t){
  const d=t.design,slot='第'+d.week+'周 '+days[d.day]+' '
  // Ready plans name the week and day first. On its own day that only repeats the heading.
  const name=t.name.startsWith(slot)?t.name.slice(slot.length):t.name
  const body=types.filter(type=>d.sport===type||t.reps.some(r=>r.exerciseType===type))
  const info=facts(t.stats,t.stats.partial)
  if(d.sport!=='跑步')info.push((Number(d.estimate?.sets)||t.stats.reps.length)+' 组')
  return `<article class="wk-lesson"><button type="button" class="wk-open" data-open="${esc(t.id)}">
      <strong>${esc(name)}</strong>${lane(t.reps)}
      ${d.description&&d.description!==t.name?`<span class="wk-note">${esc(d.description)}</span>`:planBrief(t.reps,3)}
      <span class="wk-facts">${info.map(x=>`<span>${esc(x)}</span>`).join('')}${body.map(type=>`<span class="wk-body">${type}</span>`).join('')}</span></button>
    <i class="wk-grip" data-id="${esc(t.id)}" title="拖到另一天" aria-hidden="true">⠿</i>${courseDemo(t.reps)}</article>`
}

// The board opens where it was left, so week 5 of a plan is not four taps away.
const PLACE='coach-log:week'
const readPlace=()=>{try{return JSON.parse(localStorage.getItem(PLACE))||{}}catch{return {}}}

export async function mount(root,state,params){
  const box=el('<section class="wk" aria-label="周计划"></section>')
  let all=[],items=[],plan,week,metric='time',busy=false
  async function load(){
    all=(await state.db.getAll('templates')).filter(t=>!t.archived)
    items=[]
    for(const t of all.filter(t=>t.design)){
      try{items.push({...t,stats:build(t.design)})}catch{toast('有课程格式异常，请在我的计划中核对')}
    }
    items.sort((a,b)=>a.updatedAt.localeCompare(b.updatedAt))
  }
  await load()
  if(!root.isConnected)return
  root.append(box)
  const left=readPlace(),known=items.some(t=>t.design.plan===left.plan)
  plan=params.plan||(known?left.plan:items.at(-1)?.design.plan)||'我的训练计划'
  week=params.week||(!params.plan&&known&&left.week)||items.find(t=>t.design.plan===plan)?.design.week||1

  function draw(){
    const lessons=items.filter(t=>t.design.plan===plan),last=Math.max(0,...lessons.map(t=>t.design.week))
    const list=lessons.filter(t=>t.design.week===week).sort((a,b)=>a.createdAt.localeCompare(b.createdAt))
    const cols=days.map((_,i)=>list.filter(t=>t.design.day===i))
    const plans=[...new Set([plan,...items.map(t=>t.design.plan)])]
    const sum={time:total(list,'time'),km:total(list,'km'),load:total(list,'load')}
    const bars=cols.map(col=>total(col,metric)),max=Math.max(...bars,1)
    const chart=box.querySelector('.wk-total')?.open
    const free=cols.findIndex(col=>!col.length)
    Object.assign(params,{plan,week}) // switching students keeps the week on screen
    try{localStorage.setItem(PLACE,JSON.stringify({plan,week}))}catch{}
    box.innerHTML=`<div class="wk-top"><h1><select aria-label="切换周计划" id="ds-plan">${opts(plans,plan)}</select></h1>
      <div class="wk-week"><button type="button" data-week="-1" aria-label="上一周" ${week===1?'disabled':''}>${icon('back')}</button>
        <b>第 ${week} 周${last>1?`<small>共 ${last} 周</small>`:''}</b><button type="button" data-week="1" aria-label="下一周" ${week===52?'disabled':''}>${icon('chevron')}</button></div>
      <button type="button" class="btn primary" data-day="${free<0?0:free}">${icon('plus')} 加一节课</button>
      <details class="wk-more"><summary class="btn">更多</summary><div>
        <button type="button" data-ready><b>现成计划</b><small>恢复期、过渡期、基础期，加入就能用</small></button>
        <button type="button" data-import><b>导入课表</b><small>打开课表文件或备份文件</small></button>
        <button type="button" data-create><b>新建一份周计划</b><small>另起一个名字，从第 1 周排起</small></button></div></details>
      <input type="file" accept=".json,application/json" id="ds-file" hidden></div>
      ${list.length?`<details class="fold wk-total" ${chart?'open':''}><summary><b>这周 ${list.length} 节课</b><span>${facts(sum,list.some(t=>t.stats.partial)).join(' · ')}</span></summary>
        <div class="chips" role="group" aria-label="每天多少">${Object.entries(metrics).map(([k,[name,unit]])=>`<button type="button" class="chip" data-metric="${k}" aria-pressed="${metric===k}">${name}<small>${unit}</small></button>`).join('')}</div>
        ${sum[metric]==null?`<p class="muted">这周的课都没有${metrics[metric][0]}。${metric==='load'?'可以点开一节课，在「更多设置」里填。':''}</p>`
          :`<div class="wk-bars">${bars.map((v,i)=>`<div><b>${v==null?'—':metric==='time'?Math.round(v/60):Math.round(v*100)/100}</b><i style="height:${v?Math.max(3,Math.round(80*v/max)):0}px"></i><span>${days[i]}</span></div>`).join('')}</div>`}</details>`
        :`<div class="wk-none"><p>${items.length?'这一周还没有课。':'还没有周计划。加入一份排好的，或从任意一天开始自己排。'}</p>${items.length?'':'<button type="button" class="btn" data-ready>看现成计划</button>'}</div>`}
      <div class="wk-days">${cols.map((col,i)=>`<section data-col="${i}" aria-label="${days[i]}"><h2>${days[i]}</h2><div class="wk-list">${col.map(lessonCard).join('')}</div>
        <button type="button" class="wk-add" data-day="${i}" aria-label="${days[i]}加一节课">${icon('plus')}</button></section>`).join('')}</div>`
  }
  draw()

  const edit=(day,t=null)=>editCourse(root,state,{plan,week,day,t,all},async(p,w)=>{plan=p;week=w;await load();draw()}).catch(err=>toast(err.message))
  async function move(t,day){
    if(!t||busy||day===t.design.day)return
    busy=true
    const {stats,...original}=t
    try{
      await state.db.revise('templates',original,{...original,design:{...original.design,day},updatedAt:new Date().toISOString()})
      toast('已移到'+days[day])
    }catch(err){toast(err.message)}
    finally{busy=false}
    await load()
    draw()
  }
  bindDrag(box,'.wk-grip',{
    label:grip=>grip.closest('.wk-lesson').querySelector('strong').textContent,
    target:under=>under.closest('[data-col]'),
    drop:(grip,over)=>move(items.find(t=>t.id===grip.dataset.id),+over.dataset.col)
  })
  box.onchange=async e=>{
    if(e.target.id==='ds-plan'){
      plan=e.target.value
      week=Math.min(...items.filter(t=>t.design.plan===plan).map(t=>t.design.week))
      if(!Number.isFinite(week))week=1
      return draw()
    }
    if(e.target.id!=='ds-file'||!e.target.files.length)return
    const file=e.target.files[0]
    e.target.value=''
    try{
      if(file.size>8000000)throw Error('课表文件过大')
      const obj=JSON.parse(await file.text())
      validateBackup(obj)
      const templates=obj.templates.filter(t=>t.design&&!t.archived)
      if(!templates.length)throw Error('文件中没有周课表')
      for(const t of templates){
        if(typeof t.id!=='string'||!t.id||typeof t.name!=='string'||!t.name||typeof t.design.plan!=='string'||
           !Number.isInteger(t.design.day)||!days[t.design.day]||!Number.isInteger(t.design.week)||t.design.week<1||t.design.week>52||
           !['跑步',...types].includes(t.design.sport)||t.design.steps.length>240)throw Error('请检查课表内容')
        t.reps=build(t.design).reps
      }
      const local=await state.db.getAll('templates')
      const fresh=templates.filter(t=>!local.some(x=>x.id===t.id))
      if(fresh.length){
        const {merged}=mergeBackup({},{templates:fresh})
        await state.db.importAll({templates:merged.templates})
      }
      toast(fresh.length?'已导入 '+fresh.length+' 节课':'这些课已导入，不重复添加')
      await showView('library',{designer:true,plan:templates[0].design.plan,week:templates[0].design.week})
    }catch(err){toast('课表导入失败 · '+err.message)}
  }
  box.onclick=e=>{
    if(!e.target.closest('.wk-more'))box.querySelector('.wk-more').open=false
    const b=e.target.closest('button')
    if(!b)return
    const a=b.dataset
    if(a.ready!=null){box.querySelector('.wk-more').open=false;return openReady(root,state)}
    if(a.import!=null)return box.querySelector('#ds-file').click()
    if(a.open)return edit(0,items.find(t=>t.id===a.open))
    if(a.day!=null)return edit(+a.day)
    if(a.create!=null){
      const month=new Date().getMonth()+1+' 月周计划',taken=n=>items.some(t=>t.design.plan===n)
      let free=month
      for(let n=2;taken(free);n++)free=month+' '+n
      const name=prompt('这份周计划叫什么？',free)?.trim()
      if(!name)return
      if(name.length>40)return toast('计划名最多 40 字')
      plan=name;week=1;draw();return edit(0)
    }
    if(a.week)week+=+a.week
    else if(a.metric)metric=a.metric
    else return
    draw()
  }
  if(params.ready){
    params.ready=false // do not reopen when the page redraws
    openReady(root,state)
  }
}

// Built-in plans are copied into the coach's own library, where every lesson stays editable.
function openReady(root,state){
  const dlg=el('<dialog class="sheet wk-ready" aria-label="现成计划"></dialog>')
  root.append(dlg)
  dlg.onclose=()=>dlg.remove()
  const saved=async name=>(await state.db.getAll('templates')).filter(t=>t.design?.plan===name)
  async function draw(){
    const cards=[]
    for(const p of readyPlans){
      const active=(await saved(p.name)).filter(t=>!t.archived).length
      const lessons=planLessons(p),days=Math.max(...Array.from({length:p.weeks},(_,w)=>lessons.filter(t=>t.design.week===w+1).length))
      cards.push(`<article><h3>${esc(p.name)}</h3><p><b>适合：</b>${esc(p.fit)}</p><p>${esc(p.about)}</p>
        <p>共 ${lessons.length} 节课，每周最多练 ${days} 天</p>
        <p>每周约 ${weeklyKm(lessons).join(' → ')} 公里</p>
        <div class="row">${active?`<button type="button" class="btn" data-view-plan="${p.key}">看课表</button><button type="button" class="btn ghost danger" data-drop="${p.key}">移出</button>`
          :`<button type="button" class="btn" data-add-plan="${p.key}">${icon('plus')} 加入周计划</button>`}</div></article>`)
    }
    dlg.innerHTML=`<header><h2>现成计划</h2><button type="button" data-close aria-label="关闭">${icon('close')}</button></header>
      <div class="sheet-body"><p>按恢复期、过渡期、基础期的顺序接着练，同一时间只练一份。加入后每节课都能改。只保存课表，不会生成训练记录。</p>${cards.join('')}
      <p class="muted">公里数是估算，实际强度看课程说明里的目标 RPE，或用<a href="#pace">配速计算</a>按近期成绩查。力量重量需要自己填。出现疼痛就停练，因伤病停训的先问过医生。</p></div>`
  }
  let busy=false
  dlg.onclick=async e=>{
    if(e.target===dlg||e.target.closest('a'))return dlg.close()
    const b=e.target.closest('button')
    if(!b||busy)return
    const a=b.dataset
    if(a.close!=null)return dlg.close()
    const p=readyPlans.find(p=>p.key===(a.viewPlan||a.addPlan||a.drop))
    if(!p)return
    busy=true
    try{
      const now=new Date().toISOString()
      if(a.drop){
        const active=(await saved(p.name)).filter(t=>!t.archived)
        if(!confirm('移出「'+p.name+'」的 '+active.length+' 节课？训练记录会保留，以后可以再加入。'))return
        await state.db.importAll({templates:active.map(t=>({...t,archived:true,updatedAt:now}))})
        dlg.close()
        toast('已移出 '+active.length+' 节课')
        return showView('library',{designer:true})
      }
      if(a.addPlan){
        const local=await state.db.getAll('templates'),known=new Set(local.map(t=>t.id))
        // Bring back edited copies as they were. Superseded versions stay in the archive.
        const back=local.filter(t=>t.design?.plan===p.name&&t.archived&&!t.supersededBy).map(t=>({...t,archived:false,updatedAt:now}))
        const fresh=planLessons(p).filter(t=>!known.has(t.id))
        await state.db.importAll({templates:[...back,...fresh]})
        toast('已加入 '+(back.length+fresh.length)+' 节课')
      }
      dlg.close()
      await showView('library',{designer:true,plan:p.name,week:1})
    }catch(err){toast(err.message)}
    finally{busy=false}
  }
  draw().then(()=>dlg.showModal()).catch(err=>{dlg.remove();toast(err.message)})
}

export async function editCourse(root,state,{plan,week,day,t,all},back){
  const d=structuredClone(t?.design||{plan,week,day,sport:'跑步',description:'',steps:starter('跑步')})
  const saved=all.filter(x=>x.design||x.reps.length&&x.reps.every(r=>r.distanceM>0))
  const count=t?(await state.db.getAll('sessions')).filter(s=>s.templateId===t.id).length:0
  if(!root.isConnected||root.querySelector('.pe[open]'))return
  const model=editPlan({steps:d.steps})
  // The coach's own load and estimate describe the old content. Drop them once it changes.
  let loadTouched=false
  const settings=`<label>带入已有内容<select id="ds-library">
      <option value="">不带入</option>
      <optgroup label="我的计划">${saved.map((x,i)=>`<option value="t${i}">${esc(x.name)}</option>`).join('')}</optgroup>
      <optgroup label="中长跑课程 · 带入要求，自定分段">${courseChoices.map((x,i)=>`<option value="r${i}">${esc(x.n)}</option>`).join('')}</optgroup>
      ${types.map(type=>`<optgroup label="${type}">${plans.map(([n],i)=>n==='全部动作'||planType(i)!==type?'':`<option value="s${i}">${esc(n)}</option>`).join('')}</optgroup>`).join('')}
    </select></label>
    <label>训练类型<select id="ds-sport">${opts(['跑步',...types],d.sport)}</select></label>
    <label>所属周计划<input maxlength="40" id="ds-title" value="${esc(d.plan)}"></label>
    <label>第几周<input id="ds-week" type="number" inputmode="numeric" min="1" max="52" value="${esc(d.week)}"></label>
    <label>训练日<select id="ds-day">${opts(days,days[d.day])}</select></label>
    <label>计划负荷 TL（选填）<input id="ds-load" type="number" inputmode="numeric" min="0" max="9999" placeholder="未设置" value="${esc(d.load)}"></label>
    <label class="wide">描述<textarea id="ds-desc" maxlength="300" placeholder="训练目的、技术要求或教练安排">${esc(d.description)}</textarea></label>`
  const draft=steps=>({...d,steps,load:!loadTouched&&t&&model.changed()?'':dlgValue('#ds-load'),estimate:model.changed()?null:d.estimate})
  let dlg
  const dlgValue=q=>dlg?.querySelector(q).value??d.load
  openPlanEditor(root,{
    title:t?'编辑这节课':'加一节课',name:t?.name||'跑步',nameMax:60,plan:model,fresh:!t,settings,running:d.sport==='跑步',
    settingsLabel:x=>'第 '+x.querySelector('#ds-week').value+' 周 '+x.querySelector('#ds-day').value+' · '+x.querySelector('#ds-title').value,
    exerciseType:()=>d.sport==='跑步'?'力量训练':d.sport,
    actions:t?[{key:'copy',label:'另存副本'},{key:'start',label:'保存并开始'}]:[],
    stats:steps=>{
      if(t&&!loadTouched&&dlg)dlg.querySelector('#ds-load').value=model.changed()?'':d.load??''
      const info=build(draft(steps))
      return [(info.partial?'已知时长 ':'约 ')+fmtSec(Math.round(info.time/60)*60||info.time),info.km?Math.round(info.km*100)/100+' 公里':'',info.load!=null?info.load+' TL':''].filter(Boolean).join(' · ')
    },
    hint:(changed,name)=>t?saveHint(count,changed,name!==t.name):'',
    getText:()=>{try{return summarizeReps(build({steps:model.result()}).reps.filter(r=>r.distanceM))}catch{return ''}},
    readText:text=>{
      const parsed=parseNarrative(text)
      if(!parsed.planOnly)throw Error('这里只排计划，跑完的成绩请到今天页填写')
      const steps=fromRows(parsed.rows),now=model.result()
      const keep=s=>['热身','放松','动作'].includes(s.type)||s.parts?.some(x=>x.type==='动作')
      const at=now.findIndex(s=>!keep(s))
      const before=at<0?now.filter(s=>s.type==='热身'):now.slice(0,at)
      return [...before,...steps,...now.filter(s=>keep(s)&&!before.includes(s))]
    },
    addSteps:course=>course.steps,
    bind:({dlg:box,plan:m,draw,refresh,setRunning,touch})=>{
      dlg=box
      const $=q=>box.querySelector(q),name=$('#pe-name')
      const sport=v=>{if(name.value===d.sport)name.value=v;d.sport=v;$('#ds-sport').value=v;setRunning(v==='跑步')}
      $('#ds-load').addEventListener('input',()=>{loadTouched=true})
      $('#ds-library').onchange=e=>{
        const v=e.target.value,i=+v.slice(1)
        e.target.value=''
        if(!v||(t||m.changed())&&!confirm('带入课程内容并替换当前训练段？'))return
        let kind='跑步',steps,title,description
        if(v[0]==='s'){kind=planType(i);title=plans[i][0];description=plans[i][2];steps=preset(i)}
        else if(v[0]==='r'){const c=courseChoices[i];title=c.n;description=c.set;steps=[{type:'训练',unit:'自由',value:''}]}
        else{
          const x=saved[i]
          title=x.name;description=x.design?.description||x.courseSet||''
          kind=x.design?.sport||kind
          steps=x.design?structuredClone(x.design.steps):fromRows(x.reps)
        }
        sport(kind);name.value=title;$('#ds-desc').value=description
        m.replace(steps);touch();draw()
      }
      $('#ds-sport').onchange=e=>{
        const v=e.target.value
        if((t||m.changed())&&!confirm('切换类型会重置当前训练段，继续吗？')){e.target.value=d.sport;return refresh()}
        sport(v);m.replace(starter(v));draw()
      }
    },
    save:async(kind,name,box)=>{
      const steps=model.result(),$=q=>box.querySelector(q)
      const week=+$('#ds-week').value,planName=$('#ds-title').value.trim()
      if(!planName)throw Error('请在「更多设置」填写所属周计划')
      if(!Number.isInteger(week)||week<1||week>52)throw Error('「更多设置」里的第几周应为 1 到 52')
      const load=$('#ds-load').value
      if(load!==''&&!(+load>=0&&+load<=9999))throw Error('计划负荷应为 0 到 9999')
      const revised=model.changed(),design=draft(steps)
      Object.assign(design,{day:$('#ds-day').selectedIndex,week,plan:planName,description:$('#ds-desc').value.trim()})
      if(design.estimate==null)delete design.estimate
      const now=new Date(),{reps}=build(design)
      const next={...createTemplate(name,reps,now),design,courseSet:describe(steps)}
      let id=next.id
      if(!t||kind==='copy')await state.db.put('templates',next)
      else{
        const {stats,...original}=t
        if(revised&&(await state.db.getAll('sessions')).some(s=>s.templateId===t.id)){
          await state.db.revise('templates',original,{...original,archived:true,supersededBy:id,updatedAt:next.updatedAt},next)
        }else{
          id=t.id
          await state.db.revise('templates',original,{...original,...next,id,createdAt:t.createdAt})
        }
      }
      box.close()
      if(kind==='start'){
        const all=await state.db.getAll('templates'),student=followPlans(currentStudent(),all)
        if(!student){toast('课已保存，请先添加学生');return showView('settings')}
        return startLesson(state,student,{template:all.find(x=>x.id===id)})
      }
      toast(kind==='copy'?'已另存一份':'已保存')
      await back(design.plan,week)
    }
  })
}
