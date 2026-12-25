import { updateRepResult } from '../lib/model.js'
import { turnOf } from '../lib/flow.js'

/* The stopwatch of a lesson is a mark, never a counter: a hidden tab can miss a whole interval.
   {phase:'run', at, row}               somebody has been running since `at`
   {phase:'rest', at, row, prev, time}  rep `prev` ended at `at` with `time`; the interval runs until the next start
   row names the rep that is running or comes next. v32 wrote the same marks. */
export const identity = (s, i) => JSON.stringify([i, s.reps[i]?.origin, s.reps[i]?.label, s.reps[i]?.kind, s.reps[i]?.setNo])
export function rowOf(mark) {
  try { return JSON.parse(mark.row)[0] } catch { return -1 }
}

export function valid(session, mark, now = Date.now()) {
  const i = mark ? rowOf(mark) : -1, r = session.reps[i]
  if (r?.kind !== 'timed' || r.done || r.change === 'removed' || mark.row !== identity(session, i)) return false
  if (!Number.isFinite(mark.at) || mark.at > now) return false
  if (mark.phase === 'run') return true
  const prev = session.reps[mark.prev]
  return mark.phase === 'rest' && !!prev?.done && prev.change !== 'removed' && prev.timeSec === mark.time && prev.actualRestSec == null
}

// 出发 or 到线 at one instant. Returns the lesson and the mark after it, or null for a second touch.
export function tap(session, mark, index, at) {
  const elapsed = mark ? Math.round((at - mark.at) / 10) / 100 : 0
  if (mark && elapsed < 0.35) return null
  if (mark?.phase !== 'run') {
    const next = mark ? updateRepResult(session, mark.prev, { actualRestSec: elapsed }, new Date(at)) : session
    return { next, mark: { phase: 'run', at, row: identity(next, index) } }
  }
  const i = rowOf(mark)
  const next = updateRepResult(session, i, { timeSec: elapsed, done: true }, new Date(at))
  const j = turnOf(next.reps)
  const rest = next.reps[j]?.kind === 'timed' && next.reps[i].actualRestSec == null
  return { next, mark: rest ? { phase: 'rest', at, row: identity(next, j), prev: i, time: elapsed } : null }
}

// The stopwatch goes on while the coach changes the lesson around it.
export function rebase(next, mark, indexOf) {
  if (!mark) return null
  const prev = mark.phase === 'rest' ? indexOf(mark.prev) : undefined
  const i = mark.phase === 'rest' ? turnOf(next.reps) : indexOf(rowOf(mark))
  const moved = { ...mark, row: identity(next, i), ...(mark.phase === 'rest' ? { prev } : {}) }
  return valid(next, moved, Infinity) ? moved : null
}

// ---------- the screen stays on while somebody rests or runs ----------
let lock = null, asking = false, wanted = false, asked = 0
export async function stayAwake(on) {
  wanted = on
  if (!on) {
    lock?.release().catch(() => {})
    lock = null
    return
  }
  // iPadOS takes the lock away when the app goes to the back; ask again, but not at every tick.
  if (lock || asking || !navigator.wakeLock || document.hidden || Date.now() - asked < 3000) return
  asking = true
  asked = Date.now()
  try {
    const got = await navigator.wakeLock.request('screen')
    got.addEventListener('release', () => { if (lock === got) lock = null })
    if (wanted) lock = got
    else got.release()
  } catch { /* low battery or not supported */ } finally { asking = false }
}
