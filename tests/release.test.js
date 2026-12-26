// A release bump touches several files; they must agree, or iPads mix old and new modules.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const sw = read('sw.js')
const html = read('index.html')
const RELEASE = sw.match(/const RELEASE = '(\d+)'/)[1]
const precachedJs = [...sw.match(/const PRECACHE = \[([\s\S]*?)\]/)[1].matchAll(/'(\.\/js\/[^']+)'/g)].map((m) => m[1])

test('every version marker matches sw.js RELEASE', () => {
  assert.match(html, new RegExp(`name="app-version" content="${RELEASE}"`))
  for (const [file, src] of [['index.html', html], ['start.html', read('start.html')]]) {
    for (const m of src.matchAll(/\?v=(\d+)/g)) assert.equal(m[1], RELEASE, `${file} has ?v=${m[1]}`)
  }
  assert.match(read('start.html'), new RegExp(`currentVersion>=${RELEASE}\\b`))
  assert.match(read('js/ui/settings.js'), new RegExp(`· v${RELEASE} `))
})

test('the import map pins every JS module to the release, so a new page never loads an old cached module', () => {
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports
  for (const file of precachedJs) assert.equal(map[file], `${file}?v=${RELEASE}`, `${file} missing from import map`)
})
