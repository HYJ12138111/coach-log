import { build, clock } from '../lib/designer.js'
import { parseDuration, readable } from '../lib/time.js'
import { segments, changesFor, reviseSession } from '../lib/adjust.js'
import { cleanRep } from '../lib/model.js'
import { editPlan, fmtDist, fmtSec, parseSec } from '../lib/plan-edit.js'
import { parseDistance, restText } from '../lib/sets.js'
import { parseQuickPlan, summarizeReps } from '../lib/quickgen.js'
import { el, esc } from './dom.js'
import { icon } from './visual.js'
import { openPhysical, types } from './physical.js'
import { nudge, openPlanEditor, rowTotals } from './plan-editor.js'
import { moves } from '../lib/exercises.js'

// ---------- a plain sheet ----------
export function sheet(host, title, body, footer = '') {
  const d = el(`<dialog class="sheet lv-sheet" aria-label="${esc(title)}"><form novalidate>
    <header><h2>${esc(title)}</h2><button type="button" data-close aria-label="关闭">${icon('close')}</button></header>
    <div class="sheet-body">${body}</div>${footer ? `<footer>${footer}</footer>` : ''}</form></dialog>`)
  // Closing by hand asks the same question as the Escape key. A palm beside the sheet must not lose typed text.
  d.addEventListener('click', (e) => {
    if (!e.target.closest('[data-close]') && !(e.target === d && !d.querySelector('input,textarea'))) return
    if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close()
  })
  d.addEventListener('close', () => d.remove())
  host.append(d)
  d.showModal()
  return d
}

const step = (name, label, value, hint = '') => `<div class="lv-field"><span>${label}</span><div class="lv-step">
  <button type="button" data-nudge="-1" aria-label="减少${label}">−</button><input name="${name}" aria-label="${label}" value="${esc(value)}" placeholder="${hint}" maxlength="12" autocomplete="off">
  <button type="button" data-nudge="1" aria-label="增加${label}">＋</button></div></div>`
const WHERE = /\d+(?:\.\d+)?\s*(?:km|m|公里|千米|米)/i
// A track rep of 1200m stays in metres, a run of 5km in kilometres.
const far = (label, m) => /\d\s*(?:km|公里|千米)/i.test(label) ? fmtDist(m) : m + 'm'

// ---------- one rep of the lesson ----------
/* The callbacks store the change and may throw: the message is shown and everything typed stays.
   save(patch) note(text) restore() clear() move(±1) remove() → false when the coach thinks again */
