import { test } from 'node:test'
import assert from 'node:assert/strict'
import { understand } from '../js/lib/ask.js'
import { summarizeReps, parseQuickPlan } from '../js/lib/quickgen.js'
import { createTemplate } from '../js/lib/model.js'

const now = new Date('2026-12-25T08:00:00Z')
const plan = (name, text) => createTemplate(name, parseQuickPlan(text), now)
const templates = [plan('间歇课', '热身10分 + 400m×8 休90s'), plan('短冲 200', '200m×10 休60s'), plan('核心力量', '平板支撑×3 休30s'), { ...plan('旧课', '400m×3 休60s'), archived: true }]
const said = (text) => understand(text, templates)

test('nothing typed shows everything', () => {
  assert.equal(said('').kind, 'empty')
  assert.equal(said('   ').kind, 'empty')
})

test('a plan name, a distance or an exercise finds plans', () => {
  assert.deepEqual(said('间歇').matches.map((t) => t.name), ['间歇课'])
  assert.equal(said('间歇').kind, 'search')
  assert.deepEqual(said('200').matches.map((t) => t.name), ['短冲 200'])
  assert.deepEqual(said('平板').matches.map((t) => t.name), ['核心力量'])
  assert.deepEqual(said('400').matches.map((t) => t.name), ['间歇课'])
  assert.deepEqual(said('旧课').matches, [])
  assert.equal(said('不存在').kind, 'search')
})

test('common ways to say a workout all give the same plan', () => {
  for (const t of ['400m×8 休90s', '400m*8 休90秒', '400x8 90', '400×8 休1分30', '8x400 休90', '8×400m 间歇90秒', '8个400 休90秒', '8个400米，休息90秒', '400米8组 休90', '400 8组 休90', '400m 8个 休1:30', '4 00m×8 休90s'.replace('4 00', '400')]) {
    const r = said(t)
    assert.equal(r.kind, 'plan', t)
    assert.equal(summarizeReps(r.reps), '400m×8 休90s', t)
  }
  assert.equal(summarizeReps(said('5公里').reps), '5km')
  assert.equal(summarizeReps(said('1000×5 休2分').reps), '1000m×5 休120s')
  assert.equal(summarizeReps(said('1000×5 休2').reps), '1000m×5 休120s') // two seconds of rest does not exist
  assert.equal(summarizeReps(said('热身10分 + 8个400 休90 + 放松10分').reps), '热身10分 + 400m×8 休90s + 放松10分')
  assert.equal(summarizeReps(said('深蹲×3 休60秒').reps), '深蹲×3 休60s')
  assert.equal(summarizeReps(said('400*8/90').reps), '400m×8 休90s')
  assert.equal(summarizeReps(said('3000 + 2000 + 1000').reps), '3000m + 2000m + 1000m')
  assert.equal(said('2大组，每组4个300米，组内休45秒，大组间休3分').reps.at(-1).setNo, 2)
})

test('a workout that already exists points to the saved plan, so results stay together', () => {
  assert.equal(said('200×10 休60').same?.name, '短冲 200')
  assert.equal(said('200×9 休60').same, null)
  assert.equal(said('400m×3 休60s').same, null, 'archived plans are not offered')
})

test('text with results is recognised as a finished lesson', () => {
  for (const t of ['昨天跑了3个400米，成绩65秒、66秒、67秒，间歇90秒', '400m×3 65 66 67', '400米3组 65秒、66秒、67秒，RPE 8']) assert.equal(said(t).kind, 'results', t)
})

test('words that match nothing can still be started as one item', () => {
  assert.equal(summarizeReps(said('12分钟跑').loose), '12分钟跑')
  for (const t of ['9', '12:30', '3×10', 'x'.repeat(61)]) assert.equal(said(t).loose, null, t)
})

test('odd input is never an error', () => {
  for (const t of ['0', '×', '400×0', '400×99', '+', '休90', '<b>', '400m×', '第一组 65', 'a'.repeat(5000)]) assert.ok(['search', 'plan', 'results'].includes(said(t).kind), t.slice(0, 20))
})

const read = (text) => { const r = said(text); return r.kind + ' ' + (r.reps ? summarizeReps(r.reps) : '') + (r.check ? ' ?' : '') }

