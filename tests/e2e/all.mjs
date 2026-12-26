// Every browser suite at once: node tests/e2e/all.mjs   (add a name to run only matching ones)
import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const suites = readdirSync(here).filter((f) => f.endsWith('.mjs') && !['kit.mjs', 'all.mjs', 'upgrade.mjs'].includes(f))
const wanted = suites.filter((f) => !process.argv[2] || f.includes(process.argv[2]))
const results = await Promise.all(wanted.map((file) => new Promise((done) => {
  const child = spawn(process.execPath, [here + file])
  let out = ''
  child.stdout.on('data', (d) => { out += d })
  child.stderr.on('data', (d) => { out += d })
  child.on('close', (code) => done({ name: file, code, out }))
})))
for (const { name, code, out } of results) {
  console.log(`${code ? 'FAIL' : 'pass'}  ${name}  ${(out.match(/^ok - /gm) || []).length} steps`)
  if (code) console.log(out.split('\n').filter((l) => !l.startsWith('ok - ')).slice(0, 40).join('\n'))
}
process.exit(results.some((r) => r.code) ? 1 : 0)