export function openRep(host, { rep, name, free, first, last, save, note, restore, clear, move, remove }) {
  const gone = rep.change === 'removed', was = rep.change === 'modified' && rep.original
  const said = (r) => readable(r.label) + (r.restSec ? ' 休' + restText(r.restSec) : '')
  const d = sheet(host, name, gone ? `<p>${esc(said(rep))}　本课不跑。</p>` : `
    ${was ? `<div class="lv-was"><span>计划是 ${esc(said(was))}</span><button type="button" class="btn small" data-act="plan">改回计划</button></div>` : ''}
    <label class="lv-field"><span>内容</span><input name="label" value="${esc(rep.label)}" maxlength="60" autocomplete="off"></label>
    <div class="lv-pair">${step('distanceM', '距离', rep.distanceM ? far(rep.label, rep.distanceM) : '', '不填')}${step('restSec', '组后间歇', fmtSec(rep.restSec || 0))}</div>
    <div class="lv-field"><span>怎么记</span><div class="chips"><button type="button" class="chip" data-kind="timed">记用时</button><button type="button" class="chip" data-kind="check">只记完成</button></div></div>
    <label class="lv-field"><span>备注（离开就保存）</span><input name="note" value="${esc(rep.note)}" maxlength="60" placeholder="如 右腿有点紧" autocomplete="off"></label>
    <div class="lv-acts">${free ? `<button type="button" class="btn" data-act="up"${first ? ' disabled' : ''}>上移</button><button type="button" class="btn" data-act="down"${last ? ' disabled' : ''}>下移</button>` : ''}
      ${rep.done || rep.timeSec != null ? '<button type="button" class="btn" data-act="clear">清除成绩</button>' : ''}<button type="button" class="btn danger" data-act="remove">${free ? '去掉这一组' : '本课不跑这一组'}</button></div>`,
  `<div role="alert" class="grow"></div><button type="button" class="btn" data-close>取消</button><button type="submit" class="btn primary">${gone ? '恢复这一组' : '保存'}</button>`)
  const $ = (q) => d.querySelector(q), field = (n) => $(`[name=${n}]`)
  const value = { label: rep.label, distanceM: rep.distanceM, restSec: rep.restSec || 0, kind: rep.kind }, start = JSON.stringify(value)
  let busy = false
  const say = (text) => { $('[role=alert]').textContent = text }
  const kind = (k) => {
    value.kind = k
    for (const b of d.querySelectorAll('[data-kind]')) b.setAttribute('aria-pressed', b.dataset.kind === k)
    field('distanceM').closest('.lv-field').hidden = k === 'check' && value.distanceM == null
  }
  async function run(work) {
    if (busy) return
    busy = true
    say('')
    try { if (await work() !== false) return d.close() } catch (err) { say(err.message) }
    busy = false
  }
  function read(name, text) {
    text = text.trim()
    if (name === 'label') {
      value.label = text
      const found = parseDistance(text)
      if (found) { value.distanceM = found.distanceM; field('distanceM').value = found.label }
    } else if (name === 'restSec') value.restSec = text ? parseSec(text) : 0
    else {
      value.distanceM = text ? (/^\d+$/.test(text) ? Number(text) : parseDistance(text)?.distanceM) || NaN : null
      // 热身 2km has to say what is run now.
      if (value.distanceM && WHERE.test(value.label)) field('label').value = value.label = value.label.replace(WHERE, far(value.label, value.distanceM))
    }
    if (field(name)) field(name).classList.toggle('invalid', Number.isNaN(value[name]) || value[name] === null && name === 'restSec')
    say('')
  }
  if (!gone) kind(rep.kind)
  d.addEventListener('input', (e) => { if (e.target.name !== 'note') read(e.target.name, e.target.value) })
  d.addEventListener('change', (e) => { if (e.target.name === 'note') note(e.target.value.trim()) })
  d.addEventListener('click', (e) => {
    const b = e.target.closest('button'), { nudge: by, act } = b?.dataset || {}
    if (!b || busy) return
    if (b.dataset.kind) return kind(b.dataset.kind)
    if (by) {
      const input = b.parentElement.querySelector('input'), key = input.name
      const next = nudge(key === 'distanceM' ? 'meters' : 'rest', value[key] || 0, Number(by))
      input.value = key === 'distanceM' ? far(value.label, next) : fmtSec(next)
      return read(key, key === 'distanceM' ? String(next) : input.value)
    }
    if (act === 'plan') return run(() => save(cleanRep(was)))
    if (act) run({ up: () => move(-1), down: () => move(1), clear, remove }[act])
  })
  $('form').onsubmit = (e) => {
    e.preventDefault()
    if (gone) return run(restore)
    if (!value.label) return say('内容不能为空')
    if (Number.isNaN(value.distanceM)) return say('距离填米数，如 400，或 1.5km')
    if (value.restSec === null) return say('间歇填秒数，如 90，或 1:30')
    run(() => JSON.stringify(value) === start || save(value))
  }
  d.addEventListener('cancel', (e) => { if (busy || (!gone && JSON.stringify(value) !== start && !confirm('放弃没保存的修改？'))) e.preventDefault() })
  return d
}

// ---------- more work for this lesson ----------
// v32 kept steps that were not added yet. They can still join the lesson after the update.
const draftKey = (id) => 'coach-log:blank-draft:' + id
function leftover(id) {
  try { return build({ steps: JSON.parse(sessionStorage.getItem(draftKey(id))) }).reps } catch { return [] }
}

