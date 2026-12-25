const RELEASE = '33'
const CACHE_VERSION = 'coach-log-v' + RELEASE + '-navigation'
const NAV_TIMEOUT_MS = 4000
const PRECACHE = [
  './index.html',
  './start.html',
  './run-library.html',
  './run-technique.html',
  './styles.css',
  './guides.css',
  './js/ui/guides.js',
  './js/lib/pacing.js',
  './js/ui/pacing.js',
  './js/ui/courses.js',
  './js/ui/technique.js',
  './js/ui/drill-player.js',
  './js/lib/drills.js',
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
  './js/lib/progress.js',
  './js/lib/time.js',
  './js/store/db.js',
  './js/ui/app.js',
  './js/ui/compare.js',
  './js/ui/move-preview.js',
  './js/lib/splits.js',
  './js/ui/laps.js',
  './js/ui/split-chart.js',
  './js/ui/splits.js',
  './splits.css',
  './js/ui/dom.js',
  './js/ui/library.js',
  './js/ui/strength.js',
  './js/lib/exercises.js',
  './js/lib/catalog.js',
  './js/lib/motion.js',
  './js/lib/coaching.js',
  './js/lib/athlete.js',
  './js/ui/muscles.js',
  './js/lib/pose.js',
  './js/lib/mesh.js',
  './js/lib/rig3d.js',
  './js/lib/model3d.js',
  './js/ui/view3d.js',
  './js/ui/history.js',
  './js/ui/overview.js',
  './js/lib/narrative.js',
  './js/ui/narrative.js',
  './js/lib/sets.js',
  './js/ui/sets.js',
  './js/lib/designer.js',
  './js/lib/plans.js',
  './js/ui/designer.js',
  './designer.css',
  './plan-editor.css',
  './js/lib/plan-edit.js',
  './js/lib/follow.js',
  './js/ui/plan-editor.js',
  './js/ui/drag.js',
  './js/ui/physical.js',
  './js/ui/lesson.js',
  './js/ui/stopwatch.js',
  './field.css',
  './app.css',
  './today.css',
  './live.css',
  './closing.css',
  './library.css',
  './results.css',
  './settings.css',
  './js/lib/readtime.js',
  './js/lib/ask.js',
  './js/lib/people.js',
  './js/lib/keep.js',
  './js/lib/flow.js',
  './js/ui/lane.js',
  './js/ui/plans.js',
  './js/ui/today.js',
  './js/ui/live.js',
  './js/ui/pad.js',
  './js/ui/closing.js',
  './icons/field-track.svg',
  './js/lib/adjust.js',
  './js/ui/adjust.js',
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
    // Activation waits for the install event. Do not hold that event open
    // waiting for a previous worker's in-flight navigation to finish.
    self.skipWaiting()
  })())
})

self.addEventListener('message',event=>{
  if(event.data==='activate-release') event.waitUntil(self.skipWaiting())
  if(event.data==='check-release') event.source?.postMessage({release: RELEASE})
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.clients.claim().then(async () => {
      // Any coach-log cache but this release's is stale; no list to keep up to date.
      const keys = await caches.keys()
      await Promise.all(keys.filter(key=>key.startsWith('coach-log-') && key!==CACHE_VERSION).map(key=>caches.delete(key)))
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
      // Weak signal at the track: give the network a few seconds, then open the offline copy.
      let response
      const abort = new AbortController()
      const timer = setTimeout(() => abort.abort(), NAV_TIMEOUT_MS)
      try {
        response = await fetch(req, {cache:'no-store', signal:abort.signal})
        if (response.ok) return response
      } catch {} finally { clearTimeout(timer) }
      const offline = await cached(assets.has(bare) ? bare : assetURL('./index.html'))
      return offline || response || Response.error()
    })())
    return
  }
  if (!assets.has(bare) || (url.search && url.search !== '?v=' + RELEASE)) return
  event.respondWith(cached(bare).then(hit=>hit || fetch(req)))
})
