// Marks of a lesson in progress (stopwatch, rest, digits not yet recorded).
// iPadOS may close the app while the coach films or answers a message; localStorage survives that,
// sessionStorage does not. v32 kept these marks in sessionStorage, so still read them there.
const PREFIX = 'coach-log:'
const stores = () => {
  const list = []
  try { list.push(localStorage) } catch { /* storage blocked */ }
  try { list.push(sessionStorage) } catch { /* storage blocked */ }
  return list
}

export function recall(kind, id) {
  for (const store of stores()) {
    try {
      const value = JSON.parse(store.getItem(PREFIX + kind + ':' + id))
      if (value) return value
    } catch { /* damaged mark */ }
  }
  return null
}

export function remember(kind, id, value) {
  const key = PREFIX + kind + ':' + id
  for (const [i, store] of stores().entries()) {
    try {
      if (value && i === 0) store.setItem(key, JSON.stringify(value))
      else store.removeItem(key)
    } catch { /* full or blocked: the lesson itself is in the database */ }
  }
}

const KINDS = ['rest', 'watch', 'typed']
export const forget = (id) => { for (const kind of KINDS) remember(kind, id, null) }

// Marks of lessons that no longer run would otherwise stay for ever.
export function sweep(activeIds) {
  for (const store of stores()) {
    for (const key of Object.keys(store)) {
      const [, kind, id] = key.match(/^coach-log:(\w+):(.+)$/) || []
      if (KINDS.includes(kind) && !activeIds.includes(id)) store.removeItem(key)
    }
  }
}
