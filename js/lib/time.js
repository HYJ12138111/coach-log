const round2 = (n) => Math.round(n * 100) / 100

// Accept mm:ss.xx or seconds, preserving hundredths.
export function parseDuration(input) {
  if (input == null) return null
  const text = String(input).trim().replace(/，|,/g, '.').replace(/：/g, ':')
  if (!text) return null
  const parts = text.split(':')
  if (parts.length > 3) return null
  const last = parts.pop()
  if (!/^\d+(\.\d+)?$/.test(last)) return null
  if (parts.some((p) => !/^\d+$/.test(p))) return null
  const sec = Number(last)
  const nums = parts.map(Number)
  if (nums.length >= 1 && sec >= 60) return null
  if (nums.length === 2 && nums[1] >= 60) return null
  let total = sec
  if (nums.length === 1) total += nums[0] * 60
  if (nums.length === 2) total += nums[0] * 3600 + nums[1] * 60
  const rounded = round2(total)
  return Number.isFinite(rounded) && rounded > 0 ? rounded : null
}

export function formatDuration(sec) {
  if (sec == null || !Number.isFinite(sec)) return ''
  const ticks = Math.round(sec * 100)
  const digits = ticks % 10 ? 2 : 1
  if (ticks < 6000) return (ticks / 100).toFixed(digits)
  const h = Math.floor(ticks / 360000)
  const m = Math.floor((ticks % 360000) / 6000)
  const s = ((ticks % 6000) / 100).toFixed(digits).padStart(3 + digits, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

const pad2 = (n) => String(n).padStart(2, '0')

export function localDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function localTime(d) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

// A blank is unknown, while an explicit zero means continuous running.
export function optionalTime(raw, label, allowZero = false) {
  const text = String(raw ?? '').trim().replace(/秒$/, '')
  if (!String(raw ?? '').trim()) return null
  if (allowZero && /^(?:0+:){0,2}0+(?:\.0+)?$/.test(text)) return 0
  const seconds = parseDuration(text)
  if (seconds == null) throw new Error(label + '请填秒数或分:秒')
  return seconds
}

// Designed lessons store durations as 00:25:00. Show them the way a coach says them.
export function readable(label) {
  return String(label ?? '').replace(/\b(\d\d):(\d\d):(\d\d)\b/g, (all, h, m, s) =>
    (+h ? +h + '小时' : '') + (+m ? +m + '分' : '') + (+s ? +s + '秒' : '') || all)
}
