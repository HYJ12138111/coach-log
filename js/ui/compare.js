import { mountSplits, preview } from './splits.js'
import { restLabel, setHeading } from './sets.js'
import { bindHistory, editButton, planTitle } from './history.js'
import { sessionsFor } from '../lib/model.js'
import { compareData, actualTimes } from '../lib/stats.js'
import { lineChartSVG } from '../lib/chart.js'
import { formatDuration, localTime, readable } from '../lib/time.js'
import { esc } from './dom.js'
import { showView, currentStudent } from './app.js'
import { title,stats,icon } from './visual.js'

const dash = (v, f = (x) => x) => (v == null ? '—' : esc(f(v)))
const signed = (v) => (v > 0 ? '+' : '') + v.toFixed(2) + ' 秒'

const showTime = v => v==null?'—':formatDuration(v)
function groupMatch(a,b){
  if(!a||!b||a.kind!==b.kind||a.setNo!==b.setNo)return false
  return a.distanceM!=null?a.distanceM===b.distanceM:b.distanceM==null&&a.label===b.label
}
const active=s=>s.reps.filter(r=>r.change!=='removed')
function timedRows(s){
  const list=active(s)
  return list.map((r,i)=>({...r,gap:i===list.length-1?null:r.actualRestSec}))
}

function delta(a,b,rest) {
  if(a==null||b==null)return ''
  const diff=Math.round((a-b)*100)/100
  if(!diff)return '持平'
  return (rest?(diff>0?'长 ':'短 '):(diff>0?'慢 ':'快 '))+Math.abs(diff).toFixed(2)+' 秒'
}

function renderMatch(section,hist,done,templates,sessionId,referenceId){
  const current=hist.find(s=>s.id===sessionId)||hist.at(-1)
  const rows=timedRows(current)
  // Records from older quick starts may have different template IDs.
  const choices=done.filter(s=>{
    if(s.id===current.id||s.startedAt>current.startedAt)return false
    if(s.templateId===current.templateId)return true
    const other=active(s)
    return rows.some(r=>r.distanceM>0)&&other.length===rows.length&&other.every((r,i)=>groupMatch(r,rows[i]))
  })
  const previous=choices.find(s=>s.id===referenceId)||choices.find(s=>s.templateId===current.templateId)||choices[0]
  const old=previous?timedRows(previous):[]
  const samePlan=current.templateId===previous?.templateId
  const options=(list,selected)=>list.map(s=>{
    const number=hist.findIndex(x=>x.id===s.id)
    const label=number<0?templates.get(s.templateId)?.name||'其他计划':'第 '+(number+1)+' 次'
    return `<option value="${esc(s.id)}" ${s.id===selected?'selected':''}>${esc(label)} · ${esc(s.date)} ${localTime(new Date(s.startedAt))}</option>`
  }).join('')
  const cell=(v,prior,rest)=>`<div class="match-value"><b>${showTime(v)}</b>
    ${previous?`<small>前次 ${showTime(prior)}</small><span>${delta(v,prior,rest)}</span>`:''}</div>`
  const totals=actualTimes(current),prior=previous?actualTimes(previous):{}
  const sameWork=previous&&rows.length===old.length&&rows.every((r,i)=>groupMatch(r,old[i]))
  const checks=rows.filter(r=>r.exerciseType&&r.kind==='check')
  const resultCell=(r,other)=>{
    if(r.kind!=='check')return cell(r.timeSec,other?.timeSec,false)
    const status=x=>x.done?'已完成':'未勾选'
    return `<div class="match-value"><b>${status(r)}</b>${r.timeSec!=null?'<small>'+showTime(r.timeSec)+'</small>':''}${other?'<small>前次 '+status(other)+'</small>':''}</div>`
  }
  const avgLabel=t=>t.gapCount?'已填 '+t.restCount+'/'+t.gapCount+' 段':'无组间间歇'
  section.innerHTML=`<div class="row wrap"><h3 class="grow">逐组对比</h3>${editButton(current,'补填或修改')}</div>
    <div class="match-select"><label>查看这次<select id="match-current">${options([...hist].reverse(),current.id)}</select></label>
      ${previous?`<label>与哪次对比<select id="match-prior">${options(choices,previous.id)}</select></label>`:''}</div>
    <p class="small muted">${previous?(samePlan?'按原计划组次和距离匹配，新增或不匹配的组只列本次。':'跨计划对比，按相同的分组顺序和距离匹配。'):'暂无更早的同计划或同分组记录，先展示本次实测。'}</p>
    ${checks.length?`<p class="set-heading">身体与力量练习 · 已完成 ${checks.filter(r=>r.done).length} / ${checks.length} 组</p>`:''}
    <div class="match-line match-head"><span>组次</span><span>${checks.length?'完成情况':'完成用时'}</span><span>组后实际间歇</span></div>
    ${rows.map((r,i)=>{
      const j=samePlan?old.findIndex(x=>r.origin!=null&&x.origin===r.origin):i
      const other=groupMatch(r,old[j])?old[j]:null
      const next=rows[i+1],then=old[j+1]
      const sameGap=other&&groupMatch(next,then)&&(!samePlan||(next.origin!=null&&next.origin===then.origin))
      return `${setHeading(rows,i,true)}<div class="match-line"><div>${i+1} · ${esc(readable(r.label))}<small>${r.setNo?esc(restLabel(rows,i)):i===rows.length-1?'末组':'计划休 '+esc(r.restSec)+' 秒'}</small></div>
        ${resultCell(r,other)}${cell(r.gap,sameGap?other.gap:null,true)}</div>`
    }).join('')}
    <div class="match-line match-total"><span>整课<small>${totals.manual?'手填':'分组合计'}</small></span>
      ${cell(totals.elapsed,sameWork?prior.elapsed:null,false)}<div class="match-value"><small>平均间歇</small><b>${showTime(totals.restAvg)}</b><small>${avgLabel(totals)}</small>
        ${sameWork&&totals.gapCount&&totals.restCount===totals.gapCount&&prior.restCount===prior.gapCount?`<small>前次 ${showTime(prior.restAvg)}</small><span>${delta(totals.restAvg,prior.restAvg,true)}</span>`:''}</div></div>
    <p class="small muted">间歇为本组结束到下一组开始。未填显示 —。平均间歇只计已填段。整课含间歇，优先使用手填值，留空时仅在各组用时和间歇齐全后合计。</p>`
  section.querySelector('#match-current').onchange=e=>renderMatch(section,hist,done,templates,e.target.value)
  const priorPicker=section.querySelector('#match-prior')
  if(priorPicker)priorPicker.onchange=e=>renderMatch(section,hist,done,templates,current.id,e.target.value)
}

