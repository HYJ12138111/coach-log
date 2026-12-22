import {types,planType,preset} from './physical.js'
import {editPlan,fmtSec} from '../lib/plan-edit.js'
import {openPlanEditor,saveHint} from './plan-editor.js'
import {summarizeReps} from '../lib/quickgen.js'
import {build,clock,days,starter,describe,fromRows} from '../lib/designer.js'
import {validateBackup,mergeBackup} from '../lib/backup.js'
import {createTemplate} from '../lib/model.js'
import {readyPlans,planLessons,weeklyKm} from '../lib/plans.js'
import {parseNarrative} from '../lib/narrative.js'
import {courseChoices} from './courses.js'
import {courseDemo} from './move-preview.js'
import {plans} from '../lib/exercises.js'
import {icon} from './visual.js'
import {esc,el} from './dom.js'
import {showView,toast,currentStudent} from './app.js'

const opts=(list,value)=>list.map(x=>`<option ${x===value?'selected':''}>${esc(x)}</option>`).join('')
const metrics={load:'训练负荷',time:'运动时间',km:'运动距离'}
function display(key,n){
  if(n==null)return '—'
  return key==='time'?clock(n):key==='km'?n.toFixed(2)+' km':n+' TL'
}
function total(list,key){
  const values=list.map(t=>t.stats[key]).filter(v=>v!=null)
  return values.length?values.reduce((a,b)=>a+b,0):null
}
const bars=arr=>`<div class="ds-profile" aria-hidden="true">${arr.map(h=>`<i style="height:${h}%"></i>`).join('')}</div>`
export async function mount(root,state,params){
  const all=(await state.db.getAll('templates')).filter(t=>!t.archived)
  const items=[]
  for(const t of all.filter(t=>t.design)){
    try{items.push({...t,stats:build(t.design)})}catch{toast('有课程格式异常，请在我的计划中核对')}
  }
  const focus=items.find(t=>t.id===params.edit)
  items.sort((a,b)=>a.updatedAt.localeCompare(b.updatedAt))
  let plan=focus?.design.plan||params.plan||items.at(-1)?.design.plan||'我的训练计划'
  let week=focus?.design.week||params.week||items.find(t=>t.design.plan===plan)?.design.week||1,metric='time'
  root.classList.add('ds-page')
  const box=el('<section class="ds ds-board"></section>')
  root.append(box)
  function draw(){
    const weeks=items.filter(t=>t.design.plan===plan)
    const list=weeks.filter(t=>t.design.week===week).sort((a,b)=>a.createdAt.localeCompare(b.createdAt))
    const cols=days.map((_,i)=>list.filter(t=>t.design.day===i))
    const data=cols.map(col=>total(col,metric))
    const max=Math.max(...data,1)
    const plans=[...new Set([plan,...items.map(t=>t.design.plan)])]
    box.innerHTML=`<div class="ds-line ds-top"><a href="#library">‹ 计划库</a><h1>设计训练</h1>
      <select aria-label="切换训练计划" id="ds-plan">${opts(plans,plan)}</select>
      <button data-ready>现成计划</button><button data-import>导入课表</button><input type="file" accept=".json,application/json" id="ds-file" hidden><button data-create>新建计划</button><button class="blue" data-day="0">＋ 训练课程</button></div>
      <div class="ds-line ds-week"><button data-week="-1" ${week===1?'disabled':''}>‹</button>
      <b>第 ${week} 周</b><button data-week="1" ${week===52?'disabled':''}>›</button>
      <span>${list.length} 节课</span><span class="spacer"></span>
      <div class="ds-tabs">${Object.entries(metrics).map(([k,label])=>`<button data-metric="${k}" aria-pressed="${metric===k}">${label}</button>`).join('')}</div></div>
      <div class="ds-chart">${data.map((v,i)=>`<div><small>${display(metric,v)}</small><i style="height:${v?Math.max(3,Math.round(80*v/max)):0}px"></i><span>${days[i]}</span></div>`).join('')}</div>
      <div class="ds-grid">${cols.map((col,i)=>`<section data-col="${i}"><header>${days[i]}<button data-day="${i}" aria-label="${days[i]}添加课程">＋</button></header>
      ${col.map(t=>`<button class="ds-course" draggable="true" data-open="${esc(t.id)}">
       <span class="${t.design.sport==='跑步'?'run':'lift'}">${icon(t.design.sport==='跑步'?'track':'weight')} ${esc(t.design.sport)}</span>
       <b>${esc(t.name)}</b>${types.filter(type=>type!==t.design.sport&&t.reps.some(r=>r.exerciseType===type)).map(type=>'<small class="phys-tag">＋ '+type+'</small>').join('')}<small>${display('time',t.stats.time)}${t.stats.partial?' +':''}</small>
       <small>${t.design.sport==='跑步'?(t.stats.km?display('km',t.stats.km):'按时间'): (Number(t.design.estimate?.sets)||t.stats.reps.length)+' 组'}</small>
       ${t.stats.load!=null?'<small>'+display('load',t.stats.load)+'</small>':''}
       <p>${esc(t.design.description===t.name?describe(t.design.steps):t.design.description)}</p>${bars(t.stats.bars)}</button>${courseDemo(t.reps)}`).join('')}
       ${col.length?'':`<button class="ds-empty" data-day="${i}">＋ 添加</button>`}</section>`).join('')}
       <aside><header>周统计</header>${['time','km','load'].map(k=>`<div>${metrics[k]}<b>${display(k,total(list,k))}</b></div>`).join('')}</aside></div>
      <div class="ds-note">${list.length?'点开课程可编辑、复制或开课。＋ 表示只统计已知时长，距离和负荷仅合计已填写或已导入的数值。':'点击任一天的 ＋ 安排训练，或从「现成计划」加入一份排好的课表。也可以用「导入课表」打开本机文件。'}</div>`
  }
  draw()
  const open=(day,t=null)=>editCourse(root,state,{plan,week,day,t,all}).catch(err=>toast(err.message))
  box.onchange=async e=>{
    if(e.target.id==='ds-plan'){plan=e.target.value;week=Math.min(...items.filter(t=>t.design.plan===plan).map(t=>t.design.week));if(!Number.isFinite(week))week=1;draw();return}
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
        if(!confirm('导入 '+fresh.length+' 节课程到当前浏览器？已有课程和记录会保留。'))return
        const {merged}=mergeBackup({},{templates:fresh})
        await state.db.importAll({templates:merged.templates})
      }
      toast(fresh.length?'已导入 '+fresh.length+' 节课':'这些课已导入，不重复添加')
      await showView('library',{designer:true,plan:templates[0].design.plan,week:templates[0].design.week})
    }catch(err){toast('课表导入失败 · '+err.message)}
  }
  box.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const a=b.dataset
    if(a.ready!=null)return openReady(root,state)
    if(a.import!=null)return box.querySelector('#ds-file').click()
    if(a.open)return open(0,items.find(t=>t.id===a.open))
    if(a.day!=null)return open(+a.day)
    if(a.create!=null){
      const name=prompt('新计划名称')?.trim()
      if(!name)return
      if(name.length>40)return toast('计划名最多 40 字')
      plan=name;week=1;draw();return open(0)
    }
    if(a.week)week+=+a.week
    if(a.metric)metric=a.metric
    draw()
  }
  let drag
  box.ondragstart=e=>{
    const card=e.target.closest('[data-open]')
    drag=items.find(t=>t.id===card?.dataset.open)
    if(drag)e.dataTransfer.setData('text/plain','course')
  }
  box.ondragover=e=>{if(drag&&e.target.closest('[data-col]'))e.preventDefault()}
  box.ondragend=()=>{drag=null}
  box.ondrop=async e=>{
    e.preventDefault()
    const col=e.target.closest('[data-col]')
    if(!col||!drag)return
    const target=+col.dataset.col
    if(target===drag.design.day)return
    const {stats,...original}=drag
    const next={...original,design:{...original.design,day:target},updatedAt:new Date().toISOString()}
    drag=null
    try{
      await state.db.revise('templates',original,next)
      await showView('library',{designer:true,plan,week})
    }catch(err){toast(err.message)}
  }
  if(focus)open(0,focus)
  else if(params.ready){
    params.ready=false // do not reopen when the page redraws
    openReady(root,state)
  }
}

