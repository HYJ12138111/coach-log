import { editPlan, fmtSec, fmtDist, lineTitle, lineText, unitOf, target, isEasy } from '../lib/plan-edit.js'
import { moves } from '../lib/exercises.js'
import { openPhysical, physicalButtons } from './physical.js'
import { demoLink } from './move-preview.js'
import { bindDrag } from './drag.js'
import { el, esc } from './dom.js'
import { icon } from './visual.js'

const ZONES = ['恢复区', '有氧耐力区', '有氧动力区', '乳酸阈区', '速度耐力区', '无氧动力区']
const METRICS = ['不设置', '配速', '心率', '%乳酸阈心率', '%等强阈值配速']
const PIPS = 24

// ---------- the same picture of a plan everywhere: library card and live preview ----------
function pips(n, was) {
  const total = Math.max(n.count, was?.count || 0)
  if (total < 2 || total > PIPS) return ''
  return `<span class="pe-pips" aria-hidden="true">${Array.from({ length: total }, (_, i) =>
    `<i${i >= n.count ? ' class="gone"' : was && i >= was.count ? ' class="plus"' : ''}></i>`).join('')}</span>`
}
function lineHtml(n, was, demo) {
  if (n.parts) return `<div class="pe-line"><b>${n.count} 大组</b>${n.count > 1 && n.gap ? `<span>大组间歇 ${fmtSec(n.gap)}</span>` : ''}
    <div class="pe-inner">${n.parts.map((p) => lineHtml(p, was?.parts?.find((o) => o.id === p.id), demo)).join('')}</div></div>`
  return `<div class="pe-line"><b>${esc(lineTitle(n))}${n.count > 1 ? ' × ' + n.count : ''}</b>${n.count > 1 && n.rest ? `<span>间歇 ${fmtSec(n.rest)}</span>` : ''}${
    target(n) ? `<span>${esc(target(n))}</span>` : ''}${demo && n.kind === 'move' ? demoLink({ name: n.name, kind: 'check' }) : ''}${pips(n, was)}</div>`
}
const pauseHtml = (n, next) => next && n.after && (n.parts || n.count === 1 || n.after !== n.rest) ? `<div class="pe-pause">休 ${fmtSec(n.after)}</div>` : ''

export function planOutline(reps, limit = 6) {
  const tree = editPlan({ reps }).tree.filter((n) => n.name !== '恢复结束')
  const row = (n, i) => lineHtml(n, null, true) + pauseHtml(n, tree[i + 1])
  const rest = tree.slice(limit)
  return `<div class="pe-outline">${tree.slice(0, limit).map(row).join('')}${rest.length ?
    `<details><summary>还有 ${rest.length} 项</summary>${rest.map((n, i) => row(n, i + limit)).join('')}</details>` : ''}</div>`
}

// The same lines without links, for use inside a button.
export function planBrief(reps, limit = 3) {
  const tree = editPlan({ reps }).tree.filter((n) => n.name !== '恢复结束')
  return `<span class="pe-outline pe-brief">${(tree.length === limit + 1 ? tree : tree.slice(0, limit)).map((n) => lineHtml(n, null, false)).join('')}${tree.length > limit + 1 ? `<small>还有 ${tree.length - limit} 项</small>` : ''}</span>`
}

// ---------- buttons change by the amounts a coach would use ----------
const stepSec = (v) => v < 60 ? 5 : v < 180 ? 15 : v < 300 ? 30 : 60
const stepDist = (v) => v < 200 ? 50 : v < 1000 ? 100 : v < 3000 ? 200 : v < 10000 ? 500 : 1000
export function nudge(key, value, dir) {
  if (key === 'meters') return Math.max(50, value + dir * stepDist(dir > 0 ? value : value - 1))
  if (['rest', 'after', 'gap', 'sec'].includes(key)) return Math.max(key === 'sec' ? 5 : 0, value + dir * stepSec(dir > 0 ? value : value - 1))
  if (key === 'weight') return Math.max(0, Math.round((value + dir) * 10) / 10)
  return Math.max(1, value + dir)
}
const shown = (key, v) => key === 'meters' ? fmtDist(v) : ['rest', 'after', 'gap', 'sec'].includes(key) ? fmtSec(v) : String(v ?? '')