// session: the lesson; add(rows, note, title) stores them and may throw; host: where the editor opens
export function addForm({ session }) {
  const last = session.reps.findLast((r) => r.change !== 'removed'), old = leftover(session.id)
  return `<form class="lv-adding" novalidate>
    <label class="lv-field"><span>写一句话</span><input name="line" placeholder="如 200m×4 休60秒" autocomplete="off" enterkeyhint="done"></label>
    <button type="submit" class="btn primary" disabled>加到这节课</button><div role="alert"></div>
    <div class="lv-kinds">${old.length ? `<button type="button" class="btn" data-add="old">加入没编完的 ${old.length} 组</button>` : ''}
      <button type="button" class="btn" data-add="same">${icon('plus')} ${last ? '再加一组 ' + esc(readable(last.label)) : '加一组 400m'}</button>
      ${types.map((t, i) => `<button type="button" class="btn" data-add="${i}">${icon(i ? 'weight' : 'person')} ${t}</button>`).join('')}
      <button type="button" class="btn" data-add="plan">${icon('library')} 用编辑页编排</button></div></form>`
}

export function bindAdd(root, { session, host, add }, done = () => {}) {
  const form = root.querySelector('.lv-adding'), line = form.elements.line, go = form.querySelector('[type=submit]'), out = form.querySelector('[role=alert]')
  let busy = false
  async function run(rows, ...more) {
    if (busy) return
    busy = true
    out.textContent = ''
    try { await add(rows(), ...more); done() } catch (err) { out.textContent = err.message }
    busy = false
  }
  line.oninput = () => { go.disabled = !line.value.trim(); out.textContent = '' }
  form.onsubmit = (e) => { e.preventDefault(); if (line.value.trim()) run(() => parseQuickPlan(line.value.trim())) }
  form.onclick = (e) => {
    const kind = e.target.closest('[data-add]')?.dataset.add
    if (kind === 'same') run(() => [cleanRep(session.reps.findLast((r) => r.change !== 'removed') || { label: '400m', distanceM: 400, restSec: 90 })])
    else if (kind === 'old') run(() => { const rows = leftover(session.id); sessionStorage.removeItem(draftKey(session.id)); return rows })
    else if (kind === 'plan') arrange({ session, host, add }, done)
    else if (kind) openPhysical(kind, '加到这节课', async (course) => { await add(course.reps, course.description, course.title); done() })
  }
}

export function openAdd(host, options) {
  const d = sheet(host, '加内容', '')
  // The browser drops a form inside a form, so the sheet gives up its own.
  const outer = d.querySelector('form')
  outer.replaceWith(...outer.childNodes)
  d.querySelector('.sheet-body').innerHTML = addForm(options)
  bindAdd(d, options, () => d.close())
}

// The same editor as for a plan, but the result joins this lesson only.
function arrange({ session, host, add }, done) {
  const plan = editPlan({ reps: [] }), free = !session.templateId
  const d = openPlanEditor(host, {
    title: '加内容', name: session.blankTitle || '加的内容', nameMax: 80, plan, fresh: true,
    stats: (rows) => rowTotals(rows), getText: (p) => summarizeReps(p.result()), readText: (text) => parseQuickPlan(text.trim()).map(cleanRep),
    save: async (kind, name, dlg) => {
      const rows = plan.result()
      await add(rows, summarizeReps(rows), name === '加的内容' ? '' : name)
      dlg.close()
      done()
    }
  })
  d.querySelector('[type=submit]').textContent = '加到这节课'
  // Only a lesson without a plan still needs a name.
  d.querySelector('#pe-name').hidden = !free
}

