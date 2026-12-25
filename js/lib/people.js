// One fixed colour per student, by the order they were added. An archived student keeps
// the place, so nobody's colour changes when someone leaves.
export const colors = [
  { main: '#135cca', soft: '#e6f0ff' },
  { main: '#0b7368', soft: '#e2f6f3' },
  { main: '#7443bd', soft: '#f2ebff' },
  { main: '#a84a06', soft: '#fff0e2' },
  { main: '#b02a6b', soft: '#ffebf4' },
  { main: '#4a6a14', soft: '#eff6e0' }
]

export function tone(id, students) {
  const order = [...students].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))
  return Math.max(0, order.findIndex((s) => s.id === id)) % colors.length
}
