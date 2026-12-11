const round1 = (n) => Math.round(n * 10) / 10

// '1:18.2' | '78.2' | '78,2' | '2:05:00' -> seconds (1 decimal) or null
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
  const rounded = round1(total)
  return rounded > 0 ? rounded : null
}

export function formatDuration(sec) {
  if (sec == null || !Number.isFinite(sec)) return ''
  const tenths = Math.round(sec * 10)
  if (tenths < 600) return (tenths / 10).toFixed(1)
  const h = Math.floor(tenths / 36000)
  const m = Math.floor((tenths % 36000) / 600)
  const s = ((tenths % 600) / 10).toFixed(1).padStart(4, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

const pad2 = (n) => String(n).padStart(2, '0')

export function localDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function localTime(d) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}
