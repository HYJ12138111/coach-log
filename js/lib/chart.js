export const SERIES_COLORS = ['#005a8c', '#ad5117', '#217860', '#70419b', '#a44267', '#176879']
const INK = '#122e40'
const INK2 = '#526475'
const GRID = '#dfe8eb'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const f1 = (n) => Math.round(n * 10) / 10

function niceTicks(min, max, count = 4) {
  const span = max - min
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag
  const ticks = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(f1(v))
  return ticks
}

/**
 * series: [{label, points:[{x, y|null, changed?}]}]
 * opts: {width, height, yLabel, xLabel, xLabels?: string[], format?: (y)=>string}
 */
export function lineChartSVG(series, opts = {}) {
  const { yLabel = '', xLabel = '组', xLabels = null, format = (y) => String(y) } = opts
  const compact = typeof window!=='undefined' && window.innerWidth<=700
  const width = compact?360:(opts.width??640)
  const columns=compact?2:3
  const legendH = series.length > 1 ? 24 * Math.ceil(series.length / columns) : 0
  const height = compact?210+legendH:(opts.height ?? 300) + Math.max(0, legendH - 48)
  const pts = series.flatMap((s) => s.points.filter((p) => p.y != null && Number.isFinite(p.y)))
  const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="${esc(yLabel)}折线图" font-family="inherit" font-size="13">`
  if (!pts.length) {
    return `${head}<text x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="${INK2}">暂无数据</text></svg>`
  }
  const m = { l: compact?70:80, r: 28, t: 16, b: 36 + legendH }
  const pw = width - m.l - m.r
  const ph = height - m.t - m.b
  let lo = Math.min(...pts.map((p) => p.y))
  let hi = Math.max(...pts.map((p) => p.y))
  const pad = (hi - lo) * 0.05 || Math.max(1, Math.abs(hi) * 0.05)
  lo -= pad
  hi += pad
  const xs = series.flatMap((s) => s.points.map((p) => p.x))
  const xMin = Math.min(...xs)
  const xMax = Math.max(...xs)
  const sx = (x) => m.l + (xMax === xMin ? pw / 2 : ((x - xMin) / (xMax - xMin)) * pw)
  const sy = (y) => m.t + (1 - (y - lo) / (hi - lo)) * ph
  const out = [head]

  for (const t of niceTicks(lo, hi)) {
    const y = f1(sy(t))
    out.push(`<line x1="${m.l}" x2="${width - m.r}" y1="${y}" y2="${y}" stroke="${GRID}" stroke-width="1"/>`)
    out.push(`<text x="${m.l - 8}" y="${y + 4}" text-anchor="end" fill="${INK2}">${esc(format(t))}</text>`)
  }
  const stride = Math.max(1, Math.ceil((xMax - xMin + 1) * (xLabels ? 60 : 28) / pw))
  for (let x = xMin; x <= xMax; x++) {
    if (x !== xMax && ((x - xMin) % stride || xMax - x < stride)) continue
    const label = xLabels ? xLabels[x - xMin] ?? x : x
    out.push(`<text x="${f1(sx(x))}" y="${height - legendH - 14}" text-anchor="middle" fill="${INK2}">${esc(label)}</text>`)
  }
  if (yLabel) out.push(`<text x="12" y="${m.t + ph / 2}" transform="rotate(-90 12 ${m.t + ph / 2})" text-anchor="middle" fill="${INK2}">${esc(yLabel)}</text>`)

  series.forEach((s, i) => {
    const color = SERIES_COLORS[i % SERIES_COLORS.length]
    let run = []
    const flush = () => {
      if (run.length > 1) out.push(`<polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${run.join(' ')}"/>`)
      run = []
    }
    for (const p of s.points) {
      if (p.y == null || !Number.isFinite(p.y)) { flush(); continue }
      run.push(`${f1(sx(p.x))},${f1(sy(p.y))}`)
    }
    flush()
    for (const p of s.points) {
      if (p.y == null || !Number.isFinite(p.y)) continue
      const cls = p.changed ? 'pt changed' : 'pt'
      const fill = p.changed ? '#fff' : color
      const xl = xLabels ? xLabels[p.x - xMin] ?? p.x : `第${p.x}${xLabel}`
      out.push(`<circle class="${cls}" cx="${f1(sx(p.x))}" cy="${f1(sy(p.y))}" r="5" fill="${fill}" stroke="${p.changed ? color : '#fff'}" stroke-width="2"><title>${esc(s.label)} · ${esc(xl)}：${esc(format(p.y))}${p.changed ? '（有改动）' : ''}</title></circle>`)
    }
  })

  if (series.length > 1) {
    series.forEach((s, i) => {
      const col = i % columns
      const row = Math.floor(i / columns)
      const x = (compact?15:m.l) + col * Math.min(200, (compact?width:pw) / columns)
      const y = height - legendH + row * 24 + 8
      out.push(`<rect x="${x}" y="${y - 9}" width="14" height="4" rx="2" fill="${SERIES_COLORS[i % SERIES_COLORS.length]}"/>`)
      out.push(`<text x="${x + 20}" y="${y - 3}" fill="${INK}">${esc(s.label)}</text>`)
    })
  }
  out.push('</svg>')
  return out.join('')
}
