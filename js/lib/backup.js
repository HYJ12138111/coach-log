import { actualTimes } from './stats.js'
import { localDate } from './time.js'

export const BACKUP_VERSION = 1
const COLLECTIONS = ['students', 'templates', 'sessions']

export function buildBackup({ students, templates, sessions, settings }, now) {
  return { app: 'coach-log', version: BACKUP_VERSION, exportedAt: now.toISOString(), students, templates, sessions, settings }
}

export function validateBackup(obj) {
  if (!obj || obj.app !== 'coach-log' || !COLLECTIONS.every((k) => Array.isArray(obj[k]))) {
    throw new Error('不是本应用的备份文件')
  }
  if (Number(obj.version) > BACKUP_VERSION) throw new Error('备份版本过新，请先更新本应用')
}

// A backup file can be edited by hand: numeric fields must stay numbers before they reach the page.
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const cleanPlanRep = ({setNo,...r}) => ({
  ...r, distanceM: num(r.distanceM), restSec: num(r.restSec) ?? 0,
  ...(Number.isSafeInteger(setNo)&&setNo>0?{setNo}:{})
})
const reps = (list, fn) => (Array.isArray(list) ? list.filter((r) => r && typeof r === 'object').map(fn) : [])
const CLEAN = {
  students: (x) => x,
  templates: (t) => ({ ...t, reps: reps(t.reps, cleanPlanRep) }),
  sessions: (s) => ({
    ...s,
    elapsedSec: num(s.elapsedSec),
    rpe: num(s.rpe),
    stars: num(s.stars),
    reps: reps(s.reps, (r) => ({
      ...cleanPlanRep(r),
      origin: num(r.origin),
      timeSec: num(r.timeSec),
      actualRestSec: num(r.actualRestSec),
      hrEnd: num(r.hrEnd),
      hrRecover: num(r.hrRecover),
      original: r.original && typeof r.original === 'object' ? cleanPlanRep(r.original) : null
    }))
  })
}

export function mergeBackup(local, incoming) {
  let added = 0, updated = 0, skipped = 0
  const merged = {}
  for (const key of COLLECTIONS) {
    const map = new Map((local[key] || []).map((x) => [x.id, x]))
    for (const raw of incoming[key] || []) {
      if (!raw || typeof raw !== 'object' || !raw.id) continue
      const item = CLEAN[key](raw)
      const mine = map.get(item.id)
      if (!mine) { map.set(item.id, item); added++ }
      else if ((item.updatedAt || '') > (mine.updatedAt || '')) { map.set(item.id, item); updated++ }
      else skipped++
    }
    merged[key] = [...map.values()]
  }
  const a = local.settings?.lastBackupAt || null
  const b = incoming.settings?.lastBackupAt || null
  merged.settings = { ...(local.settings || {}), id: 'settings', lastBackupAt: a && b ? (a > b ? a : b) : a || b }
  return { merged, added, updated, skipped }
}

function cell(v) {
  if (v == null) return ''
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const CHANGE_TEXT = { added: '新增', removed: '删除', modified: '修改' }

export function sessionsToCSV(sessions, students, templates) {
  const sName = new Map(students.map((x) => [x.id, x.name]))
  const tName = new Map(templates.map((x) => [x.id, x.name]))
  const sets=sessions.some(s=>s.status!=='deleted'&&s.reps.some(r=>r.setNo))
  const rows = [['日期', '学生', '计划', '第几组', '内容', '距离m', '计划休息s', '用时s', '实际间歇s', '整课用时s', '即刻心率', '休息末心率', '改动', 'RPE', '状态星级', '本课备注',...(sets?['大组']:[])]]
  const sorted = sessions.filter((s) => s.status !== 'deleted').sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
  for (const s of sorted) {
    const last = s.reps.filter(r=>r.change!=='removed').at(-1)
    const {elapsed} = actualTimes(s)
    s.reps.forEach((r, i) => {
      rows.push([s.date, sName.get(s.studentId) ?? '', tName.get(s.templateId) ?? '', i + 1, r.label, r.distanceM, r.restSec,
        r.change === 'removed' ? null : r.timeSec, r.change==='removed'||r===last?null:r.actualRestSec, elapsed, r.hrEnd, r.hrRecover, CHANGE_TEXT[r.change] ?? '', s.rpe, s.stars, s.note,...(sets?[r.setNo]:[])])
    })
  }
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export function backupFileName(now, ext = 'json') {
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  return `coach-log-backup-${localDate(now).replace(/-/g, '')}-${hh}${mm}.${ext}`
}
