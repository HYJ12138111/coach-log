const CACHE_VERSION = 'coach-log-v4-track'
const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/lanes.svg',
  './icons/track.svg',
  './icons/lanes-180.png',
  './icons/lanes-512.png',
  './js/ui/visual.js',
  './icons/icon.svg',
  './icons/apple-touch-icon.png',
  './icons/icon-512.png',
  './js/lib/backup.js',
  './js/lib/chart.js',
  './js/lib/ids.js',
  './js/lib/model.js',
  './js/lib/quickgen.js',
  './js/lib/share.js',
  './js/lib/stats.js',
  './js/lib/time.js',
  './js/store/db.js',
  './js/ui/app.js',
  './js/ui/compare.js',
  './js/ui/dom.js',
  './js/ui/library.js',
  './js/ui/strength.js',
  './js/lib/exercises.js',
  './js/lib/pose.js',
  './js/ui/overview.js',
  './js/ui/record.js',
  './js/ui/settings.js'
]

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('coach-log-v') && k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return
  event.respondWith(
    caches.match(req, { cacheName: CACHE_VERSION, ignoreSearch: true }).then((hit) => {
      if (hit) return hit
      return fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
    })
  )
})
