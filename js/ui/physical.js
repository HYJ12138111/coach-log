import {demoLink} from './move-preview.js'
import {moves,plans} from '../lib/exercises.js'
import {build,clock,describe} from '../lib/designer.js'
import {el,esc} from './dom.js'
import {icon} from './visual.js'

export const types=['身体练习','力量训练']
const body=new Set(['后程支撑','单腿控制','骨盆稳定','核心与上肢','无器械','落地与弹性','提膝与支撑','髋部控制','单腿平衡与伸髋','摆腿与躯干控制','侧向制动','单脚踝弹性','向前连续低栏跳','抬膝与骨盆控制','低栏协调与弹跳'])
export const planType=i=>body.has(plans[i][0])?types[0]:types[1]
const library=Object.values(moves)
const options=types.map((type,k)=>plans.map(([name],i)=>({name,i})).filter(p=>p.name!=='全部动作'&&planType(p.i)===type)
  .sort((a,b)=>Number(b.name===(k?'哑铃基础力量':'后程支撑'))-Number(a.name===(k?'哑铃基础力量':'后程支撑'))))
function action(m,type,sets=m.sets,value=m.reps){
  return {type:'动作',name:m.name,unit:m.hold?'时间':'次数',value:m.hold?clock(+value):+value,
    ...(m.hold?{seconds:+value}:{}),side:m.side,sets:+sets,weight:0,rest:m.rest,exerciseType:type,moveId:m.id}
}
export function preset(i){
  return plans[i][3].split(' ').map(spec=>{
    const [id,sets,reps]=spec.split(':')
    return action(moves[id],planType(i),sets,reps)
  })
}
export function physicalButtons(prefix='＋ '){
  return `<div class="phys-buttons">${types.map((t,i)=>`<button type="button" data-physical="${i}">${icon(i?'weight':'person')}${prefix}${t}</button>`).join('')}</div>`
}

