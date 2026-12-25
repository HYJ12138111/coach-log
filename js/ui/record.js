import { assignedSession } from './lesson.js'
import { leaveLive, renderLive } from './live.js'
import { renderToday } from './today.js'
import { followPlans } from '../lib/follow.js'
import { currentStudent } from './app.js'

async function open(state, student, templateId) {
  const session = await state.db.activeSession(student.id)
  const template = !session && templateId ? await state.db.get('templates', templateId) : null
  if (!template) return session
  const fresh = assignedSession(followPlans(student, await state.db.getAll('templates')), template, new Date())
  return state.db.begin(fresh)
}

// 今天: the lesson in progress if there is one, else the day's page.
// params: {templateId} starts that plan now, {day} opens the page on that date.
export async function render(container, state, params = {}) {
  leaveLive()
  const student = currentStudent()
  const session = await open(state, student, params.templateId)
  if (!container.isConnected) return
  return session ? renderLive(container, state, student, session) : renderToday(container, state, student)
}
