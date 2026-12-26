import { test } from 'node:test'
import assert from 'node:assert/strict'
import { editPlan, fmtSec, parseSec } from '../js/lib/plan-edit.js'
import { build, starter, fromRows } from '../js/lib/designer.js'
import { readyPlans, planLessons } from '../js/lib/plans.js'
import { parseQuickPlan } from '../js/lib/quickgen.js'
import { cleanRep } from '../js/lib/model.js'

const run = (label, distanceM, restSec, x = {}) => ({ label, distanceM, restSec, kind: 'timed', ...x })
const clean = (rows) => rows.map(cleanRep)
const lift = (restSec) => ({ label: '高脚杯深蹲 每侧 6次 · 10kg', distanceM: null, restSec, kind: 'check', exerciseType: '力量训练' })
const uneven = [run('300m', 300, 45, { setNo: 1 }), run('300m', 300, 45, { setNo: 1 }), run('300m', 300, 180, { setNo: 1 }), run('300m', 300, 45, { setNo: 2 }), run('300m', 300, 0, { setNo: 2 })]
const twoSets = parseQuickPlan('2大组，每组4个300米，组内休45秒，大组间休3分')

const rowPlans = {
  quick: parseQuickPlan('热身10分 + 400m×8 休90s + 200m×4 休60s'),
  km: parseQuickPlan('1.5km×3 休3分 + 5km'),
  lifts: [run('400m', 400, 90), lift(60), lift(60), lift(120), run('200m', 200, 0)],
  named: [run('草地跑', 2000, 0)],
  whole: parseQuickPlan('整课打卡'),
  uneven, twoSets
}

test('row plans come back exactly after any edit elsewhere', () => {
  for (const [name, rows] of Object.entries(rowPlans)) {
    const m = editPlan({ reps: rows })
    assert.equal(m.changed(), false, name)
    assert.deepEqual(m.result(), rows, name)
    m.add('cool') // forces a rebuild from the tree
    assert.deepEqual(clean(m.result().slice(0, rows.length - 1)), clean(rows.slice(0, -1)), name)
    assert.equal(cleanRep(m.result()[rows.length - 1]).label, cleanRep(rows.at(-1)).label, name)
  }
})

test('every ready-made lesson rebuilds to the same training after the tree round trip', () => {
  let n = 0
  for (const p of readyPlans) for (const t of planLessons(p)) {
    const m = editPlan({ steps: t.design.steps })
    assert.deepEqual(m.result(), t.design.steps)
    assert.deepEqual(clean(build({ steps: m.rebuilt() }).reps), clean(build({ steps: t.design.steps }).reps), t.name)
    n++
  }
  assert.ok(n > 20)
  for (const steps of [starter('跑步'), fromRows(twoSets)]) {
    assert.deepEqual(clean(build({ steps: editPlan({ steps }).rebuilt() }).reps), clean(build({ steps }).reps))
  }
})

test('count, distance and rest are changed by card, with the linked rest after the block', () => {
  const m = editPlan({ reps: rowPlans.quick })
  const [warm, main] = m.tree
  m.set(main.id, 'count', '10'); m.set(main.id, 'rest', '1:15'); m.set(warm.id, 'sec', '12分')
  const out = m.result()
  assert.equal(out.length, 15)
  assert.equal(out[0].label, '热身12分')
  assert.ok(out.slice(1, 11).every((r) => r.label === '400m' && r.restSec === 75))
  m.set(main.id, 'meters', '1.2km')
  assert.deepEqual([m.result()[1].label, m.result()[1].distanceM], ['1.2km', 1200])
  const text = m.changes().map((c) => c.text).join('；')
  assert.match(text, /热身 10分 → 12分/)
  assert.match(text, /8趟 → 10趟/)
  assert.match(text, /间歇 90秒 → 75秒/)
  m.reset()
  assert.equal(m.changed(), false)
  assert.deepEqual(m.changes(), [])
})

test('identical sets are edited once; uneven sets keep their own sizes', () => {
  const m = editPlan({ reps: twoSets })
  assert.equal(m.tree.length, 1)
  const g = m.tree[0]
  assert.deepEqual([g.count, g.gap, g.parts[0].count], [2, 180, 4])
  m.set(g.id, 'count', 3); m.set(g.parts[0].id, 'count', 5)
  assert.deepEqual(m.result().map((r) => r.setNo), [1, 2, 3].flatMap((n) => Array(5).fill(n)))
  assert.deepEqual(m.result().map((r) => r.restSec).slice(3, 6), [45, 180, 45])

  const u = editPlan({ reps: uneven })
  assert.equal(u.tree.length, 2)
  u.set(u.tree[1].parts[0].id, 'rest', 60)
  assert.deepEqual(u.result().map((r) => [r.setNo, r.restSec]), [[1, 45], [1, 45], [1, 180], [2, 60], [2, 0]])
})

