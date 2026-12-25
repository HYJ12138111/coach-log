import { bindHistory, journal, planTitle, resultsHead } from './history.js'
import { fit } from './split-chart.js'
import { sessionsFor } from '../lib/model.js'
import { mainDistance, distanceName, dayName } from '../lib/progress.js'
import { resultText, sessionStats } from '../lib/stats.js'
import { lineChartSVG } from '../lib/chart.js'
import { formatDuration, localDate } from '../lib/time.js'
import { esc } from './dom.js'
import { showView, currentStudent } from './app.js'
import { icon } from './visual.js'

function mondayOf(date) {
  const [y, m, d] = date.split('-').map(Number), day = new Date(y, m - 1, d)
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7))
  return day
}

// 训练记录: what was done, and where to correct, delete and restore it.
export async function render(container, state, params = {}) {
  const student = currentStudent(), today = { date: localDate(new Date()) }
  const all = student ? await state.db.sessionsByStudent(student.id) : []
  const done = all.filter((s) => s.status === 'done').sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
  const templates = new Map((await state.db.getAll('templates')).map((t) => [t.id, t]))
  const weeks = Array.from({ length: 4 }, (_, i) => { const day = mondayOf(today.date); day.setDate(day.getDate() - 7 * (3 - i)); return localDate(day) })
  const perWeek = weeks.map((w, i) => done.filter((s) => s.date >= w && (i === 3 || s.date < weeks[i + 1])).length)
  const most = Math.max(1, ...perWeek)

  const plans = [...new Set(done.map((s) => s.templateId).filter(Boolean))].map((id) => {
    const hist = sessionsFor(all, student.id, id), last = hist.at(-1), distance = mainDistance(last)
    const rows = hist.map((s) => ({ s, avg: sessionStats(s, distance).avg })).filter((x) => x.avg != null)
    return { id, name: planTitle(templates.get(id)), count: hist.length, last, best: rows.length > 1 ? rows.reduce((a, b) => (b.avg < a.avg ? b : a)) : null, distance }
  }).sort((a, b) => b.last.startedAt.localeCompare(a.last.startedAt))
  const rated = done.filter((s) => s.rpe != null).slice(-10)

  container.innerHTML = `${resultsHead('overview')}
    ${student ? '' : '<section class="banner">还没有学生。<a href="#settings">添加学生或恢复备份</a></section>'}
    ${done.length && !params.trash ? `<section class="rs-box rs-weeks" aria-label="近四周"><p><b class="num">${perWeek[3]}</b> 次<small>本周</small></p><p><b class="num">${perWeek.reduce((a, b) => a + b, 0)}</b> 次<small>近四周</small></p>
      <ol>${perWeek.map((n, i) => `<li><i style="height:${n ? Math.max(12, Math.round(100 * n / most)) : 0}%"></i><b>${n}</b><small>${i === 3 ? '本周' : weeks[i].slice(5).replace('-', '/') + ' 起'}</small></li>`).join('')}</ol></section>` : ''}
    ${student ? journal(all, templates, params.trash) : ''}
    ${plans.length && !params.trash ? `<details class="rs-box fold" data-part="plans"><summary>各计划进展 · ${plans.length} 份</summary><ul class="jr-list">${plans.map((p) => `<li><button type="button" class="jr-open" data-overview-compare="${esc(p.id)}">
      <time>${p.count} 次</time><span><b>${esc(p.name)}</b><span>最近 ${esc(dayName(p.last, today))}　${esc(resultText(p.last))}</span>${p.best ? `<small>最好 ${esc(distanceName(p.distance))}平均 ${esc(formatDuration(Math.round(p.best.avg * 10) / 10))}（${esc(dayName(p.best.s, today))}）</small>` : ''}</span>${icon('arrow')}</button></li>`).join('')}</ul></details>` : ''}
    ${rated.length > 1 && !params.trash ? `<details class="rs-box fold" data-part="rpe"><summary>强度变化 · 最近 ${rated.length} 次</summary><div></div></details>` : ''}`

  bindHistory(container, state, all, templates)
  const rpe = container.querySelector('[data-part=rpe]>div')
  if (rpe) fit(rpe, (width) => {
    rpe.innerHTML = lineChartSVG([{ label: '强度', role: 'now', points: rated.map((s, i) => ({ x: i + 1, y: s.rpe })) }],
      { width, height: 220, yLabel: '强度 RPE', domain: [1, 10], ends: ['吃力 ↑', '轻松 ↓'], xLabels: rated.map((s) => dayName(s, today)) })
  })
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-overview-compare]')
    if (b) showView('compare', { templateId: b.dataset.overviewCompare })
  })
}
