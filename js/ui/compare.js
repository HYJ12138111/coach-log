import { mountSplits, preview } from './splits.js'
import { fit } from './split-chart.js'
import { setHeading } from './sets.js'
import { bindHistory, editButton, planTitle, resultsHead } from './history.js'
import { progress, pairs, repChart, mainDistance, distanceName, dayName, word } from '../lib/progress.js'
import { compareData, actualTimes } from '../lib/stats.js'
import { lineChartSVG } from '../lib/chart.js'
import { latestPlan } from '../lib/follow.js'
import { summarizeReps } from '../lib/quickgen.js'
import { isRun } from '../lib/splits.js'
import { formatDuration, localDate, localTime, readable } from '../lib/time.js'
import { el, esc } from './dom.js'
import { showView, currentStudent } from './app.js'
import { icon } from './visual.js'

const CHIPS = 8, ROWS = 12
const kept = (r) => r.change !== 'removed'
const show = (v) => v == null ? '—' : esc(formatDuration(v))
const tick = (v) => formatDuration(v).replace(/\.0$/, '')
const today = { date: localDate(new Date()) }

// The plans a student has practised, latest first. Versions of one plan share a button, and are never mixed.
function practised(all, templates) {
  const done = all.filter((s) => s.status === 'done' && s.templateId).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  const byId = new Map(), plans = new Map(), list = [...templates.values()]
  for (const s of done) byId.has(s.templateId) ? byId.get(s.templateId).push(s) : byId.set(s.templateId, [s])
  for (const [id, lessons] of byId) {
    const key = templates.get(id)?.supersededBy ? latestPlan(id, list) : id
    if (!plans.has(key)) plans.set(key, [])
    plans.get(key).push({ id, lessons: lessons.reverse() })
  }
  return { done, plans }
}

// Earlier lessons this one can be held against: of the same plan, or on request of another plan with the very same runs.
function choices(current, done) {
  const rows = current.reps.filter(kept)
  return done.filter((s) => s !== current && s.startedAt <= current.startedAt && (s.templateId === current.templateId ||
    (rows.some((r) => r.distanceM > 0) && s.reps.filter(kept).length === rows.length && pairs(current, s).every((x) => x.last))))
}

// Every rep of the lesson with its twin, also the ones that were planned and not run.
function repRows(current, previous) {
  const twins = new Map(pairs(current, previous).map((x) => [x.now, x.last]))
  const same = current.templateId === previous?.templateId
  return current.reps.map((now) => ({
    now, gone: !kept(now), no: now.origin == null ? '加' : now.origin + 1,
    last: kept(now) ? twins.get(now) : same && previous.reps.find((r) => r.origin === now.origin && kept(r)) || null
  }))
}

// What the coach changed in a rep during the lesson.
function edits(r) {
  if (r.origin == null) return ['计划外加的']
  if (r.change !== 'modified' || !r.original) return []
  const o = r.original
  return [o.label !== r.label && `原计划 ${readable(o.label)}`, o.restSec !== r.restSec && `休息 ${o.restSec}→${r.restSec} 秒`,
    o.kind !== r.kind && (r.kind === 'check' ? '改为只记完成' : '改为计时')].filter(Boolean)
}

const beats = (now, last) => now === last ? '一样' : (now > last ? '高 ' : '低 ') + Math.abs(now - last)

// One rep as the coach reads it: today, last time, and how far apart.
function cells({ now, last, gone }, heart) {
  if (heart) return { now: gone ? '没跑' : now.hrEnd ?? '—', last: last?.hrEnd ?? '—', diff: !gone && now.hrEnd != null && last?.hrEnd != null ? beats(now.hrEnd, last.hrEnd) : '' }
  const check = now.kind === 'check', value = (r) => r.timeSec != null ? show(r.timeSec) : check ? (r.done ? '完成' : '没勾选') : '—'
  const run = now.distanceM > 0, both = !gone && now.timeSec != null && last?.timeSec != null
  const diff = both ? Math.round((now.timeSec - last.timeSec) * 100) / 100 : 0
  return { now: gone ? '没跑' : value(now), last: last ? value(last) : '—', diff: both ? word(diff, run) : '', tone: run && diff ? (diff < 0 ? 'faster' : 'slower') : '' }
}

