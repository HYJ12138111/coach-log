const VERSION = 1
const STORES = ['students', 'templates', 'sessions', 'settings']
const DEFAULT_SETTINGS = { id: 'settings', lastBackupAt: null }

const req = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve()
  tx.onerror = () => reject(tx.error)
  tx.onabort = () => reject(tx.error || new Error('事务中止'))
})

export function openDB(name = 'coach-log') {
  const open = indexedDB.open(name, VERSION)
  open.onupgradeneeded = () => {
    const db = open.result
    for (const s of STORES) if (!db.objectStoreNames.contains(s)) {
      const store = db.createObjectStore(s, { keyPath: 'id' })
      if (s === 'sessions') {
        store.createIndex('byStudent', 'studentId')
        store.createIndex('byStudentTemplate', ['studentId', 'templateId'])
      }
    }
  }
  return req(open).then(wrap)
}

function wrap(idb) {
  const store = (name, mode = 'readonly') => idb.transaction(name, mode).objectStore(name)
  const api = {
    raw: idb,
    close: () => idb.close(),
    async get(name, id) { return (await req(store(name).get(id))) ?? null },
    getAll: (name) => req(store(name).getAll()),
    async put(name, obj) {
      const tx = idb.transaction(name, 'readwrite')
      tx.objectStore(name).put(obj)
      await done(tx)
      return obj
    },
    async delete(name, id) {
      const tx = idb.transaction(name, 'readwrite')
      tx.objectStore(name).delete(id)
      await done(tx)
    },
    sessionsByStudent: (studentId) => req(store('sessions').index('byStudent').getAll(studentId)),
    async activeSession(studentId) {
      const list = await api.sessionsByStudent(studentId)
      const active = list.filter((s) => s.status === 'active').sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
      return active[0] || null
    },
    async getSettings() { return { ...DEFAULT_SETTINGS, ...((await api.get('settings', 'settings')) || {}) } },
    async exportAll() {
      const [students, templates, sessions] = await Promise.all(['students', 'templates', 'sessions'].map(api.getAll))
      return { students, templates, sessions, settings: await api.getSettings() }
    },
    async importAll({ students, templates, sessions, settings }) {
      const tx = idb.transaction(STORES, 'readwrite')
      for (const [name, list] of [['students', students], ['templates', templates], ['sessions', sessions]]) {
        for (const x of list || []) tx.objectStore(name).put(x)
      }
      if (settings) tx.objectStore('settings').put({ ...settings, id: 'settings' })
      await done(tx)
    }
  }
  return api
}

export async function requestPersist() {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage || !navigator.storage.persist) return false
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}