const km = (m) => (Math.round(m / 10) / 100) + ' 公里'
export function rowTotals(rows, before) {
  const real = rows.filter((r) => r.label !== '恢复结束')
  const sum = (list, k) => list.reduce((n, r) => n + (r[k] || 0), 0)
  const meters = sum(real, 'distanceM'), rest = sum(real.slice(0, -1), 'restSec')
  const diff = before ? meters - sum(before, 'distanceM') : 0
  return ['共 ' + real.length + ' 组', meters ? km(meters) + (diff ? '（' + (diff > 0 ? '+' : '−') + km(Math.abs(diff)) + '）' : '') : '', rest ? '间歇共 ' + fmtSec(rest) : ''].filter(Boolean).join(' · ')
}
// Say on the button row what saving will do to earlier records.
export function saveHint(count, changed, renamed) {
  if (!changed) return renamed ? count ? '只改名称，以前 ' + count + ' 次训练的计划名会一起更新' : '只改名称' : count ? '已练过 ' + count + ' 次' : ''
  return count ? '会存成新版。以前 ' + count + ' 次训练留在旧版，仍按原计划对比' : '还没练过，直接更新这份计划'
}

/* Shared editor. The caller owns saving; this owns what the lesson looks like.
   save(kind, name) may throw: the message is shown and the editor stays open. */
