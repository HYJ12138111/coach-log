import { esc } from './dom.js'
import { readable } from '../lib/time.js'

// A lesson drawn as one lane: a block per rep (wider means longer), a gap for the rest.
const EASY = /^(热身|放松|恢复|慢跑|准备活动|整理)/

function effort(r) {
  if (r.timeSec) return r.timeSec
  if (r.distanceM) return r.distanceM / 4
  const [, h, m, s] = String(r.label).match(/(\d+):(\d\d):(\d\d)/) || []
  if (h) return h * 3600 + m * 60 + +s
  const min = String(r.label).match(/(\d+(?:\.\d+)?)\s*(?:分|min)/), sec = String(r.label).match(/(\d+)\s*秒/)
  return min || sec ? Number(min?.[1] || 0) * 60 + Number(sec?.[1] || 0) : 45
}

const GAPS = 90 // pixels all rests may take together, so that the reps stay visible on a card

export function parts(reps) {
  const rows = reps.map((r, i) => ({ r, i })).filter(({ r }) => r.change !== 'removed')
  const gap = (r, n) => n === rows.length - 1 ? 0 : Math.min(14, Math.max(2, Math.round(Math.sqrt(Math.max(0, r.restSec || 0)) * 0.8)))
  const shrink = Math.min(1, GAPS / rows.reduce((sum, { r }, n) => sum + gap(r, n), 1))
  return rows.map(({ r, i }, n) => ({
    index: i,
    // Square roots keep a short sprint visible beside a long run.
    size: Math.round(Math.sqrt(Math.min(7200, Math.max(6, effort(r)))) * 10) / 10,
    gap: Math.round(gap(r, n) * shrink * 10) / 10,
    kind: r.exerciseType || (!r.distanceM && !EASY.test(r.label) && !/\d+:\d\d:\d\d|分|自由/.test(r.label)) ? 'body' : EASY.test(r.label) || !r.distanceM ? 'easy' : 'run',
    done: !!r.done
  }))
}

export function lane(reps, { current = -1, progress = false } = {}) {
  const all = parts(reps)
  if (!all.length) return ''
  // Beyond 120 blocks they are thinner than a pixel; draw every n-th one.
  const step = Math.ceil(all.length / 120)
  const shown = all.filter((p, i) => i % step === 0 || p.index === current).slice(0, 120)
  const name = shown.length === 1 ? readable(reps[shown[0].index].label) : `共 ${all.length} 组`
  return `<span class="lane${progress || current >= 0 ? ' lane-live' : ''}" role="img" aria-label="${esc(name)}">${shown.map((p) =>
    `<i class="${p.kind}" style="flex:${p.size}"${p.done ? ' data-done' : ''}${p.index === current ? ' data-now' : ''}></i>${p.gap && step === 1 ? `<u style="flex:0 1 ${p.gap}px"></u>` : ''}`).join('')}</span>`
}
