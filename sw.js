const RELEASE = '9'
const CACHE_VERSION = 'coach-log-v' + RELEASE + '-navigation'
const PRECACHE = [
  './index.html',
  './start.html',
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
  './js/lib/catalog.js',
  './js/lib/motion.js',
  './js/lib/pose.js',
  './js/ui/overview.js',
  './js/ui/record.js',
  './js/ui/settings.js'
]

const base = self.registration.scope
const assetURL = file => new URL(file, base).href
const assets = new Set(PRECACHE.map(assetURL))

self.addEventListener('install', event => {
  // Fill a new release before switching. An incomplete download keeps the prior worker active.
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION)
    await cache.addAll([...assets].map(url => new Request(url + '?v=' + RELEASE, {cache:'reload'})))
    await self.skipWaiting()
  })())
})

self.addEventListener('message',event=>{
  if(event.data==='activate-release') event.waitUntil(self.skipWaiting())
  if(event.data==='check-release') event.source?.postMessage({release: RELEASE})
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.clients.claim().then(async () => {
      const previous = ['coach-log-v1','coach-log-v2-strength','coach-log-v3-endurance','coach-log-v4-track','coach-log-v5-navigation','coach-log-v6-navigation','coach-log-v7-navigation','coach-log-v8-navigation']
      const keys = await caches.keys()
      await Promise.all(keys.filter(key=>previous.includes(key)).map(key=>caches.delete(key)))
    })
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return
  const url = new URL(req.url)
  const bare = url.origin + url.pathname
  const cached = file => caches.match(file + '?v=' + RELEASE, {cacheName:CACHE_VERSION})
  if (req.mode === 'navigate') {
    // Always check the live document, including when a link was pasted into an installed app.
    event.respondWith((async () => {
      let response
      try {
        response = await fetch(req, {cache:'no-store'})
        if (response.ok) return response
      } catch {}
      const offline = await cached(assetURL('./index.html'))
      return offline || response || Response.error()
    })())
    return
  }
  if (!assets.has(bare) || (url.search && url.search !== '?v=' + RELEASE)) return
  event.respondWith(cached(bare).then(hit=>hit || fetch(req)))
})