test('editing a run keeps strength type, load and side', () => {
  const m = editPlan({ reps: rowPlans.lifts })
  m.set(m.tree[0].id, 'count', 2)
  assert.deepEqual(clean(m.result().filter((r) => r.exerciseType)), clean([lift(60), lift(60), lift(120)]))
  m.set(m.tree[1].id, 'weight', '12.5'); m.set(m.tree[1].id, 'reps', 8)
  assert.equal(m.result()[2].label, '高脚杯深蹲 每侧 8次 · 12.5kg')
})

test('intensity targets survive changes in a designed lesson', () => {
  const steps = starter('跑步')
  Object.assign(steps[1].parts[0], { metric: '配速', low: '3:00', high: '3:10' })
  const m = editPlan({ steps })
  m.set(m.tree[1].id, 'count', 6)
  const again = m.result()
  assert.equal(again[1].count, 6)
  assert.equal(again[1].parts[0].low, '3:00')
  assert.match(build({ steps: again }).reps[1].target, /3:00–3:10/)
})

test('bad input is refused and leaves the plan as it was', () => {
  const m = editPlan({ reps: rowPlans.quick })
  const id = m.tree[1].id
  for (const v of ['', '0', '-1', 'abc', '2.5', '51']) assert.throws(() => m.set(id, 'count', v), /趟数/)
  for (const v of ['', '0', 'abc', '-400']) assert.throws(() => m.set(id, 'meters', v), /距离/)
  assert.throws(() => m.set(id, 'rest', '一会儿'), /间歇/)
  assert.equal(m.changed(), false)
})

test('copy, move, remove and split into sets', () => {
  const m = editPlan({ reps: rowPlans.quick })
  const id = m.tree[1].id
  m.op(id, 'copy')
  assert.equal(m.tree.length, 4)
  m.op(m.tree[2].id, 'remove')
  m.op(m.tree[2].id, 'up')
  assert.deepEqual(m.result().map((r) => r.label).slice(0, 2), ['热身10分', '200m'])
  assert.ok(m.changes().some((c) => /顺序/.test(c.text)))
  m.reset()
  m.op(m.tree[2].id, 'up'); m.op(m.tree[1].id, 'down')
  assert.equal(m.changed(), false)
  m.op(m.tree[1].id, 'sets')
  assert.equal(m.result().filter((r) => r.setNo).length, 16)
  m.op(m.tree[1].id, 'unset')
  assert.equal(m.changed(), false)
  for (const n of [...m.tree]) m.op(n.id, 'remove')
  assert.throws(() => m.result(), /至少保留一段/)
})

test('added runs go before the cool-down, and text replacement keeps matching details', () => {
  const m = editPlan({ reps: [...rowPlans.lifts, { label: '放松10分', distanceM: null, restSec: 0, kind: 'check' }] })
  m.add('run'); m.add('warm')
  const labels = m.result().map((r) => r.label)
  assert.match(labels[0], /^热身/); assert.match(labels.at(-1), /^放松/)
  const t = editPlan({ reps: rowPlans.lifts })
  t.replace(parseQuickPlan('400m×2 休90s + 高脚杯深蹲 每侧 6次 · 10kg×3 休60s'))
  assert.equal(t.result().filter((r) => r.exerciseType === '力量训练').length, 3)
  const u = editPlan({ reps: uneven })
  u.replace(uneven.map(({ setNo, ...r }) => ({ ...r, restSec: r.restSec === 45 ? 50 : r.restSec })))
  assert.deepEqual(u.result().map((r) => r.setNo), [1, 1, 1, 2, 2])
})

test('seconds read the way a coach writes them', () => {
  for (const [s, t] of [[45, '45秒'], [90, '90秒'], [180, '3分'], [600, '10分'], [2400, '40分'], [630, '10分30秒']]) {
    assert.equal(fmtSec(s), t); assert.equal(parseSec(t), s)
  }
  assert.equal(parseSec('1:30'), 90); assert.equal(parseSec('1:10:00'), 4200); assert.equal(parseSec('慢'), null)
})
