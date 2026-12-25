// Where the coach is in a lesson: whose turn it is, where typed digits go, what the big button does.
const counted = (r) => !!r && r.change !== 'removed'
const open = (r) => counted(r) && !r.done
const timed = (r) => counted(r) && r.kind === 'timed'

export const nextOpen = (reps, after = -1) => reps.findIndex((r, i) => i > after && open(r))
// The rep the athlete finished last.
export const justRun = (reps) => reps.findLastIndex((r) => counted(r) && r.done)

// The lesson goes on after the last recorded rep. One that was passed over must not catch
// the next time; it comes back when nothing else is left.
export function turnOf(reps, running = -1) {
  if (running >= 0) return running
  const next = nextOpen(reps, justRun(reps))
  return next < 0 ? nextOpen(reps) : next
}

/* pos: what the coach chose instead of the ordinary order.
   pick  a rep tapped in the list, or null
   step  'hrEnd' | 'hrRecover' while a heart rate is expected, or null for a time */
export function aim(reps, { pick, step }, running = -1) {
  const index = pick ?? (step ? justRun(reps) : turnOf(reps, running))
  return timed(reps[index]) ? { index, field: step || 'time' } : null
}

const ORDER = ['time', 'hrEnd', 'hrRecover']
// 用时 → 即刻 → 休息末 → the next rep. A corrected time goes straight back to the lesson.
export function recorded(reps, { index, field }, { hr = false, fresh = field !== 'time' } = {}) {
  const step = (hr && fresh && timed(reps[index]) && ORDER.slice(ORDER.indexOf(field) + 1).find((k) => reps[index][k] == null)) || null
  return { pick: step && index !== justRun(reps) ? index : null, step }
}

// Heart rates are taken during the rest. Digits that come later are the next time,
// so stop waiting well before the next runner can be back. In seconds after the rest.
export const pulseWait = (expected) => Math.min(20, Math.max(5, Math.round((expected || 40) * 6) / 10))

// The big button serves the lesson, also while the coach looks at an earlier rep.
export function big(reps, pos, { typed = false, running = -1 } = {}) {
  if (typed) return { act: 'save', index: aim(reps, { ...pos, step: null }, running)?.index ?? -1 }
  if (running >= 0) return { act: 'stop', index: running }
  const index = open(reps[pos.pick]) ? pos.pick : turnOf(reps)
  if (index < 0) return { act: reps.some(counted) ? 'finish' : 'none', index }
  return { act: reps[index].kind === 'check' ? 'check' : 'go', index }
}

// Seconds of rest after this rep, or 0 when none is due.
export const restAfter = (reps, index) => counted(reps[index]) && reps[index].done && nextOpen(reps, index) >= 0 ? reps[index].restSec || 0 : 0

export function place(reps, i) {
  const { setNo } = reps[i]
  if (!setNo) return `第 ${i + 1} 组`
  return `第 ${setNo} 大组第 ${reps.slice(0, i).filter((r) => r.setNo === setNo && counted(r)).length + 1} 趟`
}

// 热身 10 分钟, 00:25:00, 平板支撑 45秒 → seconds, or null
export function planned(label) {
  const text = String(label ?? '')
  const [, h, m, s] = text.match(/(\d+):(\d\d):(\d\d)/) || []
  if (h) return h * 3600 + m * 60 + +s || null
  const min = text.match(/(\d+(?:\.\d+)?)\s*(?:分|min)/i), sec = text.match(/(\d+)\s*秒/)
  return Number(min?.[1] || 0) * 60 + Number(sec?.[1] || 0) || null
}

// ---------- digits ----------
export function readPulse(text) {
  const n = Number(text)
  if (!/^[1-9]\d{0,2}$/.test(text) || n > 240 || (n > 24 && n < 30)) return { bad: true }
  return n >= 30 ? { bpm: n, bad: false } : { bad: false }
}

// One key of the pad. A key that cannot belong there changes nothing.
export function pressKey(text, key, field = 'time') {
  if (key === 'del') return text.slice(0, -1)
  if (/^\d$/.test(key)) {
    const full = field === 'time' ? /\.\d\d$|^\d{8}$|^.{11}$/ : /^.{6}$/
    return full.test(text) ? text : text + key
  }
  const fits = field === 'time' && /\d$/.test(text) && !text.includes('.') && (key === '.' || (key === ':' && text.split(':').length < 3))
  return fits ? text + key : text
}
