import { test } from 'node:test'
import assert from 'node:assert/strict'
import { colors, tone } from '../js/lib/people.js'

const students = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id, i) => ({ id, createdAt: '2026-01-0' + (i + 1), archived: false }))

test('every student has a fixed colour that does not move when someone is archived', () => {
  const before = tone('c', students)
  const after = tone('c', students.map((s) => s.id === 'a' ? { ...s, archived: true } : s))
  assert.equal(before, after)
  assert.equal(tone('c', [...students].reverse()), before)
  assert.equal(new Set(students.slice(0, colors.length).map((s) => tone(s.id, students))).size, colors.length)
  assert.equal(tone('nobody', students), 0)
})

test('white text on every colour is readable', () => {
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  for (const c of colors) {
    assert.ok(1.05 / (lum(c.main) + 0.05) >= 4.5, c.main)
    assert.ok((lum(c.soft) + 0.05) / (lum(c.main) + 0.05) >= 4.5, c.main + ' on ' + c.soft)
  }
})
