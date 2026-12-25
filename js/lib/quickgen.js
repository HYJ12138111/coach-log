import { parseDistance, compactSets } from './sets.js'
import { parseNarrative } from './narrative.js'
export { parseDistance }

// '400m×8 休90s + 200m×4 休60' -> Rep[]
const MAX_COUNT = 50

function fail(seg) {
  throw new Error(`无法识别：${seg || '（空）'}`)
}

export function parseRest(text) {
  const t = text.trim().toLowerCase()
  let m
  if ((m = t.match(/^(\d+)\s*(?:分钟?|min)\s*(?:(\d+)\s*(?:秒|s)?)?$/))) return Number(m[1]) * 60 + Number(m[2] || 0)
  if ((m = t.match(/^(\d+):(\d{1,2})$/))) return Number(m[1]) * 60 + Number(m[2])
  if ((m = t.match(/^(\d+)\s*(?:秒|s)?$/))) return Number(m[1])
  return null
}

// The ways a coach says one block: 400x8 90, 8个400 休90, 400米8组 休1分30.
const UNIT = '(米|m|公里|千米|km|k)', TIMES = '(?:个|组|趟|次)'
const PAUSE = '(?:\\s*(?:组间|每组|中间|组内)?(?:(?:休息|间歇|休|歇|r|/)\\s*[::]?\\s*|\\s+)(\\d+(?::\\d{1,2})?)\\s*(分钟?半?|min|秒|s|\')?\\s*(?:(\\d{1,2})\\s*(?:秒|s)?)?)?$'
const COUNT_FIRST = new RegExp('^(\\d{1,2})\\s*(?:[x×*]|' + TIMES + '(?:的|跑)?)\\s*(\\d+(?:\\.\\d+)?)\\s*' + UNIT + '?' + PAUSE)
const DISTANCE_FIRST = new RegExp('^(\\d+(?:\\.\\d+)?)\\s*' + UNIT + '?(?:\\s*[x×*]\\s*(\\d{1,2})\\s*' + TIMES + '?|\\s*(\\d{1,2})\\s*' + TIMES + ')' + PAUSE)

function shorthand(seg) {
  const t = seg.replace(/[０-９ａ-ｚＡ-Ｚ．：＊]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).toLowerCase()
  let count, number, unit, rest
  const a = t.match(COUNT_FIRST), b = t.match(DISTANCE_FIRST)
  // 8x400 and 400x8 are the same workout; the larger number is the distance.
  if (a && (a[3] || Number(a[2]) >= 50) && !(b && b[2])) [, count, number, unit, ...rest] = a
  else if (b && (b[2] || Number(b[1]) >= 20)) [, number, unit, count, , ...rest] = [b[0], b[1], b[2], b[3] ?? b[4], null, ...b.slice(5)]
  else return null
  const dist = parseDistance(number + (unit === 'k' ? 'km' : unit || 'm'))
  if (!dist?.distanceM || count < 1 || count > MAX_COUNT) return null
  const [pause, word, extra] = rest
  let restSec = 0
  if (pause?.includes(':')) restSec = word || extra ? null : parseRest(pause)
  else if (pause) {
    // Nobody rests for two seconds, but ten between short strides is common.
    const minutes = word ? /分|min|'/.test(word) : extra ? null : Number(pause) <= (dist.distanceM < 100 ? 5 : 10)
    restSec = minutes == null || (extra && !minutes) ? null : Number(pause) * (minutes ? 60 : 1) + (/半/.test(word) ? 30 : 0) + Number(extra || 0)
  }
  if (restSec == null) return null
  return Array.from({ length: Number(count) }, () => ({ label: dist.label, distanceM: dist.distanceM, restSec, kind: 'timed' }))
}

function parseSegment(seg) {
  const short = shorthand(seg)
  if (short) return short
  const m = seg.match(/^(.+?)\s*(?:[×xX*]\s*(\d+))?\s*(?:休息?\s*(.+))?$/)
  if (!m) fail(seg)
  const rawLabel = m[1].trim()
  const count = m[2] === undefined ? 1 : Number(m[2])
  if (!rawLabel || count < 1 || count > MAX_COUNT) fail(seg)
  let restSec = 0
  if (m[3] !== undefined) {
    restSec = parseRest(m[3])
    if (restSec == null) fail(seg)
  }
  const dist = parseDistance(rawLabel)
  const rep = dist
    ? { label: dist.label, distanceM: dist.distanceM, restSec, kind: 'timed' }
    : { label: rawLabel, distanceM: null, restSec, kind: 'check' }
  return Array.from({ length: count }, () => ({ ...rep }))
}

export function parseQuickPlan(text) {
  if(/大组|小间歇|分(?:成|为)?[一二两三四五六七八九十\d]+组|每组\d+个|[x×*]\s*[（(]/i.test(text)){
    const {rows}=parseNarrative(text)
    if(!rows.some(r=>r.setNo))throw Error('请核对大组数、每组趟数和距离。')
    return rows
  }
  const segments = String(text || '').split(/[+＋,，、;；\n]/).map((s) => s.trim()).filter(Boolean)
  if (!segments.length) fail('')
  return segments.flatMap(parseSegment)
}

// Rep[] -> '400m×8 休90s + 200m'
export function summarizeReps(reps) {
  const summary=compactSets(reps)
  if(summary)return summary
  const groups = []
  for (const r of reps) {
    const last = groups[groups.length - 1]
    if (last && last.label === r.label && last.restSec === r.restSec) last.count++
    else groups.push({ label: r.label, restSec: r.restSec, count: 1 })
  }
  return groups.map((g) => `${g.label}${g.count > 1 ? `×${g.count}` : ''}${g.restSec ? ` 休${g.restSec}s` : ''}`).join(' + ')
}
