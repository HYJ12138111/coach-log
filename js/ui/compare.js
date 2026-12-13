import { sessionsFor } from '../lib/model.js'
import { compareData } from '../lib/stats.js'
import { lineChartSVG } from '../lib/chart.js'
import { formatDuration } from '../lib/time.js'
import { esc } from './dom.js'
import { showView, currentStudent } from './app.js'
import { title,stats,icon } from './visual.js'

const dash = (v, f = (x) => x) => (v == null ? '—' : esc(f(v)))
const signed = (v) => (v > 0 ? '+' : '') + v.toFixed(2) + ' 秒'

export async function render(container, state, params = {}) {
  const student = currentStudent()
  const all = student ? await state.db.sessionsByStudent(student.id) : []
  const done = all.filter((s) => s.status === 'done' && s.templateId)
  const templates = new Map((await state.db.getAll('templates')).map((t) => [t.id, t]))
  const usedIds = [...new Set(done.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)).map((s) => s.templateId))]
  const templateId = params.templateId || usedIds[0]
  if (templateId && !usedIds.includes(templateId)) usedIds.unshift(templateId)

  const picker = `<select id="compare-plan" aria-label="选择计划">${usedIds.map((id) =>
    `<option value="${esc(id)}"${id === templateId ? ' selected' : ''}>${esc(templates.get(id)?.name || '（已删除的计划）')}</option>`).join('')}</select>`

  const hist = templateId && student ? sessionsFor(all, student.id, templateId) : []
  if (!hist.length) {
    container.innerHTML = title(student?'COMPARE　 /　'+esc(student.name):'COMPARE','训练对比',usedIds.length?picker:'')+`<section class="card empty">
      ${icon('compare')}<h2>${templateId?'还没练过这个计划':'还没有完成的训练课'}</h2>
      <p>完成跑课后，可以在这里对比每组用时、后程掉速和心率变化。</p><button class="btn primary">去记录 ${icon('arrow')}</button></section>`
    container.querySelector('.empty button').onclick=()=>showView('record')
    container.querySelector('#compare-plan')?.addEventListener('change', (e) => showView('compare', { templateId: e.target.value }))
    return
  }

  const showAll = !!params.all
  const data = compareData(hist, { limit: showAll ? Infinity : 6 })
  const xLabels = data.rows.map((r) => `第${r.number}次`)
  const trend = (label, pick) => [{ label, points: data.rows.map((r, i) => ({ x: i + 1, y: pick(r) })) }]

  const recent=data.rows[data.rows.length-1].stats
  container.innerHTML = `
    ${title('COMPARE　 /　'+esc(student.name),'训练对比',picker)}
    ${stats([['最近均时',dash(recent.avg,formatDuration)],['最近最快组',dash(recent.best,formatDuration)],['后程掉速',dash(recent.fade,signed)],['平均即刻心率',dash(recent.avgHrEnd),recent.avgHrEnd==null?'':'bpm']])}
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
        <thead><tr><th>次数</th><th>日期</th><th>平均</th><th>最快</th><th>最慢</th><th>掉速</th><th>平均心率</th><th>平均恢复</th><th>RPE</th><th>状态</th><th>改动</th></tr></thead>
        <tbody>${data.rows.map((r) => `<tr>
          <td>第${r.number}次</td><td>${esc(r.date)}</td>
          <td>${dash(r.stats.avg, formatDuration)}</td><td>${dash(r.stats.best, formatDuration)}</td><td>${dash(r.stats.worst, formatDuration)}</td>
          <td>${dash(r.stats.fade, signed)}</td><td>${dash(r.stats.avgHrEnd)}</td><td>${dash(r.stats.avgRecovery)}</td>
          <td>${dash(r.rpe)}</td><td>${r.stars ? '★'.repeat(r.stars) : '—'}</td>
          <td style="text-align:left">${r.changes.length ? `<span class="chg">${esc(r.changes.join('；'))}</span>` : ''}</td>
        </tr>`).join('')}</tbody>
      </table>
      <p class="muted small">统计仅含符合计划的计时组。相同距离至少两组才显示掉速，后半组均时减前半组均时，奇数组略过中间一组。正数表示后程变慢。恢复为即刻心率减休息末心率。</p>
    </section>`

  container.querySelector('#compare-plan').addEventListener('change', (e) => showView('compare', { templateId: e.target.value }))
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-range]')
    if (b) showView('compare', { templateId, all: b.dataset.range === 'all' })
  })
}
