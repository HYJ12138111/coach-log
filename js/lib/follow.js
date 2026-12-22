import { cleanRep } from './model.js'

// Editing a practised plan saves a new version under a new id. Favourites and
// scheduled lessons keep pointing at the old id, so read them through here.
export function latestPlan(id, all) {
  const byId = new Map(all.map((t) => [t.id, t])), seen = new Set()
  let t = byId.get(id)
  while (t?.archived && t.supersededBy && !seen.has(t.id)) {
    seen.add(t.id)
    t = byId.get(t.supersededBy)
  }
  return t && !t.archived ? t.id : id
}

// A lesson adjusted by hand keeps its own work. Only its links to the plan's reps are renewed.
function relink(rows, reps) {
  const same = (a, b) => a.label === b.label && a.distanceM === b.distanceM && a.kind === b.kind && a.exerciseType === b.exerciseType
  const free = new Set(reps.keys())
  const next = rows.filter((r) => r?.label && !r.skip).map((r) => {
    const origin = [...free].find((i) => same(reps[i], cleanRep(r))) ?? null
    free.delete(origin)
    return { ...r, origin }
  })
  for (const i of free) next.splice(next.findIndex((r) => r.origin === i - 1) + 1 || (i ? next.length : 0), 0, { ...cleanRep(reps[i]), origin: i, skip: true })
  return next
}

export function followPlans(student, all) {
  if (!student?.lessons) return student
  const lessons = Object.fromEntries(Object.entries(student.lessons).map(([date, plan]) => {
    const id = latestPlan(plan?.id, all)
    if (!plan || id === plan.id) return [date, plan]
    return [date, { ...plan, id, ...(Array.isArray(plan.rows) ? { rows: relink(plan.rows, all.find((t) => t.id === id).reps) } : {}) }]
  }))
  return { ...student, lessons }
}
