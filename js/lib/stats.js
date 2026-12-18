import { listChanges } from './model.js'

const round1 = (n) => Math.round(n * 10) / 10
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const r1 = (n) => (n == null ? null : round1(n))

// only reps exactly as planned: added (多跑), modified and removed reps are not comparable
const comparable = (r) => r.kind === 'timed' && r.change == null && r.origin != null && r.timeSec != null

export function actualTimes(session) {
  const reps = session.reps.filter(r => r.change !== 'removed')
  const gaps = reps.slice(0, -1).map(r => r.actualRestSec).filter(Number.isFinite)
  const complete = reps.length > 0 && reps.every(r => Number.isFinite(r.timeSec)) && gaps.length === reps.length - 1
  const sum = xs => xs.reduce((a, b) => a + b, 0)
  const calculated = complete ? Math.round((sum(reps.map(r=>r.timeSec))+sum(gaps))*100)/100 : null
  return {
    elapsed: session.elapsedSec ?? calculated,
    manual: session.elapsedSec != null,
    restAvg: gaps.length ? Math.round(mean(gaps)*100)/100 : null,
    restCount: gaps.length,
    gapCount: Math.max(0, reps.length-1)
  }
}

export function sessionStats(session) {
  const reps = session.reps.filter(comparable)
  const times = reps.map((r) => r.timeSec)
  const half = Math.floor(times.length / 2)
  const sameDistance = reps.length >= 2 && reps[0].distanceM > 0 && reps.every(r => r.distanceM === reps[0].distanceM)
  const hr = reps.filter((r) => r.hrEnd != null).map((r) => r.hrEnd)
  const rec = reps.filter((r) => r.hrEnd != null && r.hrRecover != null).map((r) => r.hrEnd - r.hrRecover)
  return {
    count: times.length,
    actual: actualTimes(session),
    avg: times.length ? Math.round(mean(times) * 100) / 100 : null,
    best: times.length ? Math.min(...times) : null,
    worst: times.length ? Math.max(...times) : null,
    fade: sameDistance ? Math.round((mean(times.slice(-half)) - mean(times.slice(0, half))) * 100) / 100 : null,
    avgHrEnd: r1(mean(hr)),
    avgRecovery: r1(mean(rec))
  }
}

// sessions: sessionsFor() output (one student, one template, ascending)
export function compareData(sessions, { limit = 6 } = {}) {
  const start = Number.isFinite(limit) ? Math.max(0, sessions.length - limit) : 0
  const picked = sessions.slice(start)
  const width = Math.max(0, ...picked.flatMap((s) => s.reps.filter((r) => r.origin != null).map((r) => r.origin + 1)))
  const rows = picked.map((s, i) => ({
    sessionId: s.id,
    number: start + i + 1,
    date: s.date,
    rpe: s.rpe,
    stars: s.stars,
    stats: sessionStats(s),
    changes: listChanges(s)
  }))
  const series = picked.map((s, i) => {
    const points = Array.from({ length: width }, (_, k) => ({ x: k + 1, y: null, changed: false }))
    for (const r of s.reps) {
      if (r.origin == null) continue
      const p = points[r.origin]
      p.changed = r.change === 'modified' || r.change === 'removed'
      p.y = r.change === 'removed' || r.kind !== 'timed' ? null : r.timeSec
    }
    return { sessionId: s.id, label: `第${rows[i].number}次 ${s.date.slice(5)}`, points }
  })
  return { rows, series }
}
