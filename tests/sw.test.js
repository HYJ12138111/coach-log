import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const EXCLUDE = new Set(['node_modules', 'tests', 'package.json', 'package-lock.json', 'README.md', 'sw.js', 'scripts', '.gitignore'])

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (EXCLUDE.has(name) || name.startsWith('.')) return []
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [relative(root, p).split('\\').join('/')]
  })
}

test('sw.js precaches every shipped file and nothing missing', () => {
  const src = readFileSync(join(root, 'sw.js'), 'utf8')
  const m = src.match(/const PRECACHE = \[([\s\S]*?)\]/)
  assert.ok(m, 'PRECACHE array not found')
  const listed = [...m[1].matchAll(/'\.\/([^']*)'/g)].map((x) => x[1]).filter(Boolean).sort()
  // icons/bend.svg ships but nothing refers to it
  assert.deepEqual(listed, walk(root).filter((f) => f !== 'icons/bend.svg').sort())
  assert.match(src, /const CACHE_VERSION = '/)
})

test('index.html has iOS home-screen meta and registers the service worker', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8')
  assert.match(html, /apple-mobile-web-app-capable/)
  assert.match(html, /apple-touch-icon/)
  assert.match(html, /viewport-fit=cover/)
  assert.match(html, /manifest\.webmanifest/)
  assert.match(html, /\.register\('\.\/sw\.js\?v=/)
})

test('review: install bypasses the HTTP cache so a redeploy never precaches stale files', () => {
  const src = readFileSync(join(root, 'sw.js'), 'utf8')
  assert.match(src, /cache:\s*'reload'/)
})