function choosePlan(container, ids, name, note) {
  const d = el(`<dialog class="sheet" aria-labelledby="rs-find-title"><header><h2 id="rs-find-title">选计划</h2><button type="button" data-close aria-label="关闭">${icon('close')}</button></header>
    <div class="sheet-body"><input type="search" aria-label="搜索计划" placeholder="计划名"><ul class="lines rs-find">${ids.map((id) =>
      `<li><button type="button" data-plan="${esc(id)}"><span>${esc(name(id))}</span><small>${esc(note(id))}</small></button></li>`).join('')}</ul><p class="muted" hidden>没有这个计划。</p></div></dialog>`)
  const find = d.querySelector('input'), rows = [...d.querySelectorAll('li')]
  find.oninput = () => {
    const key = find.value.trim().toLowerCase()
    for (const li of rows) li.hidden = !li.textContent.toLowerCase().includes(key)
    d.querySelector('.sheet-body>p').hidden = rows.some((li) => !li.hidden)
  }
  d.onclick = (e) => { if (e.target === d || e.target.closest('[data-close],[data-plan]')) d.close() }
  d.onclose = () => d.remove()
  container.append(d)
  d.showModal()
}

export async function render(container, state, params = {}) {
  const student = currentStudent()
  const all = student ? await state.db.sessionsByStudent(student.id) : []
  const templates = new Map((await state.db.getAll('templates')).map((t) => [t.id, t]))
  const { done, plans } = practised(all, templates)
  const id = done.find((s) => s.id === params.sessionId)?.templateId || params.templateId || done[0]?.templateId
  const key = plans.has(id) ? id : templates.get(id)?.supersededBy ? latestPlan(id, [...templates.values()]) : id
  const versions = plans.get(key) || [], hist = versions.find((v) => v.id === id)?.lessons || []
  const ids = [...plans.keys()], times = (id) => plans.get(id)?.reduce((n, v) => n + v.lessons.length, 0) || 0
  const nameOf = (id) => templates.get(id)?.name || '未关联计划'
  const note = (id) => (templates.get(id)?.archived ? '已删除 · ' : '') + (times(id) ? times(id) + ' 次' : '还没练过')
  const chip = (id, on, text, small) => `<button type="button" class="chip" data-plan="${esc(id)}" aria-pressed="${on}"><span>${esc(text)}</span><small>${esc(small)}</small></button>`
  const row = key ? (ids.slice(0, CHIPS).includes(key) ? ids.slice(0, CHIPS) : [key, ...ids.slice(0, CHIPS)]) : []
  // A new version nobody has run yet still has its older lessons one tap away.
  const shown = versions.length && !hist.length ? [{ id, lessons: [] }, ...versions] : versions

  container.innerHTML = `${resultsHead('compare')}
    ${row.length ? `<div class="rs-bar"><div class="rs-plans" role="group" aria-label="选计划">${row.map((x) => chip(x, x === key, nameOf(x), note(x))).join('')}</div>
      ${ids.length > CHIPS ? `<button type="button" class="chip" data-find aria-label="搜索全部计划">${icon('search')}<small>全部 ${ids.length}</small></button>` : ''}</div>` : ''}
    ${shown.length > 1 ? `<div class="chips rs-versions" role="group" aria-label="选版本">${shown.map((v) => chip(v.id, v.id === id, summarizeReps(templates.get(v.id)?.reps || v.lessons.at(-1).reps),
      (v.id === key ? '现在用的' : '旧版') + (v.lessons.length ? ` · ${v.lessons.length} 次` : ' · 还没练过'))).join('')}</div>` : ''}`
  const pressed = container.querySelector('.rs-plans [aria-pressed=true]')
  if (pressed) pressed.parentElement.scrollLeft = pressed.offsetLeft - pressed.parentElement.offsetLeft - 40
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-plan],[data-find]')
    if (!b) return
    if (b.hasAttribute('data-find')) return choosePlan(container, ids, nameOf, note)
    showView('compare', { templateId: b.closest('.rs-versions') ? b.dataset.plan : plans.get(b.dataset.plan)?.[0].id || b.dataset.plan })
  })

  if (!hist.length) {
    const older = versions.reduce((n, v) => n + v.lessons.length, 0)
    container.append(el(`<section class="rs-box rs-empty"><h2>${!student ? '还没有学生' : older ? '改版后还没练过' : id ? '还没练过这个计划' : '还没有成绩'}</h2>
      <p>${!student ? '添加学生或恢复备份后，这里会显示每次训练的变化。' : older ? `改版前练过 ${older} 次，点上面的旧版可以看。` : '上完一节课，这里会告诉你比上次快了还是慢了。'}</p>
      ${student ? `<button type="button" class="btn primary">去上课 ${icon('arrow')}</button>` : '<a class="btn primary" href="#settings">去添加</a>'}</section>`))
    const go = container.querySelector('.rs-empty button')
    if (go) go.onclick = () => showView('record')
    if (!ids.length) preview(container)
    return
  }
  bindHistory(container, state, all, templates)
  mountLesson(container, state, { hist, done, templates, older: versions.filter((v) => v.id !== id).flatMap((v) => v.lessons), name: nameOf(id) })
}