// ---------- the rest of the lesson at once ----------
function segmentCard(part,i){
  const r=part.base
  const title=r.setNo?'第 '+r.setNo+' 大组':r.exerciseType||'训练段 '+(i+1)
  const run=!!parseDistance(r.label)
  const dose=r.exerciseType&&r.label.match(/^(.+?)( 每侧)? (\d+次|\d+:\d\d:\d\d)(?: · ([\d.]+)kg)?$/)
  const hold=dose&&!dose[3].endsWith('次')
  const field=(label,name,value,more='')=>`<label class="lv-field"><span>${label}</span><input name="${name}" type="number" inputmode="numeric" value="${esc(value)}"${more}></label>`
  return `<article class="adj-part" data-part="${i}">
    <header><b>${esc(title)}</b><button type="button" class="btn small" data-omit>跳过这段</button></header>
    <div class="adj-fields">
      <label class="lv-field adj-name"><span>${run?'每趟距离（m 或 km）':r.exerciseType?'动作名称':'训练内容'}</span>
        <input name="label" value="${esc(dose?dose[1]:r.label)}" maxlength="120" ${r.exerciseType?'list="adjust-moves"':''}></label>
      ${dose?field((dose[2]?'每侧':'')+(hold?'时长（秒）':'次数'),'dose',hold?parseDuration(dose[3]):parseInt(dose[3]),` data-hold="${!!hold}" data-side="${!!dose[2]}"`)+
        field('负重（kg）','weight',dose[4]||0,' step="0.1"').replace('"numeric"','"decimal"'):''}
      ${r.distanceM&&!run?field('距离（米）','distanceM',r.distanceM):''}
      <div class="lv-field"><span>${run?'趟数':'组数'}</span><div class="lv-step">
        <button type="button" data-delta="-1" aria-label="减一组">−</button>
        <input type="number" inputmode="numeric" min="0" max="240" aria-label="组数或趟数" name="count" value="${part.count}">
        <button type="button" data-delta="1" aria-label="加一组">＋</button></div></div>
      <div class="adj-rest">${field('间歇（秒）','rest',part.rest)}</div>
      ${part.separate?field((part.boundary?'大组间歇':'段后间歇')+'（秒）','gap',part.gap):''}
    </div>
    <small class="adj-was">原来 ${part.count} × ${esc(readable(r.label))}${part.target?' · '+esc(part.target):''}</small>
  </article>`
}

