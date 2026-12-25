export const SERIES_COLORS = ['#005a8c', '#ad5117', '#217860', '#70419b', '#a44267', '#176879']
// One line speaks and the rest are its background, so width and dots tell them apart as well as colour.
export const ROLES = {
  past: { color: '#b7cae7', width: 1.6, dot: 0 },
  last: { color: '#6b7686', width: 2.2, dot: 3.4 },
  day: { color: '#8fb0dd', width: 2.2, dot: 4 },
  now: { color: '#135cca', width: 3.2, dot: 5 }
}
const INK = '#112749'
const INK2 = '#526783'
const GRID = '#dfe8f5'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const f1 = (n) => Math.round(n * 10) / 10
// Chinese characters are about twice as wide as digits.
const textWidth = (s) => [...String(s)].reduce((n, c) => n + (c > '~' ? 13 : 7.4), 0)

const TIME_STEPS = [.1, .2, .5, 1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600]
function tickStep(span, time) {
  if (time) return TIME_STEPS.find((s) => span / s <= 4) || Math.ceil(span / 4 / 3600) * 3600
  const mag = 10 ** Math.floor(Math.log10(span / 4))
  return [1, 2, 5, 10].map((m) => m * mag).find((s) => span / s <= 4)
}

/**
 * series: [{label, role?, points:[{x, y|null, changed?, role?}]}], x counts from 1. The last one is drawn on top.
 * opts: {width, height, yLabel, xLabel, xLabels?: string[], format?: (y)=>string, domain?: [min, max],
 *        time?: a shorter time is better and goes up, ends?: words at the top and bottom of the axis,
 *        bands?: [{from, to, label}] under the numbers, pick?: x of the place being read}
 * The svg carries data-x0 and data-dx, so that a finger anywhere on it finds the nearest place.
 */
