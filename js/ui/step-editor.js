import {demoLink,resolveMove} from './move-preview.js'
import {bindDrag} from './drag.js'
import {movement,repeat,distance,timed} from '../lib/designer.js'
import {esc} from './dom.js'

const zones=['恢复区','有氧耐力区','有氧动力区','乳酸阈区','速度耐力区','无氧动力区']
const metrics=['不设置','配速','心率','%乳酸阈心率','%等强阈值配速']
const button=(op,label,tip=label)=>`<button type="button" data-op="${op}" aria-label="${tip}" title="${tip}">${label}</button>`
const select=(key,list,value,title)=>`<select aria-label="${title}" data-key="${key}">${list.map(x=>`<option ${value===x?'selected':''}>${x}</option>`).join('')}</select>`
const input=(key,value,label,extra='')=>`<input data-key="${key}" aria-label="${label}" value="${esc(value)}" ${extra} required>`
const num=(key,value,label,min=1,max=50)=>input(key,value,label,`type="number" min="${min}" max="${max}" inputmode="numeric"`)
const counter=(k,v,l)=>`<span class="ds-counter">${button('minus','−','减少'+l)}${num(k,v,l)}${button('plus','＋','增加'+l)}</span>`
function fields(s){
  const action=s.type==='动作',unit=s.unit,metric=s.metric||'不设置'
  const limits=action?['次数','时间']:['时间','距离','自由']
  const target=unit==='自由'?'':input('value',s.value,'目标'+unit,unit==='时间'?'placeholder="时:分:秒"':unit==='距离'?'type="number" inputmode="decimal" min="0.001" step="0.001"':'type="number" min="1" inputmode="numeric"')
  const val=`<span>${select('unit',limits,unit,'目标类型')}${target}${unit==='距离'?'km':unit==='时间'?'h:m:s':unit==='次数'?'次':''}</span>`
  if(action)return val+`<label><input type="checkbox" data-key="side" ${s.side?'checked':''}> 每侧</label><span>负重 ${input('weight',s.weight,'负重','type="number" min="0" step="0.1"')} kg</span><span>组数 ${counter('sets',s.sets,'组数')}</span><span>休息 ${num('rest',s.rest,'组间休息秒',0,86400)} 秒</span>`
  return val+`<span>${select('metric',metrics,metric,'强度类型')}
   ${metric.startsWith('%')?select('goal',zones,s.goal,'强度区间'):metric==='不设置'?'':`${input('low',s.low,'范围起点')} – ${input('high',s.high,'范围终点')} ${metric==='配速'?'min/km':'bpm'}`}</span>`
}
export function stepCards(steps,prefix=''){
  return steps.map((s,i)=>{
    const path=prefix+i
    const title=s.parts?`重复 ${counter('count',s.count,'重复次数')}`:s.type==='动作'?input('name',s.name,'动作名称','list="ds-moves" maxlength="40" placeholder="选择或填写动作"'):esc(s.type)
    const tools=button('up','↑','上移')+button('down','↓','下移')+button('copy','复制')+
      (prefix?button('out','移出'):!s.parts?button('group','编组'):'')+button('remove','×','删除训练段')
    return `<article class="ds-step ${s.parts?'ds-group':''}" data-path="${path}" data-type="${esc(s.type)}">
      <div class="ds-line ds-row"><b class="ds-grip" title="拖动排序">⠿</b>${s.exerciseType?'<small class="phys-tag">'+esc(s.exerciseType)+'</small>':''}${title}${s.type==='动作'?'<span class="move-slot">'+demoLink(s,'动作演示')+'</span>':''}<div class="ds-actions">${tools}</div></div>
      ${s.parts?`<div class="ds-inside">${stepCards(s.parts,path+'.')}</div>
        <div class="ds-line">${button('train','＋ 训练')+button('rest','＋ 恢复')}
        ${s.parts.at(-1)?.type==='恢复'?`<label><input data-key="skip" type="checkbox" ${s.skip?'checked':''}> 末趟跳过恢复</label>`:''}</div>`
      :`<div class="ds-line ds-values">${fields(s)}</div>`}
    </article>`
  }).join('')
}
export function bindSteps(dlg,d,redraw,preview){
  const panel=dlg.querySelector('#ds-steps')
  function row(el){
    const [i,j]=el.closest('[data-path]').dataset.path.split('.').map(Number)
    const list=j==null?d.steps:d.steps[i].parts,index=j??i
    return {list,index,item:list[index],i}
  }
  function update(e){
    const k=e.target.dataset.key
    if(!k)return
    const {item}=row(e.target)
    item[k]=e.target.type==='checkbox'?e.target.checked:e.target.value
    if(k==='name'){
      const move=resolveMove(item)
      if(move)item.moveId=move.id
      else delete item.moveId
      e.target.closest('[data-path]').querySelector('.move-slot').innerHTML=demoLink(item,'动作演示')
    }
    if(k==='metric'){
      if(item.metric.startsWith('%'))item.goal=zones[1]
      else if(item.metric==='配速'){item.low='4:00';item.high='4:20'}
      else if(item.metric==='心率'){item.low=130;item.high=150}
    }
    if(k==='unit')item.value=({距离:0.4,时间:'00:01:00',次数:10,自由:''})[item.unit]
    if(k==='unit'||k==='metric')redraw()
    else preview()
  }
  panel.oninput=update
  const train=()=>d.sport==='跑步'?distance(400):{...movement(),exerciseType:d.sport}
  const recovery=()=>timed('恢复',60)
  const factories={热身:()=>timed('热身',600),训练:train,恢复:recovery,放松:()=>timed('放松',600),动作:()=>({...movement(),exerciseType:d.sport==='跑步'?'力量训练':d.sport}),重复:()=>repeat(4,[train(),recovery()])}
  dlg.addEventListener('click',e=>{
    const b=e.target.closest('[data-add],[data-op]')
    if(!b)return
    const {add,op}=b.dataset
    if(add){
      d.steps.push(factories[add]())
      redraw()
      panel.lastElementChild.scrollIntoView({block:'nearest'})
      return
    }
    const {list,index,item,i}=row(b)
    const clone=()=>structuredClone(item)
    if(op==='plus'||op==='minus'){
      const k=item.parts?'count':'sets'
      item[k]=Math.min(50,Math.max(1,+item[k]+(op==='plus'?1:-1)))
    }else if(op==='copy')list.splice(index+1,0,clone())
    else if(op==='remove')list.splice(index,1)
    else if(op==='group')list.splice(index,1,repeat(2,[item]))
    else if(op==='out')d.steps.splice(i+1,0,...list.splice(index,1))
    else if(op==='train')item.parts.splice(item.parts.at(-1)?.type==='恢复'?item.parts.length-1:item.parts.length,0,train())
    else if(op==='rest')item.parts.push(recovery())
    else{
      const to=index+(op==='up'?-1:1)
      if(to<0||to>=list.length)return
      list.splice(to,0,...list.splice(index,1))
    }
    if(list!==d.steps&&!list.length)d.steps.splice(i,1)
    redraw()
  })
  bindDrag(dlg,'.ds-grip,[data-add]',{
    label:grip=>grip.dataset.add||grip.closest('[data-path]').dataset.type,
    target:(under,grip)=>{
      if(!panel.contains(under))return null
      const card=under.closest('[data-path]')
      if(!card)return panel
      const source=grip.closest('[data-path]')
      if(source?.contains(card))return null
      if(source?.classList.contains('ds-group')||grip.dataset.add==='重复')return card.closest('.ds-group')||card
      return card
    },
    drop:(grip,card)=>{
      const add=grip.dataset.add
      const source=add?null:row(grip)
      const item=source?.item||factories[add]()
      const target=card===panel?null:row(card)
      if(source)source.list.splice(source.index,1)
      if(!target)d.steps.push(item)
      else if(target.item.parts&&!item.parts)target.item.parts.push(item)
      else target.list.splice(target.index,0,item)
      if(source&&source.list!==d.steps&&!source.list.length){
        const empty=d.steps.findIndex(s=>s.parts===source.list)
        if(empty>=0)d.steps.splice(empty,1)
      }
      redraw()
    }
  })
}