test('a word before the numbers does not turn a run into something to tick', () => {
  for (const [typed, want] of [
    ['今天 400×8 休90', '400m×8 休90s'], ['主课：400×8 休90', '400m×8 休90s'], ['速度 200×10 休60', '200m×10 休60s'],
    ['节奏跑 2000×3 休3分', '2000m×3 休180s'], ['冲刺 100×6 休3分', '100m×6 休180s'], ['下午跑 5km', '5km'],
    ['热身2km + 主课 1000×5 休3分 + 放松1km', '热身2km + 1000m×5 休180s + 放松1km'],
    ['热身20分钟 400×8 休90 放松10分钟', '热身20分钟 + 400m×8 休90s + 放松10分钟']
  ]) assert.equal(read(typed), 'plan ' + want, typed)
  assert.equal(said('今天 400×8 休90').reps[0].kind, 'timed')
  assert.equal(said('热身2km + 400×2 休60').reps[0].kind, 'check')
  // a drill keeps its own name
  assert.equal(read('高抬腿 30米×4 休60'), 'plan 高抬腿 30米×4 休60s')
})

test('commas, ladders and sets are read the way they are said', () => {
  for (const [typed, want] of [
    ['400米，8组，休90秒', '400m×8 休90s'], ['400米、8组、间歇90秒', '400m×8 休90s'],
    ['3000+2000+1000 休3分', '3000m 休180s + 2000m 休180s + 1000m 休180s'],
    ['1000×5 慢跑3分钟', '1000m×5 休180s'], ['1000×5 间歇慢跑3分钟', '1000m×5 休180s'],
    ['20米×50 休10', '20m×50 休10s'], ['300×3 休10', '300m×3 休600s']
  ]) assert.equal(read(typed), 'plan ' + want, typed)
  const sets = (text) => said(text).reps.map((r) => [r.setNo, r.distanceM, r.restSec].join('/')).join(' ')
  assert.equal(sets('4个300一组，跑两组，组内休45秒，组间休3分钟'), '1/300/45 1/300/45 1/300/45 1/300/180 2/300/45 2/300/45 2/300/45 2/300/0')
  assert.equal(said('3×300×2组').reps.length, 6)
  assert.equal(said('3×300×2组').reps.at(-1).setNo, 2)
  assert.equal(sets('(400+300+200)×2 休3分'), '1/400/0 1/300/0 1/200/180 2/400/0 2/300/0 2/200/0')
  assert.equal(sets('（400+300+200 休60）×2 休3分'), '1/400/60 1/300/60 1/200/180 2/400/60 2/300/60 2/200/0')
})

test('strength: three sets of twenty are three sets', () => {
  assert.equal(read('深蹲3×20'), 'plan 深蹲 20次×3')
  assert.equal(read('深蹲 20×3 休60'), 'plan 深蹲 20次×3 休60s')
})

test('what could not be read for certain is marked for checking, never started blindly', () => {
  assert.equal(said('1000×5 间歇400米慢跑').check, true)
  assert.equal(said('400×8 休90').check, undefined)
})

test('one time for all reps is a target when nothing says it was run', () => {
  for (const [typed, want, target] of [['400×8 75秒 休90', '400m×8 休90s', '75秒'], ['1000×5 3:30 休3分', '1000m×5 休180s', '3:30'], ['5km 4:30配速', '5km', '4:30配速'], ['今天 6个800 2分35', '800m×6', '2分35']]) {
    const r = said(typed)
    assert.equal(r.kind, 'plan', typed)
    assert.equal(summarizeReps(r.reps), want, typed)
    assert.equal(r.target, target, typed)
    assert.equal(r.maybeResults, true, typed)
    assert.ok(r.reps.every((x) => x.timeSec == null), typed)
  }
  // A single run with its time, or words that say it is over, is a result; the plan stays one tap away.
  assert.equal(said('5km 19:45').kind, 'results')
  assert.equal(summarizeReps(said('5km 19:45').reps), '5km')
  for (const t of ['昨天 400×8 75秒 休90', '400×8 跑了75秒 休90', '400×8 都是75秒 休90 RPE7']) assert.equal(said(t).kind, 'results', t)
})

test('an even time without the word rest is still the rest', () => {
  assert.equal(read('1000×5 3:00'), 'plan 1000m×5 休180s')
  assert.equal(read('400×8 90秒'), 'plan 400m×8 休90s')
})
