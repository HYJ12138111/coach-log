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

export function mergeBackup(local, incoming) {
  let added = 0, updated = 0, skipped = 0
  const merged = {}
  for (const key of COLLECTIONS) {
    const map = new Map((local[key] || []).map((x) => [x.id, x]))
    for (const item of incoming[key] || []) {
      if (!item || !item.id) continue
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
  const rows = [['日期', '学生', '计划', '第几组', '内容', '距离m', '休息s', '用时s', '即刻心率', '休息末心率', '改动', 'RPE', '状态星级', '本课备注']]
  const sorted = [...sessions].sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1))
  for (const s of sorted) {
    s.reps.forEach((r, i) => {
      rows.push([s.date, sName.get(s.studentId) ?? '', tName.get(s.templateId) ?? '', i + 1, r.label, r.distanceM, r.restSec,
        r.change === 'removed' ? null : r.timeSec, r.hrEnd, r.hrRecover, CHANGE_TEXT[r.change] ?? '', s.rpe, s.stars, s.note])
    })
  }
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

export function backupFileName(now, ext = 'json') {
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  return `coach-log-backup-${localDate(now).replace(/-/g, '')}-${hh}${mm}.${ext}`
}