export function openPlanEditor(host, { title, name, nameMax = 30, plan, fresh = false, settings = '', settingsTitle = '更多设置', settingsLabel = () => '', actions = [], running = true,
  exerciseType, stats, hint, getText, readText, addSteps, bind, save }) {
  const dlg = el(`<dialog class="pe" aria-label="${esc(title)}"><form novalidate>
    <header><h2>${esc(title)}</h2><input id="pe-name" aria-label="计划名称" maxlength="${nameMax}" value="${esc(name)}" autocomplete="off">
      <button type="button" data-close aria-label="关闭">${icon('close')}</button></header>
    <div class="pe-body" tabindex="-1" autofocus>
      ${settings ? `<details class="pe-settings"${fresh ? ' open' : ''}><summary>${settingsTitle}<small></small></summary><div>${settings}</div></details>` : ''}
      <section class="pe-edit" aria-label="训练内容">
        <div class="pe-cards"></div>
        <div class="pe-add"></div>
        <div class="pe-text" hidden><textarea aria-label="文字内容" placeholder="例如 400m×8 休90s + 200m×4 休60s"></textarea><button type="button" class="btn small" data-parse>用这段文字替换</button></div>
      </section>
      <aside class="pe-result" aria-label="${fresh ? '整节课' : '改后的样子'}"><h3>${fresh ? '整节课' : '改后的样子'}</h3>
        <div class="pe-total" aria-live="polite"></div><div class="pe-lines"></div><div class="pe-changes"></div></aside>
    </div>
    <footer><button type="button" class="pe-mini" data-jump></button><div class="pe-hint"></div><div role="alert"></div>
      <div class="pe-actions">${fresh ? '' : `<button type="button" class="btn" data-reset>${icon('reset')} 还原</button>`}
      ${actions.map((a) => `<button type="button" class="btn" data-save="${a.key}">${a.label}</button>`).join('')}
      <button type="submit" class="btn primary">保存</button></div></footer>
    <datalist id="pe-moves">${Object.values(moves).map((m) => `<option value="${esc(m.name)}"></option>`).join('')}</datalist>
  </form></dialog>`)
  const $ = (q) => dlg.querySelector(q)
  const open = new Set(), bad = new Map()
  let touched = false, busy = false, runs = running, blocked = ''

  function stepper(n, key, label, wide = '') {
    const err = bad.get(n.id + ':' + key)
    return `<div class="pe-field ${wide}"><span>${label}</span><div class="pe-step">
      <button type="button" data-nudge="-1" aria-label="减少${label}">−</button>
      <input data-key="${key}" aria-label="${label}" class="${err ? 'invalid' : ''}" value="${esc(err ? err.raw : shown(key, n[key]))}" autocomplete="off" ${['count', 'reps'].includes(key) ? 'inputmode="numeric"' : key === 'weight' ? 'inputmode="decimal"' : ''}>
      <button type="button" data-nudge="1" aria-label="增加${label}">＋</button></div></div>`
  }
  const text = (n, key, label, more = '') => {
    const err = bad.get(n.id + ':' + key)
    return `<label class="pe-field"><span>${label}</span><input data-key="${key}" class="${err ? 'invalid' : ''}" value="${esc(err ? err.raw : n[key])}" autocomplete="off" ${more}></label>`
  }
  const pick = (n, key, label, list, value) => `<label class="pe-field"><span>${label}</span><select data-key="${key}">${list.map((x) => `<option${x === value ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`

  function fields(n, parent, next) {
    const inRepeat = plan.designed && parent && !parent.parts.some((p) => p.kind !== 'move' && p.count > 1) && !(parent.sets && parent.parts.length === 1)
    const main = [], more = []
    if (n.kind === 'move') main.push(text(n, 'name', '动作', 'list="pe-moves" maxlength="40" placeholder="选择或填写动作"'))
    if (n.kind === 'free' && !plan.designed) main.push(text(n, 'name', '内容', 'maxlength="60"'))
    if (n.kind === 'run' || n.kind === 'named') main.push(stepper(n, 'meters', '距离'))
    if (n.kind === 'time' || n.kind === 'move' && n.sec) main.push(stepper(n, 'sec', n.side ? '每侧时长' : '时长'))
    if (n.kind === 'move' && !n.sec) main.push(stepper(n, 'reps', n.side ? '每侧次数' : '次数'))
    if (!inRepeat || n.kind === 'move') (isEasy(n) && n.count === 1 ? more : main).push(stepper(n, 'count', unitOf(n) + '数'))
    if (n.count > 1) main.push(stepper(n, 'rest', '间歇'))
    if (n.kind === 'move') main.push(stepper(n, 'weight', '负重 kg'))
    if (next) {
      const implicit = plan.designed && n.kind === 'move' && !n.after
      const own = n.count === 1 ? n.after > 0 : n.after !== n.rest && !implicit
      const box = stepper(n, 'after', n.count > 1 ? '段后间歇' : n.kind === 'move' ? '练后间歇' : '跑后间歇')
      ;(own ? main : more).push(box)
    }
    if (!plan.designed && ['run', 'time', 'named'].includes(n.kind)) more.push(text(n, 'name', '名称（可不填）', 'maxlength="20" placeholder="如 热身、加速跑"'))
    if (n.kind === 'move') more.push(pick(n, 'unit', '按什么计', ['次数', '时间'], n.sec ? '时间' : '次数'),
      `<label class="pe-check"><input type="checkbox" data-key="side"${n.side ? ' checked' : ''}> 每侧</label>`)
    else if (n.kind !== 'named' && (plan.designed || n.kind !== 'free')) more.push(pick(n, 'unit', '按什么计', plan.designed ? ['距离', '时间', '自由'] : ['距离', '时间'], n.kind === 'run' ? '距离' : n.kind === 'time' ? '时间' : '自由'))
    if (plan.designed && n.kind !== 'move') {
      more.push(pick(n, 'metric', '强度', METRICS, n.metric || '不设置'))
      if (n.metric?.startsWith('%')) more.push(pick(n, 'goal', '强度区间', ZONES, n.goal))
      else if (n.metric === '配速' || n.metric === '心率') more.push(text(n, 'low', n.metric === '配速' ? '最快（每公里）' : '最低'), text(n, 'high', n.metric === '配速' ? '最慢（每公里）' : '最高'))
    }
    return { main, more }
  }
  const op = (key, label, on = true) => on ? `<button type="button" class="btn small" data-op="${key}">${label}</button>` : ''
  function tools(n) {
    const can = plan.can(n.id)
    return `<div class="pe-tools">${op('up', '↑ 上移', can.up)}${op('down', '↓ 下移', can.down)}${op('copy', '复制')}${op('sets', '分成大组', can.sets)}${
      op('unset', '取消大组', can.unset)}${op('join', '并入上面的大组', can.join)}${op('out', '移出大组', can.out)}${op('remove', '删除')}</div>`
  }
  const heading = (n) => n.kind === 'move' ? n.base.exerciseType || '动作' : n.kind === 'free' ? n.role || (plan.designed ? '自由跑' : '训练') : n.name || n.role || '跑步'
  function card(n, i, list, parent) {
    const next = list[i + 1], isOpen = open.has(n.id)
    const more = `<button type="button" class="pe-more" data-more aria-expanded="${isOpen}" aria-label="更多操作">⋯</button>`
    if (n.parts) return `<article class="pe-card pe-group" data-id="${n.id}"><div class="pe-head"><i class="pe-grip" aria-hidden="true">⠿</i><b>大组</b>${more}</div>
      <div class="pe-fields">${stepper(n, 'count', '大组数')}${n.count > 1 ? stepper(n, 'gap', '大组间歇') : ''}${next && n.after ? stepper(n, 'after', n.count > 1 ? '最后一大组后' : '大组间歇') : ''}</div>
      ${isOpen ? `<div class="pe-extra">${next && !n.after ? stepper(n, 'after', '这组之后休息') : ''}${tools(n)}</div>` : ''}
      <div class="pe-parts">${n.parts.map((p, j) => card(p, j, n.parts, n)).join('')}</div><small class="pe-was"></small></article>`
    const f = fields(n, parent, next)
    return `<article class="pe-card" data-id="${n.id}"><div class="pe-head">${parent ? '' : '<i class="pe-grip" aria-hidden="true">⠿</i>'}<b>${esc(heading(n))}</b>
      <span class="pe-demo">${n.kind === 'move' ? demoLink({ name: n.name, kind: 'check' }) : target(n) ? esc(target(n)) : ''}</span>${more}</div>
      <div class="pe-fields">${f.main.join('')}</div>
      ${isOpen ? `<div class="pe-extra"><div class="pe-fields">${f.more.join('')}</div>${tools(n)}</div>` : ''}${parent ? '' : '<small class="pe-was"></small>'}</article>`
  }

  function result() {
    const out = plan.result()
    return { out, info: stats(out) }
  }
  // Everything except the input boxes, so typing never loses its place.
  function refresh() {
    const changes = fresh ? [] : plan.changes()
    const byId = new Map(changes.filter((c) => c.id).map((c) => [c.id, c]))
    for (const c of dlg.querySelectorAll('.pe-cards>.pe-card')) {
      const n = plan.find(c.dataset.id)?.node, change = byId.get(c.dataset.id), old = plan.was(c.dataset.id)
      if (!n) continue
      c.classList.toggle('changed', !!change)
      c.querySelector(':scope>.pe-was').textContent = !change ? '' : change.type === 'add' ? '新加的一段' : '原来：' + (old ? lineText(old) : change.text.split(' → ')[0])
    }
    $('.pe-lines').innerHTML = plan.tree.map((n, i) => `<div class="pe-row${byId.has(n.id) ? ' changed' : ''}">${lineHtml(n, fresh ? null : plan.was(n.id))}</div>${pauseHtml(n, plan.tree[i + 1])}`).join('') +
      plan.original.filter((n) => byId.get(n.id)?.type === 'remove').map((n) => `<div class="pe-row removed">${lineHtml(n)}</div>`).join('')
    $('.pe-changes').innerHTML = fresh ? '' : changes.length ? `<b>改了 ${changes.length} 处</b><ul>${changes.map((c) => `<li>${esc(c.text)}</li>`).join('')}</ul>` : '<p>内容还没有改动</p>'
    let total = '', error = [...bad.values()][0]?.message || ''
    try { total = result().info } catch (e) { error ||= e.message }
    $('.pe-total').textContent = total
    $('.pe-mini').innerHTML = `<b>${esc(total || (plan.tree.length ? '有内容要核对' : '还没有训练内容'))}</b>${changes.length ? `<span>改了 ${changes.length} 处</span>` : ''}`
    $('.pe-hint').textContent = hint ? hint(plan.changed(), $('#pe-name').value.trim()) : ''
    $('.pe-settings small')?.replaceChildren(settingsLabel(dlg))
    blocked = error
    // A new plan starts without content. The empty list says so, no need for an error yet.
    say(fresh && !plan.tree.length ? '' : error)
    if ($('[data-reset]')) $('[data-reset]').disabled = !plan.changed() && !bad.size
  }
  function say(message) {
    $('[role=alert]').textContent = message
    for (const b of dlg.querySelectorAll('[type=submit],[data-save]')) b.disabled = busy || !!blocked
  }
  function draw(focusId) {
    for (const k of [...bad.keys()]) if (!plan.find(k.split(':')[0])) bad.delete(k)
    const a = document.activeElement, id = a?.closest?.('[data-id]')?.dataset.id, key = a?.dataset?.key, at = a?.selectionStart
    $('.pe-cards').innerHTML = plan.tree.map((n, i) => card(n, i, plan.tree)).join('') || '<p class="muted">还没有训练内容，从下面加一段。</p>'
    $('.pe-add').innerHTML = `${runs ? [['run', '＋ 跑步'], ['sets', '＋ 大组'], ['warm', '＋ 热身'], ['cool', '＋ 放松']].map(([k, l]) => `<button type="button" class="btn small" data-add="${k}">${l}</button>`).join('') : ''}
      ${physicalButtons('＋ ')}<button type="button" class="btn small ghost" data-add="move">＋ 自填动作</button>${runs ? '<button type="button" class="btn small ghost" data-text>文字录入</button>' : ''}`
    refresh()
    if (focusId) dlg.querySelector(`[data-id="${focusId}"]`)?.scrollIntoView({ block: 'nearest' })
    else if (id && key) {
      const box = [...dlg.querySelectorAll(`[data-id="${id}"] [data-key="${key}"]`)].find((x) => x.closest('[data-id]').dataset.id === id)
      box?.focus({ preventScroll: true })
      if (at != null) try { box?.setSelectionRange(at, at) } catch { /* selects have no caret */ }
    }
  }
  // Fields appear or go when a line starts or stops repeating.
  const layout = (id) => { const { node: n, parent } = plan.find(id); return [n.count > 1, n.after === n.rest, n.after > 0, n.kind, n.metric, !!parent].join() }
  function change(id, key, value, box) {
    const before = layout(id)
    try {
      plan.set(id, key, value)
      bad.delete(id + ':' + key)
      box?.classList.remove('invalid')
    } catch (e) {
      bad.set(id + ':' + key, { raw: String(value), message: e.message })
      box?.classList.add('invalid')
    }
    if (!box || layout(id) !== before && key !== 'after') draw()
    else refresh()
  }

  const cards = $('.pe-cards')
  cards.addEventListener('input', (e) => {
    const key = e.target.dataset.key
    if (!key || e.target.tagName === 'SELECT' || e.target.type === 'checkbox') return
    change(e.target.closest('[data-id]').dataset.id, key, e.target.value, e.target)
  })
  cards.addEventListener('change', (e) => {
    const key = e.target.dataset.key, id = e.target.closest('[data-id]')?.dataset.id
    if (!key || !id) return
    if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') return change(id, key, e.target.type === 'checkbox' ? e.target.checked : e.target.value)
    if (!bad.has(id + ':' + key)) e.target.value = shown(key, plan.find(id).node[key])
  })
  cards.addEventListener('focusin', (e) => { if (e.target.closest('.pe-step') && e.target.tagName === 'INPUT') e.target.select() })
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur() } })
  $('#pe-name').addEventListener('input', refresh)
  $('.pe-settings')?.addEventListener('input', () => { touched = true; refresh() })
  bindDrag(dlg, '.pe-grip', {
    label: (grip) => grip.parentElement.querySelector('b').textContent,
    target: (under) => under.closest('.pe-cards>.pe-card'),
    drop: (grip, over) => { plan.move(grip.closest('.pe-card').dataset.id, over.dataset.id); draw() }
  })

  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b || busy) return
    const id = b.closest('[data-id]')?.dataset.id, a = b.dataset
    if (a.close != null) return close()
    if (a.jump != null) return $('.pe-result').scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (a.nudge) {
      const key = b.parentElement.querySelector('[data-key]').dataset.key
      bad.delete(id + ':' + key)
      change(id, key, nudge(key, plan.find(id).node[key] ?? 0, +a.nudge))
      return [...dlg.querySelectorAll(`[data-id="${id}"] [data-key="${key}"]`)].find((x) => x.closest('[data-id]').dataset.id === id)?.parentElement.querySelector(`[data-nudge="${a.nudge}"]`)?.focus({ preventScroll: true })
    }
    if (a.more != null) { open.has(id) ? open.delete(id) : open.add(id); return draw() }
    if (a.op) { plan.op(id, a.op); return draw(plan.find(id) ? id : null) }
    if (a.add) return draw(plan.add(a.add, exerciseType?.()))
    if (a.physical != null) return openPhysical(a.physical, '加入课程', (course) => { draw(plan.append(addSteps ? addSteps(course) : course.reps)) })
    if (a.text != null) {
      const box = $('.pe-text')
      box.hidden = !box.hidden
      if (!box.hidden) { try { box.firstElementChild.value = getText?.(plan) || '' } catch { /* incomplete draft */ } box.firstElementChild.focus() }
      return
    }
    if (a.parse != null) {
      try { plan.replace(readText($('.pe-text textarea').value, plan)); bad.clear(); $('.pe-text').hidden = true; draw() } catch (err) { say(err.message) }
      return
    }
    if (a.reset != null) { plan.reset(); bad.clear(); open.clear(); return draw() }
    if (a.save) return submit(a.save)
  })
  const close = () => { if (!busy && (!(touched || plan.changed() || bad.size || $('#pe-name').value.trim() !== name.trim()) || confirm('放弃未保存的修改？'))) dlg.close() }
  async function submit(kind) {
    if (busy || blocked) return
    const value = $('#pe-name').value.trim()
    if (!value) { $('#pe-name').focus(); return say('请填写计划名称') }
    busy = true
    say('')
    try { await save(kind, value, dlg) } catch (e) { busy = false; say(e.message) }
  }
  $('form').onsubmit = (e) => { e.preventDefault(); submit('save') }
  dlg.oncancel = (e) => { e.preventDefault(); close() }
  dlg.onclose = () => dlg.remove()
  bind?.({ dlg, plan, draw, refresh, setRunning: (on) => { runs = on }, touch: () => { touched = true } })
  host.append(dlg)
  draw()
  dlg.showModal()
  $('.pe-body').focus() // not the name box, which would bring up the keyboard
  return dlg
}