function mountLesson(container, state, { hist, done, templates, older, name }) {
  const box = (cls, part) => `<section class="rs-box ${cls}" data-part="${part}"></section>`
  const fold = (part, title) => `<details class="rs-box fold" data-part="${part}"><summary>${title}</summary><div></div></details>`
  container.append(...document.createRange().createContextualFragment(`${box('rs-say', 'say')}
    <div class="rs-two">${box('rs-draw', 'chart')}${box('rs-reps', 'reps')}</div>
    ${fold('trend', '历次趋势')}${hist.some((s) => s.reps.some(isRun)) ? fold('splits', '分段对比') : ''}${fold('rest', '实际间歇和整课用时')}${fold('log', `历次明细 · ${hist.length} 次`)}`).children)
  const part = (x) => container.querySelector(`[data-part=${x}]`), body = (x) => part(x).querySelector(':scope>div')
  let current = hist.find((s) => s.id === state.params.sessionId) || hist.at(-1)
  let referenceId = state.params.referenceId, metric = 'time', pick = null, open = false, view

  function read() {
    const earlier = choices(current, done)
    const against = earlier.find((s) => s.id === referenceId)
    const other = against && against.templateId !== current.templateId
    const title = other && planTitle(templates.get(against.templateId))
    const said = progress(hist, { id: current.id, against, name: other ? `「${title.length > 14 ? title.slice(0, 13) + '…' : title}」` : '',
      old: older.filter((s) => s.startedAt < current.startedAt).length })
    const charts = { time: repChart(hist, current, said.previous, 'time'), heart: repChart(hist, current, said.previous, 'heart') }
    if (!charts[metric].lines.length) metric = charts.time.lines.length ? 'time' : charts.heart.lines.length ? 'heart' : 'time'
    view = { said, earlier, charts, rows: repRows(current, said.previous) }
  }

  function sayPart() {
    const { said, earlier } = view, { previous } = said
    const own = earlier.filter((s) => s.templateId === current.templateId), others = earlier.filter((s) => s.templateId !== current.templateId)
    const label = (s, list) => dayName(s, today) + (list.some((x) => x !== s && x.date === s.date) ? ' ' + localTime(new Date(s.startedAt)) : '')
    const option = (s, on, text) => `<option value="${esc(s.id)}"${on ? ' selected' : ''}>${esc(text)}</option>`
    const nth = (s) => `第 ${hist.indexOf(s) + 1} 次 · ${label(s, hist)}`
    const facts = [...said.facts, !previous && others.length && `别的计划里有 ${others.length} 次跑段一样的课，可以选来比`].filter(Boolean)
    const all = actualTimes(current)
    const meta = [all.elapsed != null && `整课 ${show(all.elapsed)}`, current.rpe && `RPE ${esc(current.rpe)}`, current.stars && `状态 ${'★'.repeat(current.stars)}`, current.note && esc(current.note)].filter(Boolean)
    part('say').innerHTML = `<h2>${esc(name)}</h2>
      <p class="rs-line ${said.tone}">${esc(said.headline)}</p>
      ${facts.length ? `<ul class="rs-facts">${facts.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${meta.length ? `<p class="rs-meta">${meta.map((x) => `<span>${x}</span>`).join('')}</p>` : ''}
      <div class="rs-pick"><label>看<select id="match-current">${[...hist].reverse().map((s) => option(s, s === current, nth(s))).join('')}</select></label>
        ${earlier.length ? `<label>和<select id="match-prior">${previous ? '' : '<option value="">不比较</option>'}${own.map((s) => option(s, s === previous, nth(s))).join('')}
          ${others.length ? `<optgroup label="别的计划或旧版（跑段一样）">${others.map((s) => option(s, s === previous, `${label(s, others)} · ${planTitle(templates.get(s.templateId))}`)).join('')}</optgroup>` : ''}</select>比</label>` : ''}
        ${editButton(current, '修改')}</div>`
    part('say').querySelector('#match-current').onchange = (e) => { current = hist.find((s) => s.id === e.target.value); referenceId = null; pick = null; draw() }
    const prior = part('say').querySelector('#match-prior')
    if (prior) prior.onchange = () => { referenceId = prior.value; pick = null; draw() }
  }

  const titles = { time: '每组用时', pace: '每组配速（每公里）', heart: '每组即刻心率' }
  function chartPart() {
    const { charts, said } = view, chart = charts[metric], single = chart.axis === 'day', count = (role) => chart.lines.filter((l) => l.role === role).length
    // One lesson of a single run is one dot: the sentence above already says it.
    part('chart').hidden = !chart.lines.length || (single && hist.length < 2)
    container.querySelector('.rs-two').classList.toggle('rs-one', part('chart').hidden)
    if (part('chart').hidden) return
    const heart = metric === 'heart', unit = heart ? '次/分' : '分:秒，越高越快'
    const title = single ? { time: '历次用时', pace: '历次配速（每公里）', heart: '历次即刻心率' }[chart.measure] : titles[chart.measure]
    part('chart').innerHTML = `<div class="rs-top"><h2>${title}</h2>${charts.time.lines.length && charts.heart.lines.length ? `<div class="tabs" role="group" aria-label="图上看什么">
        ${[['time', '用时'], ['heart', '心率']].map(([k, t]) => `<button type="button" data-metric="${k}" aria-pressed="${k === metric}">${t}</button>`).join('')}</div>` : ''}</div>
      <p class="rs-key">${single ? '' : [['now', `本次 ${dayName(current, today)}`], ['last', said.previous && `${said.previous === hist[said.number - 2] ? '上次' : '对比'} ${dayName(said.previous, today)}`], ['past', `以往 ${count('past')} 次`]]
        .filter(([role, text]) => text && count(role)).map(([role, text]) => `<span><i class="${role}"></i>${esc(text)}</span>`).join('')}<small>${unit}</small></p>
      <div class="rs-plot" tabindex="0" role="slider" aria-label="${title}" aria-orientation="horizontal" aria-valuemin="1" aria-valuemax="${chart.places.length}"></div>
      <p class="rs-read" aria-live="polite"></p>`
    const plot = part('chart').querySelector('.rs-plot')
    const paint = (width) => {
      plot.innerHTML = lineChartSVG(chart.lines.map((l) => ({ label: l.date || '', role: single ? 'day' : l.role, points: l.points.map((p, i) => ({ ...p, x: i + 1, role: single ? placeRole(chart.places[i]) : null })) })), {
        width, height: width < 520 ? 236 : 320, format: heart ? String : tick, time: !heart, ends: heart ? ['高 ↑', '低 ↓'] : ['快 ↑', '慢 ↓'],
        xLabels: chart.places.map((p) => single ? dayName({ date: p.date }, today) : String(p.no)), xLabel: single ? '' : '组', bands: chart.bands.length > 1 ? chart.bands : [], pick: pick == null ? undefined : pick + 1
      })
    }
    const choose = (i) => {
      if (i === pick) return
      pick = i
      if (plot.clientWidth) paint(plot.clientWidth)
      readout()
    }
    fit(plot, paint)
    plot.onpointerdown = plot.onpointermove = (e) => {
      const svg = plot.querySelector('svg'), at = svg.getBoundingClientRect(), scale = svg.viewBox.baseVal.width / at.width
      choose(Math.max(0, Math.min(chart.places.length - 1, Math.round(((e.clientX - at.left) * scale - svg.dataset.x0) / (+svg.dataset.dx || 1)))))
    }
    plot.onkeydown = (e) => {
      const to = { ArrowLeft: (pick ?? 1) - 1, ArrowDown: (pick ?? 1) - 1, ArrowRight: (pick ?? -1) + 1, ArrowUp: (pick ?? -1) + 1, Home: 0, End: chart.places.length - 1 }[e.key]
      if (to == null) return
      e.preventDefault()
      choose(Math.max(0, Math.min(chart.places.length - 1, to)))
    }
    readout()
  }
  const placeRole = (p) => p.id === current.id ? 'now' : p.id === view.said.previous?.id ? 'last' : null

  // The numbers behind the marks: a point is never the only way to a value.
  function readout() {
    const chart = view.charts[metric], heart = metric === 'heart', plot = part('chart').querySelector('.rs-plot'), out = part('chart').querySelector('.rs-read')
    for (const tr of part('reps').querySelectorAll('[data-origin]')) tr.classList.toggle('rs-on', chart.axis === 'rep' && pick != null && tr.dataset.origin === String(chart.places[pick].origin))
    if (pick == null) { out.textContent = '点图或左右滑动，看每一次的数字'; plot.setAttribute('aria-valuetext', '还没有选'); return }
    const place = chart.places[pick]
    if (chart.axis === 'day') {
      const { y } = chart.lines.at(-1).points[pick], role = placeRole(place)
      out.innerHTML = `<b>${esc(dayName({ date: place.date }, today))} · 第 ${place.no} 次${role ? role === 'now' ? '（本次）' : '（对比）' : ''}</b><span>${y == null ? '没有记录' : heart ? y + ' 次/分' : show(y)}</span>`
    } else {
      const rep = view.rows.find((x) => x.now.origin === place.origin), c = rep && cells(rep, heart)
      out.innerHTML = `<b>第 ${place.no} 组 · ${esc(readable(rep ? rep.now.label : place.label))}</b>${c ? `<span>本次 ${c.now}</span>${view.said.previous ? `<span>对比 ${c.last}</span>` : ''}${c.diff ? `<span class="${c.tone || ''}">${c.diff}</span>` : ''}` : ''}`
    }
    plot.setAttribute('aria-valuenow', pick + 1)
    plot.setAttribute('aria-valuetext', out.textContent)
  }

  function repsPart() {
    const { rows, said } = view, heart = metric === 'heart', previous = said.previous, span = previous ? 4 : 2
    const reps = rows.map((x) => x.now), mixed = new Set(reps.map((r) => r.label)).size > 1
    const some = rows.length > ROWS && !open ? 10 : rows.length
    const line = (x, i) => {
      const c = cells(x, heart), r = x.now, marks = edits(r)
      const under = [heart && r.hrRecover != null && `休息末 ${r.hrRecover}`, ...marks, r.note].filter(Boolean)
      return `${setHeading(reps, i, true) ? `<tr class="rs-set"><td colspan="${span}">${setHeading(reps, i, true)}</td></tr>` : ''}
        <tr${r.origin == null ? '' : ` data-origin="${r.origin}"`}><th scope="row"><b>${x.no}</b>${mixed || marks.length ? ` ${esc(readable(r.label))}` : ''}${marks.length ? '<mark>改动</mark>' : ''}${under.length ? `<small>${esc(under.join(' · '))}</small>` : ''}</th>
          <td>${c.now}</td>${previous ? `<td>${c.last}</td><td class="${c.tone || ''}">${c.diff}</td>` : ''}</tr>`
    }
    const sums = heart ? [] : said.sums.filter((x) => x.count > 1)
    part('reps').innerHTML = `<h2>${heart ? '每组即刻心率' : '逐组对比'}${mixed ? '' : ` <small>${esc(readable(reps[0]?.label))} × ${reps.length}</small>`}</h2>
      <table class="rs-table"><thead><tr><th scope="col">组</th><th scope="col">本次</th>${previous ? `<th scope="col">${esc(dayName(previous, today))}</th><th scope="col">相差</th>` : ''}</tr></thead>
        <tbody>${rows.slice(0, some).map(line).join('')}</tbody>
        ${sums.length ? `<tfoot>${sums.map((x) => { const d = x.diff
          return `<tr><th scope="row">${x.total ? '合计' : (said.sums.length > 1 ? esc(x.name) : '') + '平均'}${x.count < reps.length ? `<small>${x.count} 组</small>` : ''}</th><td>${show(x.now)}</td>${previous ? `<td>${show(x.last)}</td><td class="${x.far && d ? d < 0 ? 'faster' : 'slower' : ''}">${x.last == null ? '' : word(d, x.far)}</td>` : ''}</tr>` }).join('')}</tfoot>` : ''}</table>
      ${some < rows.length ? `<button type="button" class="btn small" data-more>显示全部 ${rows.length} 组</button>` : ''}`
  }

  function restPart() {
    const { rows, said } = view, { previous } = said, list = rows.filter((x) => !x.gone), others = previous?.reps.filter(kept) || []
    const totals = actualTimes(current), before = previous && actualTimes(previous)
    const same = previous && list.length === others.length && list.every((x) => x.last)
    const cell = (now, last, longer = true) => {
      const d = now != null && last != null ? Math.round((now - last) * 100) / 100 : null
      return `<td>${show(now)}</td>${previous ? `<td>${show(last)}</td><td>${d == null ? '' : d ? `${longer ? d > 0 ? '长' : '短' : d > 0 ? '多' : '少'} ${formatDuration(Math.abs(d))} 秒` : '一样'}</td>` : ''}`
    }
    const gaps = list.slice(0, -1).map((x, i) => {
      const next = list[i + 1], follows = x.last && next.last && others.indexOf(next.last) === others.indexOf(x.last) + 1
      return `<tr><th scope="row"><b>${x.no}</b> 之后<small>计划 ${esc(x.now.restSec)} 秒</small></th>${cell(x.now.actualRestSec, follows ? x.last.actualRestSec : null)}</tr>`
    })
    const full = totals.gapCount && totals.restCount === totals.gapCount && before?.restCount === before?.gapCount
    // A sheet full of dashes says less than one sentence.
    if (totals.elapsed == null && !totals.restCount && before?.elapsed == null && !before?.restCount) {
      body('rest').innerHTML = '<p class="muted">没有记间歇和整课用时。上课时用「出发 / 到线」计时会自动记下间歇，也可以点「修改」补填。</p>'
      return
    }
    body('rest').innerHTML = `<table class="rs-table"><thead><tr><th scope="col">间歇</th><th scope="col">本次</th>${previous ? `<th scope="col">${esc(dayName(previous, today))}</th><th scope="col">相差</th>` : ''}</tr></thead>
      <tbody>${gaps.join('')}</tbody><tfoot>${gaps.length ? `<tr><th scope="row">平均间歇<small>已填 ${totals.restCount} / ${totals.gapCount} 段</small></th>${cell(totals.restAvg, same && full ? before.restAvg : null)}</tr>` : ''}
        <tr><th scope="row">整课用时<small>${totals.elapsed == null ? '没有记录' : totals.manual ? '手填' : '各组和间歇合计'}</small></th>${cell(totals.elapsed, same ? before.elapsed : null, false)}</tr></tfoot></table>
      <p class="muted">间歇从本组结束算到下一组开始，没填的显示 —。整课用时包含间歇，优先用手填的数，留空时只有各组用时和间歇都齐了才合计。</p>`
  }

  function logPart() {
    const every = !!state.params.all, distance = mainDistance(hist.at(-1))
    const { rows } = compareData(hist, { limit: every ? Infinity : 6, distance })
    const range = hist.length > 6 ? `<div class="tabs" role="group" aria-label="看多少次"><button type="button" data-range="recent" aria-pressed="${!every}">最近 6 次</button><button type="button" data-range="all" aria-pressed="${every}">全部 ${hist.length} 次</button></div>` : ''
    const what = distance ? distanceName(distance) : ''
    const trends = [['avg', `${what}平均用时`, true], ['avgHrEnd', '平均即刻心率', false]].filter(([k]) => rows.filter((r) => r.stats[k] != null).length > 1)
    part('trend').hidden = !trends.length
    body('trend').innerHTML = `${range}<div class="rs-trends">${trends.map(([k, title, time]) => `<figure><figcaption>${title}<small>${time ? '分:秒，越高越快' : '次/分'}</small></figcaption><div data-trend="${k}"></div></figure>`).join('')}</div>`
    for (const [k, title, time] of trends) fit(body('trend').querySelector(`[data-trend=${k}]`), (width, box) => {
      box.innerHTML = lineChartSVG([{ label: title, role: 'now', points: rows.map((r, i) => ({ x: i + 1, y: r.stats[k] })) }],
        { width, height: 220, yLabel: title, time, format: time ? tick : String, ends: time ? ['快 ↑', '慢 ↓'] : ['高 ↑', '低 ↓'], xLabels: rows.map((r) => dayName(r, today)) })
    })
    const timed = hist.some((s) => s.reps.some((r) => kept(r) && r.kind === 'timed')), dash = (v, f = String) => v == null ? '—' : esc(f(v))
    const heads = ['修改', '日期', '整课用时', '平均间歇', ...(timed ? ['平均', '最快', '最慢', '掉速', '平均心率', '平均恢复'] : []), 'RPE', '状态', '改动']
    body('log').innerHTML = `${range}<table class="data rs-log"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${[...rows].reverse().map((r) => `<tr>
        <td>${editButton({ id: r.sessionId }, `第${r.number}次`)}</td><td>${dayName(r, today)}</td><td>${show(r.stats.actual.elapsed)}</td><td>${show(r.stats.actual.restAvg)}</td>
        ${timed ? `<td>${show(r.stats.avg)}</td><td>${show(r.stats.best)}</td><td>${show(r.stats.worst)}</td><td>${dash(r.stats.fade, (v) => (v > 0 ? '+' : '') + v.toFixed(1))}</td><td>${dash(r.stats.avgHrEnd)}</td><td>${dash(r.stats.avgRecovery)}</td>` : ''}
        <td>${dash(r.rpe)}</td><td>${r.stars ? '★'.repeat(r.stars) : '—'}</td><td>${r.changes.length ? `<span class="chg">${esc(r.changes.join('；'))}</span>` : '—'}</td></tr>`).join('')}</tbody></table>
      <p class="muted">${timed ? `${what ? `平均、最快、最慢和掉速只看 ${what} 的组，` : ''}随堂改过、加跑和没跑的组不算在内。掉速是后半程平均减前半程平均，单位秒，正数表示后面慢了，组数是奇数时略过中间一组。恢复是即刻心率减休息末心率。` : '完成情况按勾选的组数算。没记录的显示 —。'}</p>`
    for (const cellRow of body('log').querySelectorAll('tbody tr')) [...cellRow.cells].forEach((c, i) => { c.dataset.label = heads[i] })
  }

  function draw() {
    Object.assign(state.params, { templateId: current.templateId, sessionId: current.id, referenceId })
    read()
    sayPart()
    repsPart()
    chartPart()
    restPart()
  }
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-metric],[data-more],[data-range]')
    if (!b || !container.contains(b) || b.closest('.splits')) return
    if (b.dataset.metric) { metric = b.dataset.metric; repsPart(); chartPart(); part('chart').querySelector(`[data-metric=${metric}]`)?.focus() }
    else if (b.dataset.range) { const from = b.closest('[data-part]').dataset.part; state.params.all = b.dataset.range === 'all'; logPart(); body(from).querySelector(`[data-range=${b.dataset.range}]`)?.focus() }
    else { open = true; repsPart(); readout() }
  })
  const splits = part('splits')
  if (splits) splits.ontoggle = () => {
    // Reading every lesson for matching runs takes a moment, so it waits until someone looks.
    if (!splits.open) return
    splits.ontoggle = null
    const root = el('<section class="splits"></section>')
    body('splits').append(root)
    mountSplits(root, hist, done, templates, current.id)
  }
  draw()
  logPart()
}
