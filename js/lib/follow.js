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

// How a plan went before, newest first. A plan edited after it was practised starts a new version,
// so `old` holds the lessons of its earlier versions as long as the new one has none.
// Cards ask this for every plan at every keystroke: group the lessons once per page.
const grouped = new WeakMap()
export function lastTimes(id, mine, all) {
  let index = grouped.get(mine)
  if (index?.all !== all) {
    index = { all, own: new Map(), old: new Map() }
    const newest = new Map(), add = (map, key, s) => map.has(key) ? map.get(key).push(s) : map.set(key, [s])
    for (const s of mine.filter((x) => x.status === 'done').sort((a, b) => b.startedAt.localeCompare(a.startedAt))) {
      if (!newest.has(s.templateId)) newest.set(s.templateId, latestPlan(s.templateId, all))
      add(index.own, s.templateId, s)
      if (newest.get(s.templateId) !== s.templateId) add(index.old, newest.get(s.templateId), s)
    }
    grouped.set(mine, index)
  }
  const own = index.own.get(id) || []
  return { own, old: own.length ? [] : index.old.get(id) || [] }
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
