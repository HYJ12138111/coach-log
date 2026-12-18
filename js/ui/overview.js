import { bindHistory, journal, planTitle } from './history.js'
import { sessionsFor } from '../lib/model.js'
import { sessionStats } from '../lib/stats.js'
import { lineChartSVG } from '../lib/chart.js'
import { formatDuration, localDate } from '../lib/time.js'
import { esc } from './dom.js'
import { showView, currentStudent } from './app.js'
import { title,stats } from './visual.js'

function mondayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7))
  return localDate(dt)
}

export async function render(container, state, params={}) {
  const student = currentStudent()
  const all = student ? await state.db.sessionsByStudent(student.id) : []
  const done = all.filter((s) => s.status === 'done').sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
  const templates = new Map((await state.db.getAll('templates')).map((t) => [t.id, t]))

  const thisMonday = mondayOf(localDate(new Date()))
  const weeks = Array.from({ length: 4 }, (_, i) => {
    const [y, m, d] = thisMonday.split('-').map(Number)
    return localDate(new Date(y, m - 1, d - 7 * (3 - i)))
  })
  const perWeek = weeks.map((w) => done.filter((s) => mondayOf(s.date) === w).length)
  const lastRpe = [...done].reverse().find((s) => s.rpe != null)?.rpe

  const planIds = [...new Set(done.map((s) => s.templateId).filter(Boolean))]
  const plans = planIds.map((id) => {
    const hist = sessionsFor(all, student.id, id)
    const stats = hist.map((s) => ({ s, st: sessionStats(s) }))
    const withAvg = stats.filter((x) => x.st.avg != null)
    const best = withAvg.length ? withAvg.reduce((a, b) => (b.st.avg < a.st.avg ? b : a)) : null
    const last = stats[stats.length - 1]
    return { id, name: planTitle(templates.get(id)), count: hist.length, last, best }
  }).sort((a, b) => (a.last.s.startedAt < b.last.s.startedAt ? 1 : -1))

  const rpeSessions = done.filter((s) => s.rpe != null).slice(-10)
  const rpeChart = lineChartSVG([{ label: 'RPE', points: rpeSessions.map((s, i) => ({ x: i + 1, y: s.rpe })) }],
    { width: 560, height: 210, yLabel: 'RPE', xLabels: rpeSessions.map((s) => s.date.slice(5)) })

  container.innerHTML = `
    ${title(student?'OVERVIEW　 /　'+esc(student.name):'OVERVIEW','训练总览')}
    ${student?'':'<section class="banner">此浏览器还没有可用的学生档案。<a href="#settings">添加学生或恢复备份</a></section>'}
    ${stats([['本周训练',perWeek[3],'次'],['近 4 周训练',perWeek.reduce((a,b)=>a+b,0),'次'],['已练计划',plans.length,'份'],['最近一次 RPE',lastRpe??'—']])}
    ${student?journal(all,templates,params.trash):''}
    <div class="history-grid">
    <section class="card">
      <h3>近 4 周课次</h3>
      <div class="week-bars">${perWeek.map((n,i)=>`<div><span>${i===3?'本周':weeks[i].slice(5).replace('-','/')+' 起'}</span><div class="progress"><i style="width:${100*n/Math.max(1,...perWeek)}%"></i></div><b>${n} 次</b></div>`).join('')}</div>
    </section>
    <section class="card chart"><h3>最近 10 次训练强度 <small>RPE</small></h3>${rpeSessions.length?rpeChart:'<p class="empty">完成训练并填写 RPE 后，强度趋势会显示在这里。</p>'}</section></div>
    <section class="card">
      <h3>各计划进展</h3>
      ${plans.length ? `<table class="data">
        <thead><tr><th>计划</th><th>次数</th><th>最近一次</th><th>最近平均</th><th>最好平均</th><th></th></tr></thead>
        <tbody>${plans.map((p) => `<tr>
          <td>${esc(p.name)}</td><td>${p.count}</td><td>${esc(p.last.s.date)}</td>
          <td>${p.last.st.avg == null ? '—' : esc(formatDuration(p.last.st.avg))}</td>
          <td>${p.best ? `${esc(formatDuration(p.best.st.avg))}（${esc(p.best.s.date.slice(5))}）` : '—'}</td>
          <td><button class="btn small" type="button" data-overview-compare="${esc(p.id)}">对比</button></td>
        </tr>`).join('')}</tbody></table>` : '<p class="muted">还没有完成的训练课。</p>'}
    </section>`

  bindHistory(container,state,all,templates)
  if(params.history)container.querySelector('#journal')?.scrollIntoView({block:'start'})
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-overview-compare]')
    if (b) showView('compare', { templateId: b.dataset.overviewCompare })
  })
}
