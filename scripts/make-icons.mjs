// One-off: render icons/icon.svg to PNGs. Run: node scripts/make-icons.mjs
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const dir = fileURLToPath(new URL('../icons/', import.meta.url))
const svg = readFileSync(dir + 'icon.svg', 'utf8')
const browser = await chromium.launch()
for (const [size, name] of [[180, 'apple-touch-icon.png'], [512, 'icon-512.png']]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
  await page.screenshot({ path: dir + name })
  await page.close()
}
await browser.close()
