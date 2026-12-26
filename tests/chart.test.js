import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lineChartSVG, SERIES_COLORS } from '../js/lib/chart.js'

const series = [
  { label: '第1次', points: [{ x: 1, y: 80 }, { x: 2, y: 79 }, { x: 3, y: 78 }] },
  { label: '第2次', points: [{ x: 1, y: 79 }, { x: 2, y: null }, { x: 3, y: 77 }, { x: 4, y: 76, changed: true }] }
]

test('empty input says no data', () => {
  assert.match(lineChartSVG([]), /暂无数据/)
  assert.match(lineChartSVG([{ label: 'a', points: [{ x: 1, y: null }] }]), /暂无数据/)
})

test('draws one polyline per continuous run, breaking at nulls', () => {
  const svg = lineChartSVG(series, { width: 600, height: 300, yLabel: '用时' })
  assert.ok(svg.startsWith('<svg'))
  // series 2: [79] alone (marker only) + [77,76] → 1 line; series 1 → 1 line
  assert.equal((svg.match(/<polyline/g) || []).length, 2)
  assert.ok(!svg.includes('NaN'))
})

test('changed points are hollow and every point carries a tooltip', () => {
  const svg = lineChartSVG(series)
  assert.match(svg, /class="pt changed"/)
  assert.equal((svg.match(/<title>/g) || []).length, 6)
})

test('legend lists every series in fixed colour order', () => {
  const svg = lineChartSVG(series)
  assert.match(svg, /第1次/)
  assert.match(svg, /第2次/)
  assert.ok(svg.indexOf(SERIES_COLORS[0]) < svg.indexOf(SERIES_COLORS[1]))
})

test('a single flat value still produces a finite y range', () => {
  const svg = lineChartSVG([{ label: 'a', points: [{ x: 1, y: 70 }, { x: 2, y: 70 }] }])
  assert.ok(!svg.includes('NaN') && !svg.includes('Infinity'))
})

test('labels are escaped', () => {
  assert.ok(!lineChartSVG([{ label: '<b>', points: [{ x: 1, y: 1 }] }]).includes('<b>'))
})