export async function render(container, state, params = {}) {
  const student = currentStudent()
  const all = student ? await state.db.sessionsByStudent(student.id) : []
  const done = all.filter((s) => s.status === 'done' && s.templateId)
  const templates = new Map((await state.db.getAll('templates')).map((t) => [t.id, t]))
  const usedIds = [...new Set(done.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)).map((s) => s.templateId))]
  const templateId = params.templateId || usedIds[0]
  if (templateId && !usedIds.includes(templateId)) usedIds.unshift(templateId)

  const picker = `<select id="compare-plan" aria-label="选择计划">${usedIds.map((id) =>
    `<option value="${esc(id)}"${id === templateId ? ' selected' : ''}>${esc(planTitle(templates.get(id)))}</option>`).join('')}</select>`

  const hist = templateId && student ? sessionsFor(all, student.id, templateId) : []
  if (!hist.length) {
    container.innerHTML = title(student?'COMPARE　 /　'+esc(student.name):'COMPARE','训练对比',usedIds.length?picker:'')+`<section class="card empty">
      ${icon('compare')}<h2>${templateId?'还没练过这个计划':'还没有完成的训练课'}</h2>
      <p>完成跑课后，可以在这里对比每组用时、后程掉速和心率变化。</p><button class="btn primary">去记录 ${icon('arrow')}</button></section>`
    container.querySelector('.empty button').onclick=()=>showView('record')
    preview(container)
    container.querySelector('#compare-plan')?.addEventListener('change', (e) => showView('compare', { templateId: e.target.value }))
    return
  }

  bindHistory(container,state,all,templates)
  const showAll = !!params.all
  const data = compareData(hist, { limit: showAll ? Infinity : 6 })
  const xLabels = data.rows.map((r) => `第${r.number}次`)
  const trend = (label, pick) => [{ label, points: data.rows.map((r, i) => ({ x: i + 1, y: pick(r) })) }]

  const recent=data.rows[data.rows.length-1].stats
  const latest=active(hist.at(-1))
  const exerciseOnly=latest.some(r=>r.exerciseType)&&latest.every(r=>r.kind==='check')
  const sets=latest.filter(r=>r.exerciseType)
  const complete=sets.filter(r=>r.done).length
  container.innerHTML = `
    ${title('COMPARE　 /　'+esc(student.name),'训练对比',picker)}
    <section class="card splits"></section>
    <div class="row wrap recent-action"><p class="grow">最近一次　${esc(hist.at(-1).date)}</p>${editButton(hist.at(-1),'编辑本课')}</div>
    ${exerciseOnly?stats([['最近完成',complete+' / '+sets.length,'组'],['完成率',Math.round(complete/sets.length*100),'%'],['整课用时',showTime(recent.actual.elapsed)],['平均间歇',showTime(recent.actual.restAvg)]]):stats([['最近均时',dash(recent.avg,formatDuration)],['最近最快组',dash(recent.best,formatDuration)],['后程掉速',dash(recent.fade,signed)],['平均即刻心率',dash(recent.avgHrEnd),recent.avgHrEnd==null?'':'bpm']])}
    <section class="card match-panel"></section>
    <section class="card chart">
      <div class="row wrap">
        <h3 class="grow">各组用时</h3>
        <span class="muted">共 ${hist.length} 次</span>
        <button class="btn small${showAll ? '' : ' primary'}" type="button" data-range="recent">最近6次</button>
        <button class="btn small${showAll ? ' primary' : ''}" type="button" data-range="all">全部</button>
      </div>
      <p class="muted small">每条线代表一次训练，空心点表示该组有改动。</p>
      ${lineChartSVG(data.series, { width: 1080, height: 340, yLabel: '用时', format: formatDuration })}
    </section>
    <div class="chart-grid">
      <section class="card chart"><h3>平均用时趋势</h3>${lineChartSVG(trend('平均用时', (r) => r.stats.avg), { width: 520, height: 240, yLabel: '用时', xLabels, format: formatDuration })}</section>
      <section class="card chart"><h3>平均即刻心率趋势</h3>${lineChartSVG(trend('平均即刻心率', (r) => r.stats.avgHrEnd), { width: 520, height: 240, yLabel: '心率', xLabels })}</section>
    </div>
    <section class="card">
      <h3>历次明细</h3>
      <table class="data">
        <thead><tr><th>编辑记录</th><th>日期</th><th>整课用时</th><th>平均间歇</th><th>平均</th><th>最快</th><th>最慢</th><th>掉速</th><th>平均心率</th><th>平均恢复</th><th>RPE</th><th>状态</th><th>改动</th></tr></thead>
        <tbody>${data.rows.map((r) => `<tr>
          <td>${editButton({id:r.sessionId},'第'+r.number+'次')}</td><td>${esc(r.date)}</td>
          <td>${showTime(r.stats.actual.elapsed)}</td><td>${showTime(r.stats.actual.restAvg)}</td>
          <td>${dash(r.stats.avg, formatDuration)}</td><td>${dash(r.stats.best, formatDuration)}</td><td>${dash(r.stats.worst, formatDuration)}</td>
          <td>${dash(r.stats.fade, signed)}</td><td>${dash(r.stats.avgHrEnd)}</td><td>${dash(r.stats.avgRecovery)}</td>
          <td>${dash(r.rpe)}</td><td>${r.stars ? '★'.repeat(r.stars) : '—'}</td>
          <td style="text-align:left">${r.changes.length ? `<span class="chg">${esc(r.changes.join('；'))}</span>` : ''}</td>
        </tr>`).join('')}</tbody>
      </table>
      <p class="muted small">统计仅含符合计划的计时组。相同距离至少两组才显示掉速，后半组均时减前半组均时，奇数组略过中间一组。正数表示后程变慢。恢复为即刻心率减休息末心率。</p>
    </section>`

  if(exerciseOnly&&!hist.some(s=>active(s).some(r=>r.kind==='timed'))){
    container.querySelectorAll('.chart,.chart-grid').forEach(node=>node.remove())
    const table=container.querySelector('table.data')
    for(const row of table.rows)for(let i=0;i<6;i++)row.deleteCell(4)
    table.nextElementSibling.textContent='完成率按已勾选的动作组数计算。未记录的用时和间歇显示为 —。'
  }
  mountSplits(container.querySelector('.splits'),hist,done,templates,params.sessionId)
  renderMatch(container.querySelector('.match-panel'),hist,done,templates,params.sessionId,params.referenceId)
  container.querySelector('#compare-plan').addEventListener('change', (e) => showView('compare', { templateId: e.target.value }))
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-range]')
    if (b) showView('compare', { templateId, all: b.dataset.range === 'all' })
  })
}
