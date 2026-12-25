import { parseDuration } from './time.js'

// At the track only digits are typed: 1182 over 400 m is 1:18.2, and so is 782.
// List every way to read the digits, keep those a runner can do over this distance,
// and take the one closest to the reference (last time, or an ordinary pace).
const SLOWEST = 1.2, SLOW = 2, ORDINARY = 4.6 // metres per second
// A little above the world records, so a slip of the finger is not taken for a time.
const fastest = (metres) => [[200, 11], [400, 9.5], [800, 8.2], [1500, 7.7], [5000, 7], [Infinity, 6.5]].find(([upTo]) => metres <= upTo)[1]

// The last `decimals` digits are the fraction, the rest is ss, m:ss or h:mm:ss.
function clockReading(digits, decimals) {
  const body = decimals ? digits.slice(0, -decimals) : digits
  if (!body || body.length > 6) return null
  const fraction = decimals ? Number('0.' + digits.slice(-decimals)) : 0
  if (body.length <= 2) return Number(body) + fraction
  const s = Number(body.slice(-2)), m = Number(body.slice(-4, -2)), h = Number(body.slice(0, -4) || 0)
  // 6612 is 66 minutes; with an hour in front there are at most 59.
  return s < 60 && (m < 60 || !h) ? h * 3600 + m * 60 + s + fraction : null
}

// odd: the reading should be checked by the coach before it is trusted.
export function readTime(text, { distanceM = null, refSec = null } = {}) {
  const typed = String(text ?? '').trim()
  const literal = parseDuration(typed)
  if (literal == null) return null
  const metres = distanceM > 0 ? distanceM : null, last = refSec > 0 ? refSec : null
  const ref = last ?? (metres ? metres / ORDINARY : null)
  const off = (sec) => Math.abs(Math.log(sec / ref))
  const possible = (sec) => metres ? sec >= metres / fastest(metres) && sec <= metres / SLOWEST : !ref || off(sec) <= Math.log(4)
  const result = (sec, unsure = false) => sec > 86400 ? null : {
    sec: Math.round(sec * 100) / 100,
    odd: unsure || !possible(sec) || (last ? off(sec) > 0.3 : !!metres && sec > metres / SLOW)
  }
  if (!/^\d+$/.test(typed)) return result(literal)
  if (!ref) return typed.length < 3 ? result(literal) : result(clockReading(typed, 0) ?? literal, true)
  const closest = (list) => list.filter((sec) => sec > 0).sort((a, b) => off(a) - off(b))[0]
  const clocks = [0, 1, 2].map((n) => clockReading(typed, n))
  const clock = closest(clocks.filter(possible))
  // 159 can also be 159 seconds. Only the last time can tell, and when it hardly does, ask.
  if (clock && last && typed.length > 2 && possible(literal) && clock !== literal) {
    const nearer = off(clock) - off(literal)
    return result(nearer > 0.1 ? literal : clock, Math.abs(nearer) <= 0.1)
  }
  // Without a last time, plain seconds or whole minutes are only meant when no clock reading fits.
  const others = [literal, metres >= 2000 && typed.length <= 2 ? literal * 60 : null]
  const best = clock ?? closest(others.filter((sec) => sec && possible(sec)))
  return result(best ?? (typed.length <= 2 ? literal : closest(clocks) ?? literal))
}
