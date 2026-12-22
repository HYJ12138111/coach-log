import { newId } from './ids.js'
import { localDate } from './time.js'

const REP_FIELDS = ['label', 'distanceM', 'restSec', 'kind', 'setNo']
const iso = (now) => now.toISOString()

export function cleanRep(rep) {
  return {
    label: String(rep.label ?? '').trim(),
    distanceM: rep.distanceM == null || rep.distanceM === '' ? null : Number(rep.distanceM),
    ...(Number.isSafeInteger(rep.setNo)&&rep.setNo>0?{setNo:rep.setNo}:{}),
    ...(['身体练习','力量训练'].includes(rep.exerciseType)?{exerciseType:rep.exerciseType}:{}),
    restSec: Number(rep.restSec) || 0,
    kind: rep.kind === 'check' ? 'check' : 'timed'
  }
}

const sameRep = (a, b) => REP_FIELDS.every((k) => a[k] === b[k])

function requireName(name) {
  const n = String(name ?? '').trim()
  if (!n) throw new Error('名称不能为空')
  return n
}

export function createStudent(name, now) {
  return { id: newId(), name: requireName(name), note: '', archived: false, createdAt: iso(now), updatedAt: iso(now) }
}

export function createTemplate(name, reps, now) {
  return { id: newId(), name: requireName(name), reps: reps.map(cleanRep), archived: false, createdAt: iso(now), updatedAt: iso(now) }
}

function sessionRep(rep, origin, change) {
  const base = cleanRep(rep)
  return {
    ...base,
    origin,
    change,
    original: origin === null ? null : { ...base },
    timeSec: null, actualRestSec: null, hrEnd: null, hrRecover: null, done: false, note: ''
  }
}

export function startSession({ student, template, now }) {
  return {
    id: newId(),
    studentId: student.id,
    templateId: template ? template.id : null,
    date: localDate(now),
    startedAt: iso(now),
    status: 'active',
    reps: template ? template.reps.map((r, i) => sessionRep(r, i, null)) : [],
    rpe: null, stars: null, note: '',
    createdAt: iso(now), updatedAt: iso(now)
  }
}

function withReps(session, reps, now) {
  return { ...session, reps, updatedAt: iso(now) }
}

function mapRep(session, index, fn, now) {
  if (!session.reps[index]) throw new Error(`没有第${index + 1}组`)
  return withReps(session, session.reps.map((r, i) => (i === index ? fn({ ...r }) : r)), now)
}

export function updateRepResult(session, index, patch, now) {
  return mapRep(session, index, (r) => {
    for (const k of ['timeSec', 'actualRestSec', 'hrEnd', 'hrRecover', 'done', 'note', 'laps']) if (k in patch) r[k] = patch[k]
    if ('timeSec' in patch && patch.timeSec != null) r.done = true
    return r
  }, now)
}

function recomputeChange(r) {
  if (r.origin === null) return 'added'
  return sameRep(r, r.original) ? null : 'modified'
}

export function editRep(session, index, patch, now) {
  return mapRep(session, index, (r) => {
    const next = cleanRep({ ...r, ...patch })
    Object.assign(r, next)
    if (r.change !== 'removed') r.change = recomputeChange(r)
    return r
  }, now)
}

export function addRep(session, rep, atIndex, now) {
  const reps = session.reps.slice()
  reps.splice(Math.max(0, Math.min(atIndex, reps.length)), 0, sessionRep(rep, null, 'added'))
  return withReps(session, reps, now)
}

export function removeRep(session, index, now) {
  const r = session.reps[index]
  if (!r) throw new Error(`没有第${index + 1}组`)
  if (r.origin === null) return withReps(session, session.reps.filter((_, i) => i !== index), now)
  return mapRep(session, index, (x) => ({ ...x, change: 'removed' }), now)
}

export function restoreRep(session, index, now) {
  return mapRep(session, index, (r) => ({ ...r, change: recomputeChange(r) }), now)
}

export function listChanges(session) {
  const out = []
  for (const r of session.reps) {
    if (r.change === 'added') out.push(`加1组：${r.label}`)
    else if (r.change === 'removed') out.push(`少跑1组：第${r.origin + 1}组 ${r.original.label}`)
    else if (r.change === 'modified') {
      const o = r.original
      const n = `第${r.origin + 1}组`
      if (o.label !== r.label || o.distanceM !== r.distanceM) out.push(`${n} ${o.label}→${r.label}`)
      if (o.restSec !== r.restSec) out.push(`${n} 休息${o.restSec}s→${r.restSec}s`)
      if (o.kind !== r.kind) out.push(`${n} 改为${r.kind === 'check' ? '只记完成' : '计时'}`)
    }
  }
  return out
}

export function finishSession(session, { rpe = null, stars = null, note = '' } = {}, now) {
  return { ...session, rpe, stars, note: String(note ?? ''), status: 'done', updatedAt: iso(now) }
}

export function saveAsNewTemplate(session, name, now) {
  const kept = session.reps.filter((r) => r.change !== 'removed')
  const template = createTemplate(name, kept, now)
  const reps = kept.map((r, i) => ({ ...r, origin: i, change: null, original: cleanRep(r) }))
  return { template, session: { ...session, templateId: template.id, reps, updatedAt: iso(now) } }
}

export function sessionsFor(sessions, studentId, templateId) {
  return sessions
    .filter((s) => s.status === 'done' && s.studentId === studentId && s.templateId === templateId)
    .sort((a, b) => (a.startedAt < b.startedAt ? -1 : a.startedAt > b.startedAt ? 1 : 0))
}

export function sessionNumber(sessions, session) {
  return sessionsFor(sessions, session.studentId, session.templateId)
    .filter((s) => s.id !== session.id && s.startedAt < session.startedAt).length + 1
}