export function openAdjust({session,rows,running=-1,before=false,accept}){
  if(document.querySelector('.adjust-sheet[open]'))return
  const groups=segments(rows,running)
  const locked=groups.filter(p=>p.locked).reduce((n,p)=>n+p.count,0)
  const editable=groups.filter(p=>!p.locked)
  const name=before?'调整这次安排':'调整本课'
  const d=el(`<dialog class="sheet lv-sheet adjust-sheet" aria-label="${name}"><form novalidate>
    <header><h2>${name}</h2><button type="button" data-close aria-label="取消调整">${icon('close')}</button></header>
    <div class="sheet-body">
      <p class="muted">${before?'只改这一天的安排，计划不变。':locked?'前面 '+locked+' 组已经有记录或正在计时，保持不动。下面只改剩下的。':'只改这节课，计划不变。'}</p>
      ${editable.map(segmentCard).join('')}
      <section class="adj-part">
        <label class="lv-field"><span>再加内容（可不填）</span><input name="extra" placeholder="如 200m×4 休60秒" autocomplete="off"></label>
        <div class="adj-extra"></div>
        <div class="lv-kinds"><button type="button" class="btn" data-extra="0">${icon('person')} 身体练习</button><button type="button" class="btn" data-extra="1">${icon('weight')} 力量训练</button></div>
      </section>
      ${before?'':`<label class="lv-field"><span>本次要求</span><textarea name="cue" maxlength="500" placeholder="今天的节奏或动作要求">${esc(session.cue)}</textarea></label>`}
      <datalist id="adjust-moves"></datalist>
    </div>
    <footer><div class="adj-total grow" aria-live="polite"></div><button type="button" class="btn" data-reset>重置</button>
      <button type="submit" class="btn primary">${before?'用这个安排':'保存调整'}</button></footer>
  </form></dialog>`)
  const $=q=>d.querySelector(q)
  const cards=[...d.querySelectorAll('[data-part]')]
  const extra=[]
  if(editable.some(p=>p.base.exerciseType)){
    $('#adjust-moves').innerHTML=Object.values(moves).map(m=>`<option value="${esc(m.name)}">${esc(m.gear)}</option>`).join('')
  }
  let busy=false,dirty=false
  function read(){
    const edits=cards.map((card,i)=>{
      const values=Object.fromEntries([...card.querySelectorAll('input')].map(x=>[x.name,x.value]))
      if(card.dataset.omitted==='true')values.count=0
      if(card.querySelector('.adj-rest').hidden)values.rest=editable[i].rest
      if(values.dose!=null&&+values.count>0){
        const {hold,side}=card.querySelector('[name=dose]').dataset
        if(!values.label.trim())throw Error('请填写动作名称')
        if(!Number.isInteger(+values.dose)||+values.dose<1||+values.dose>86400)throw Error('次数或时长应为正整数')
        if(!Number.isFinite(+values.weight)||+values.weight<0||+values.weight>2000)throw Error('请检查负重')
        values.label=values.label.trim()+(side==='true'?' 每侧 ':' ')+(hold==='true'?clock(+values.dose):+values.dose+'次')+
          (+values.weight?' · '+Number(values.weight)+'kg':'')
      }
      return {indices:editable[i].indices,rows:changesFor(editable[i],values)}
    })
    const text=$('[name=extra]').value.trim()
    const added=text?parseQuickPlan(text):[]
    const result=reviseSession(session,edits,[...added,...extra.flatMap(x=>x.reps)],new Date())
    if(!before)result.next={...result.next,cue:$('[name=cue]').value.trim(),updatedAt:new Date().toISOString()}
    return result
  }
  function message(text,error=false){
    $('.adj-total').textContent=text
    $('.adj-total').classList.toggle('danger',error)
    $('[type=submit]').disabled=busy||error
  }
  function preview(){
    for(const card of cards){
      const part=editable[Number(card.dataset.part)]
      card.querySelector('.adj-rest').hidden=+card.querySelector('[name=count]').value<2&&(part.separate||part.last)
    }
    try{
      const kept=read().next.reps.filter(r=>r.change!=='removed')
      const meters=kept.reduce((sum,r)=>sum+(r.distanceM||0),0)
      const count=kept.length-locked
      const unit=kept.every(r=>r.kind==='timed')?' 趟':' 组'
      message((locked?'剩余 '+count+unit+' · ':'')+'全课 '+kept.length+unit+(meters?' · '+meters+' 米':''))
    }catch(e){message(e.message,true)}
  }
  function redraw(){
    $('.adj-extra').innerHTML=extra.map((x,i)=>`<div class="row">
      <span class="grow">${esc(readable(summarizeReps(x.reps)))}</span><button type="button" class="btn small" data-drop="${i}">移除</button></div>`).join('')
    preview()
  }
  function omit(card,skipped){
    card.dataset.omitted=String(skipped)
    card.querySelector('.adj-fields').hidden=skipped
    card.querySelector('[data-omit]').textContent=skipped?'恢复这段':'跳过这段'
  }
  function close(){
    if(!busy&&(!dirty||confirm('放弃未保存的训练调整？')))d.close()
  }
  d.oncancel=e=>{e.preventDefault();close()}
  d.onclose=()=>d.remove()
  d.oninput=()=>{dirty=true;preview()}
  d.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||busy||b.type==='submit')return
    if(b.hasAttribute('data-close'))return close()
    if(b.hasAttribute('data-reset')){
      $('form').reset()
      cards.forEach(card=>omit(card,false))
      extra.length=0
      dirty=false
      redraw()
      return
    }
    if(b.dataset.extra!=null)return openPhysical(b.dataset.extra,'加入调整',course=>{
      extra.push(course);dirty=true;redraw()
    })
    const card=b.closest('[data-part]')
    if(b.dataset.delta){
      const n=card.querySelector('[name=count]')
      n.value=Math.min(240,Math.max(0,Number(n.value)+Number(b.dataset.delta)))
    }else if(b.hasAttribute('data-omit'))omit(card,card.dataset.omitted!=='true')
    else if(b.dataset.drop!=null)extra.splice(Number(b.dataset.drop),1)
    dirty=true
    redraw()
  }
  $('form').onsubmit=async e=>{
    e.preventDefault()
    if(busy)return
    try{
      const result=read()
      busy=true
      $('[type=submit]').disabled=true
      await accept(result)
      d.close()
    }catch(err){busy=false;message(err.message,true)}
  }
  preview()
  document.body.append(d)
  d.showModal()
}