// Built-in plans are copied into the coach's own library, where every lesson stays editable.
function openReady(root,state){
  const dlg=el('<dialog class="ds ds-ready" aria-label="现成计划"></dialog>')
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
        <div class="ds-line">${active?`<button class="blue" data-view-plan="${p.key}">查看课表</button><button data-drop="${p.key}">从计划库移出</button>`
          :`<button class="blue" data-add-plan="${p.key}">加入计划库</button>`}</div></article>`)
    }
    dlg.innerHTML=`<header class="ds-line"><h2 class="spacer">现成计划</h2><button data-close aria-label="关闭">×</button></header>
      <div class="ds-scroll"><p>按恢复期、过渡期、基础期的顺序接着练，同一时间只练一份。加入后每节课都能改。只保存课表，不会生成训练记录。</p>${cards.join('')}
      <p>公里数是估算，实际强度看课程说明里的目标 RPE，或用<a href="#pace">配速计算</a>按近期成绩查。力量重量需要自己填。出现疼痛就停练，因伤病停训的先问过医生。</p></div>`
  }
  let busy=false
  dlg.onclick=async e=>{
    if(e.target.closest('a'))return dlg.close()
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
        if(!confirm('从计划库移出「'+p.name+'」的 '+active.length+' 节课？训练记录会保留，以后可以再加入。'))return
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

const COURSE_BACK=(plan,week)=>showView('library',{designer:true,plan,week})
export async function editCourse(root,state,{plan,week,day,t,all},back=COURSE_BACK){
  const d=structuredClone(t?.design||{plan,week,day,sport:'跑步',description:'',steps:starter('跑步')})
  const saved=all.filter(x=>x.design||x.reps.length&&x.reps.every(r=>r.distanceM>0))
  const count=t?(await state.db.getAll('sessions')).filter(s=>s.templateId===t.id).length:0
  if(!root.isConnected||root.querySelector('.pe[open]'))return
  const model=editPlan({steps:d.steps})
  // The coach's own load and estimate describe the old content. Drop them once it changes.
  let loadTouched=false
  const settings=`<label>从课程库带入内容<select id="ds-library">
      <option value="">不带入</option>
      <optgroup label="我的计划">${saved.map((x,i)=>`<option value="t${i}">${esc(x.name)}</option>`).join('')}</optgroup>
      <optgroup label="中长跑课程 · 带入要求，自定分段">${courseChoices.map((x,i)=>`<option value="r${i}">${esc(x.n)}</option>`).join('')}</optgroup>
      ${types.map(type=>`<optgroup label="${type}">${plans.map(([n],i)=>n==='全部动作'||planType(i)!==type?'':`<option value="s${i}">${esc(n)}</option>`).join('')}</optgroup>`).join('')}
    </select></label>
    <label>训练类型<select id="ds-sport">${opts(['跑步',...types],d.sport)}</select></label>
    <label>所属训练计划<input maxlength="40" id="ds-title" value="${esc(d.plan)}"></label>
    <label>第几周<input id="ds-week" type="number" inputmode="numeric" min="1" max="52" value="${esc(d.week)}"></label>
    <label>训练日<select id="ds-day">${opts(days,days[d.day])}</select></label>
    <label>计划负荷 TL（选填）<input id="ds-load" type="number" inputmode="numeric" min="0" max="9999" placeholder="未设置" value="${esc(d.load)}"></label>
    <label class="wide">描述<textarea id="ds-desc" maxlength="300" placeholder="训练目的、技术要求或教练安排">${esc(d.description)}</textarea></label>`
  const draft=steps=>({...d,steps,load:!loadTouched&&t&&model.changed()?'':dlgValue('#ds-load'),estimate:model.changed()?null:d.estimate})
  let dlg
  const dlgValue=q=>dlg?.querySelector(q).value??d.load
  openPlanEditor(root,{
    title:t?'编辑课程':'新建课程',name:t?.name||'跑步',nameMax:60,plan:model,fresh:!t,settings,running:d.sport==='跑步',
    settingsLabel:x=>'第 '+x.querySelector('#ds-week').value+' 周 '+x.querySelector('#ds-day').value+' · '+x.querySelector('#ds-title').value,
    exerciseType:()=>d.sport==='跑步'?'力量训练':d.sport,
    actions:t?[{key:'copy',label:'另存副本'},{key:'start',label:'保存并开课'}]:[],
    stats:steps=>{
      if(t&&!loadTouched&&dlg)dlg.querySelector('#ds-load').value=model.changed()?'':d.load??''
      const info=build(draft(steps))
      return [(info.partial?'已知时长 ':'约 ')+fmtSec(Math.round(info.time/60)*60||info.time),info.km?Math.round(info.km*100)/100+' 公里':'',info.load!=null?info.load+' TL':''].filter(Boolean).join(' · ')
    },
    hint:(changed,name)=>t?saveHint(count,changed,name!==t.name):'',
    getText:()=>{try{return summarizeReps(build({steps:model.result()}).reps.filter(r=>r.distanceM))}catch{return ''}},
    readText:text=>{
      const parsed=parseNarrative(text)
      if(!parsed.planOnly)throw Error('这里只设计计划，实跑成绩请在记录页填写')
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
      if(!planName)throw Error('请在「更多设置」填写所属训练计划')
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
        const student=currentStudent()
        if(!student){toast('课表已保存，请先添加学生');return showView('settings')}
        if(await state.db.activeSession(student.id)){toast('请先完成当前课程');return showView('record')}
        return showView('record',{templateId:id})
      }
      toast(kind==='copy'?'已保存副本':'已保存课程')
      await back(design.plan,week)
    }
  })
}
