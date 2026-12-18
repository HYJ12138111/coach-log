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

function parseSegment(seg) {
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
  const segments = String(text || '').split(/[+＋,，、\n]/).map((s) => s.trim()).filter(Boolean)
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