export function lineChartSVG(series, opts = {}) {
  const { width = 640, height: asked = 300, yLabel = '', xLabels = null, xLabel = xLabels ? '' : '组', format = String, domain, time = false, ends = [], bands = [], pick } = opts
  const legend = series.length > 1 && series.every((s) => !s.role)
  const columns = width < 420 ? 2 : 3
  const legendH = legend ? 24 * Math.ceil(series.length / columns) : 0
  const height = asked + Math.max(0, legendH - 48)
  const drawn = (p) => p.y != null && Number.isFinite(p.y)
  const ys = series.flatMap((s) => s.points.filter(drawn).map((p) => p.y))
  const head = (more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="${esc(yLabel)}折线图" font-family="inherit" font-size="13"${more}>`
  if (!ys.length) return `${head()}<text x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="${INK2}">暂无数据</text></svg>`

  let [lo, hi] = domain || [Math.min(...ys), Math.max(...ys)]
  // Without a floor under the range, a tenth of a second would look like a cliff.
  const more = domain ? 0 : Math.max(0, (time ? hi * .04 : Math.max(1, Math.abs(hi) * .05)) - (hi - lo)) / 2
  const step = tickStep(hi - lo + more * 2, time)
  if (!domain) [lo, hi] = [Math.floor((lo - more) / step) * step, Math.ceil((hi + more) / step) * step]
  if (time) lo = Math.max(0, lo)
  const ticks = []
  for (let i = Math.ceil(lo / step - 1e-6); i * step <= hi + 1e-6; i++) ticks.push(Math.round(i * step * 100) / 100)

  const xs = series.flatMap((s) => s.points.map((p) => p.x))
  const xMin = Math.min(...xs), xMax = Math.max(...xs), count = xMax - xMin + 1
  const left = Math.ceil(Math.max(28, ...[...ticks.map(format), ...ends].map(textWidth))) + 14 + (xLabels && ends.length ? Math.ceil(textWidth(xLabels[0] ?? '') / 2) + 2 : 0)
  const right = xLabel ? 26 : 30, top = ends.length ? 30 : 16
  const bottom = 30 + (bands.length ? 20 : 0) + legendH
  const pw = width - left - right, ph = height - top - bottom
  const dx = count > 1 ? pw / (count - 1) : 0
  const x0 = count > 1 ? left : left + pw / 2
  const X = (x) => f1(x0 + (x - xMin) * dx)
  const Y = (y) => f1(top + (time ? y - lo : hi - y) / (hi - lo) * ph)
  const axis = height - bottom + 21
  const out = [head(` data-x0="${f1(x0)}" data-dx="${f1(dx)}"`)]

  for (const t of ticks) {
    out.push(`<line x1="${left}" x2="${width - right}" y1="${Y(t)}" y2="${Y(t)}" stroke="${GRID}" stroke-width="1"/>`)
    out.push(`<text x="${left - 9}" y="${Y(t) + 4.5}" text-anchor="end" fill="${INK2}">${esc(format(t))}</text>`)
  }
  ends.forEach((word, i) => out.push(`<text x="${left - 9}" y="${i ? axis : 13}" text-anchor="end" fill="${INK}" font-weight="700">${esc(word)}</text>`))
  bands.forEach((b, i) => {
    if (i) out.push(`<line x1="${f1(X(b.from) - dx / 2)}" x2="${f1(X(b.from) - dx / 2)}" y1="${top}" y2="${height - legendH - 4}" stroke="#c4d5ee" stroke-width="1"/>`)
    if ((b.to - b.from + 1) * (dx || pw) >= textWidth(b.label) + 6)
      out.push(`<text x="${f1((X(b.from) + X(b.to)) / 2)}" y="${axis + 20}" text-anchor="middle" fill="${INK2}">${esc(b.label)}</text>`)
  })
  const names = (x) => xLabels ? xLabels[x - xMin] ?? x : x
  const room = Math.max(...Array.from({ length: count }, (_, i) => textWidth(names(xMin + i)))) + 11
  const stride = Math.max(1, Math.ceil(room / (dx || room)))
  for (let x = xMin; x <= xMax; x++) {
    if (x !== xMax && ((x - xMin) % stride || xMax - x < stride)) continue
    out.push(`<text x="${X(x)}" y="${axis}" text-anchor="middle" fill="${INK2}">${esc(names(x))}</text>`)
  }
  if (xLabel) out.push(`<text x="${width - 2}" y="${axis}" text-anchor="end" fill="${INK2}">${esc(xLabel)}</text>`)
  if (yLabel && !ends.length) out.push(`<text x="12" y="${top + ph / 2}" transform="rotate(-90 12 ${top + ph / 2})" text-anchor="middle" fill="${INK2}">${esc(yLabel)}</text>`)
  if (pick != null) out.push(`<line x1="${X(pick)}" x2="${X(pick)}" y1="${top - 8}" y2="${top + ph + 6}" stroke="#7ba6e4" stroke-width="1.5"/>`)

  series.forEach((s, i) => {
    const look = ROLES[s.role] || { color: SERIES_COLORS[i % SERIES_COLORS.length], width: 2, dot: 5 }
    const runs = [[]]
    for (const p of s.points) drawn(p) ? runs.at(-1).push(p) : runs.push([])
    for (const run of runs) {
      if (run.length > 1) out.push(`<polyline fill="none" stroke="${look.color}" stroke-width="${look.width}" stroke-linejoin="round" stroke-linecap="round" points="${run.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')}"/>`)
      for (const p of run) {
        const own = ROLES[p.role] || look
        // A rep with nothing timed on either side has no line to be seen by.
        const size = own.dot || (run.length === 1 ? 2.5 : 0)
        if (!size) continue
        const r = f1(Math.min(size, Math.max(2.4, (dx || 40) / 3.4)) + (p.x === pick ? 2 : 0))
        out.push(`<circle class="${p.changed ? 'pt changed' : 'pt'}" cx="${X(p.x)}" cy="${Y(p.y)}" r="${r}" fill="${p.changed ? '#fff' : own.color}" stroke="${p.changed ? own.color : '#fff'}" stroke-width="${dx && dx < 14 ? 1 : 2}"><title>${esc(s.label)} · ${esc(xLabel ? `第${names(p.x)}${xLabel}` : names(p.x))}：${esc(format(p.y))}${p.changed ? '（有改动）' : ''}</title></circle>`)
      }
    }
  })

  if (legend) series.forEach((s, i) => {
    const x = left + (i % columns) * Math.min(200, pw / columns), y = height - legendH + Math.floor(i / columns) * 24 + 8
    out.push(`<rect x="${f1(x)}" y="${y - 9}" width="14" height="4" rx="2" fill="${SERIES_COLORS[i % SERIES_COLORS.length]}"/><text x="${f1(x + 20)}" y="${y - 3}" fill="${INK}">${esc(s.label)}</text>`)
  })
  out.push('</svg>')
  return out.join('')
}