// Pick a complete course or a selection of individual movements without changing the host draft.
export function openPhysical(index,submit,accept){
  if(document.querySelector('.phys-picker'))return
  let tab=+index,custom=false,busy=false
  const choices=options.map(o=>o[0].i)
  const lists=new Map()
  const dlg=el(`<dialog class="phys-picker" aria-label="选择身体练习或力量训练"><form>
    <header><div class="row"><h2 class="grow">选择训练内容</h2><button type="button" data-close aria-label="关闭">×</button></div>
    <div class="phys-tabs">${types.map((t,i)=>`<button type="button" data-tab="${i}">${icon(i?'weight':'person')} ${t}</button>`).join('')}</div></header>
    <div class="phys-body">
      <div class="phys-source"><label class="grow">训练组合<select aria-label="训练组合"></select></label><button type="button" data-custom>自选动作</button></div>
      <div class="phys-pick" hidden><input type="search" aria-label="搜索动作" placeholder="搜动作、肌群、器材"><div class="phys-found"></div></div>
      <p class="phys-intro"></p>
      <div class="phys-list"></div>
    </div>
    <footer><div role="alert"></div><div class="row"><div class="grow"><b></b><small>每项末组后，按该项间歇换动作</small></div><button type="submit" class="btn primary">${submit}</button></div></footer>
    </form></dialog>`)
  const $=q=>dlg.querySelector(q)
  const rows=()=>{
    const key=custom?'free'+tab:choices[tab]
    if(!lists.has(key))lists.set(key,custom?[]:preset(key))
    return lists.get(key)
  }
  function count(){
    const picked=rows().filter(r=>!r.omit)
    $('footer b').textContent=picked.length+' 个动作 · '+picked.reduce((n,s)=>n+Number(s.sets),0)+' 组'
    $('footer small').hidden=picked.length<2
    $('[type=submit]').disabled=!picked.length||busy
    $('[role=alert]').textContent=''
  }
  function search(){
    const q=$('[type=search]').value.trim().toLowerCase()
    const found=library.filter(m=>[m.name,m.group,m.gear,m.target,...m.tools].join(' ').toLowerCase().includes(q))
    $('.phys-found').innerHTML=found.map(m=>`<button type="button" data-move-id="${esc(m.id)}" aria-pressed="${rows().some(s=>s.moveId===m.id)}"><span>${esc(m.name)}<small>${esc(m.gear)}</small></span>${rows().some(s=>s.moveId===m.id)?'✓':'＋'}</button>`).join('')||'<p>没有匹配的动作</p>'
  }
  function render(){
    dlg.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.tab===tab))
    $('select').innerHTML=options[tab].map(p=>`<option value="${p.i}">${esc(p.name)} · ${esc(plans[p.i][1])}</option>`).join('')
    $('select').value=choices[tab]
    $('select').disabled=custom
    $('[data-custom]').textContent=custom?'整套选择':'自选动作'
    $('.phys-pick').hidden=!custom
    if(custom)search()
    $('.phys-intro').textContent=custom?'按选择顺序添加，再点一次可取消。':plans[choices[tab]][2]
    $('.phys-list').innerHTML=rows().map((s,i)=>{
      const m=moves[s.moveId]
      const field=(k,label,value,min,max,step=1)=>`<label>${label}<input type="number" inputmode="${step===1?'numeric':'decimal'}" data-prop="${k}" min="${min}" max="${max}" step="${step}" required value="${esc(value)}"></label>`
      return `<article data-ex="${i}"><label class="phys-name"><input type="checkbox" ${s.omit?'':'checked'}><b>${esc(s.name)}</b><small>${esc(m.gear)}</small></label>
        <div class="row wrap"><small class="grow">${esc(m.target)}</small>${demoLink(s)}</div>
        <fieldset ${s.omit?'disabled':''}>${field('sets','组数',s.sets,1,50)}
        ${field('value',(s.side?'每侧':'')+(m.hold?'秒数':'次数'),m.hold?s.seconds??m.reps:s.value,1,m.hold?3600:999)}
        ${field('weight','负重 kg',s.weight,0,2000,0.1)}
        ${field('rest','间歇 秒',s.rest,0,3600)}</fieldset></article>`
    }).join('')
    count()
  }
  $('select').onchange=e=>{choices[tab]=+e.target.value;render()}
  $('[type=search]').oninput=search
  $('.phys-list').oninput=e=>{
    const s=rows()[+e.target.closest('[data-ex]').dataset.ex]
    const k=e.target.dataset.prop
    if(k==='value'&&s.unit==='时间'){s.seconds=+e.target.value;s.value=clock(s.seconds)}
    else if(k)s[k]=+e.target.value
    else{s.omit=!e.target.checked;e.target.closest('article').querySelector('fieldset').disabled=s.omit}
    count()
  }
  dlg.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||busy)return
    if(b.hasAttribute('data-close'))return dlg.close()
    if(b.hasAttribute('data-tab')){tab=+b.dataset.tab;custom=false;$('.phys-body').scrollTop=0}
    else if(b.hasAttribute('data-custom'))custom=!custom
    else if(b.dataset.moveId){
      const list=rows(),i=list.findIndex(s=>s.moveId===b.dataset.moveId)
      if(i<0)list.push(action(moves[b.dataset.moveId],types[tab]))
      else list.splice(i,1)
    }else return
    render()
  }
  $('form').onsubmit=async e=>{
    e.preventDefault()
    if(busy)return
    busy=true;count()
    try{
      const steps=rows().filter(r=>!r.omit).map(({omit,seconds,...s})=>s)
      const title=custom?(steps.length===1?steps[0].name:'自选'+types[tab]):plans[choices[tab]][0]
      const {reps}=build({steps})
      await accept({steps,title,sport:types[tab],reps,description:title+' · '+describe(steps)})
      dlg.close()
    }catch(err){busy=false;count();$('[role=alert]').textContent=err.message}
  }
  dlg.onclose=()=>dlg.remove()
  document.body.append(dlg)
  render();dlg.showModal()
}
