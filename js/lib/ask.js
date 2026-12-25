import { cleanRep } from './model.js'
import { parseQuickPlan, parseRest, summarizeReps } from './quickgen.js'
import { parseNarrative } from './narrative.js'
import { parseDuration } from './time.js'

// One box, three uses: find a plan, write a workout, or tell what was run.
const text = (t) => (t.name + ' ' + summarizeReps(t.reps) + ' ' + t.reps.map((r) => r.label).join(' ')).toLowerCase()

export function search(templates, words) {
  const all = String(words).toLowerCase().split(/\s+/).filter(Boolean)
  return templates.filter((t) => !t.archived && all.every((w) => text(t).includes(w)))
}

// The rest after the last rep does not change the workout.
const shape = (reps) => JSON.stringify(reps.map((r, i) => {
  const c = cleanRep(r)
  return [c.distanceM || c.label, c.kind, c.setNo || 0, i === reps.length - 1 ? 0 : c.restSec]
}))

export function sameWorkout(templates, reps) {
  const wanted = shape(reps)
  return templates.find((t) => !t.archived && shape(t.reps) === wanted) ?? null
}

const NOT_WORK = /^\s*(?:\d+(?:[.:]\d+)*\s*(?:秒|s)?|(?:共|总)?(?:休|歇|间歇|成绩|用时|时间|rpe|强度|状态|备注|感受|前|后|最后).*)$/i
const X = '\\s*[×x*]\\s*'
const PAST = /昨|前天|上次|跑了|跑出|跑完|练完|完成|成绩|用时|分别|都是|都跑|均为|第\d|rpe|感觉|感受/i
const EASY = '(?:热身|放松|慢跑|准备活动|整理|拉伸|冷身)'
const JOG = '(?:慢跑|走路?|恢复跑?|放松跑?)'
// Words that only say when or what kind of run it is.
const CONTEXT = '(?:今[天晚日]|明[天日]|后天|早上|上午|中午|下午|晚上|周[一二三四五六日天]|主课|主项|主训练|正课|内容|计划|训练|课表|然后|接着|最后|再|先|加|来|跑|练|做|速度|节奏跑?|间歇跑?|冲刺|变速跑?|耐力|有氧跑?|阈值跑?|强度跑?|重复跑|短跑|长跑|匀速跑?|配速跑|快跑|轻松跑|加速跑?|坡跑|上坡跑?|下坡跑?|场地)'
const STRENGTH = /绳|跳|蹲|撑|腹|桥|踏|登|举|划|抱|拉|推|提|摆|步/
const again = (text, from, to) => text.replace(new RegExp(from, 'gi'), to)

// Bring the usual ways of writing a run into the short form the plan reader knows.
function tidy(typed) {
  let t = typed.normalize('NFKC').replace(/[；;。\n]/g, ',').replace(/(\d)k(?!m)/gi, '$1km')
  t = again(t, '(\\d(?:\\.\\d+)?\\s*(?:米|m|km|公里|千米)?)\\s*[,、]\\s*(\\d{1,2})\\s*(?:组|个|趟|次)(?!\\s*\\d)', '$1×$2')
  t = again(t, '(^|[+,、])(\\s*[^\\d+,、×()]*[^\\d+,、×()\\s])\\s*(\\d{1,2})\\s*组(?=\\s|$|[+,、休])', '$1$2×$3')
  t = again(t, `(${X}\\d{1,2})\\s*(?:组|趟|个|次)(?=\\s|$|[+,、休间])`, '$1')
  t = again(t, `(${X}\\d{1,2}|\\d\\s*(?:组|趟|个))\\s*(?:间歇|休息?|中间)?\\s*${JOG}\\s*(?=\\d+\\s*(?:分|秒|min))`, '$1 休')
  t = again(t, '[,、]\\s*(?=(?:组间|每组|中间)?\\s*(?:休息?|间歇|歇)\\s*:?\\s*\\d)', ' ')
  t = again(t, `(\\S)\\s+(?=${EASY}\\s*\\d)`, '$1 + ')
  t = again(t, `(${EASY}\\s*\\d+(?:\\.\\d+)?\\s*(?:分钟?|min|km|公里|千米|米|m))\\s+(?=[^\\s+,休])`, '$1 + ')
  t = again(t, `(^|[+,、])\\s*(?:${CONTEXT}\\s*:?\\s*)+(?=\\d)`, '$1 ')
  // Another word before 400×8 is still a run; 深蹲 3×20 is three sets of twenty.
  return again(t, `(^|[+,、])\\s*([^\\d+,、×()]*[^\\d+,、×()\\s:])\\s*:?\\s*(\\d{1,5})\\s*(次)?${X}(\\d{1,3})(?!\\d)`, (all, start, name, a, times, b) => {
    const big = Math.max(a, b), small = Math.min(a, b)
    if (big >= 200 && !STRENGTH.test(name)) return start + ' ' + a + '×' + b
    return big > 200 || small > 50 ? all : `${start} ${name} ${times ? a : big}次×${times ? b : small}`
  })
}

const round = (reps, sets, gap) => Array.from({ length: sets }, (_, s) => reps.map((r, i) =>
  ({ ...r, setNo: s + 1, restSec: i < reps.length - 1 ? r.restSec : s < sets - 1 ? gap : 0 }))).flat()

// (400+300+200)×3 and 3×300×2: the same work in several sets.
function sets(t) {
  const group = t.match(/^\s*\((.+)\)\s*[×x*]\s*(\d{1,2})\s*(?:大?组)?\s*(?:(?:大?组间|每组)?\s*(?:休息?|间歇|歇)\s*(.+))?$/i)
  if (group) {
    const reps = workout(group[1]), gap = group[3] ? parseRest(group[3]) : 0
    return reps && gap != null && group[2] > 1 && reps.length * group[2] <= 120 ? round(reps, Number(group[2]), gap) : null
  }
  const three = t.match(/^\s*(\d+)\s*(?:米|m)?\s*[×x*]\s*(\d+)\s*(?:米|m)?\s*[×x*]\s*(\d{1,2})\s*(?:大?组)?(?=\s|,|$|休|组)(.*)$/i)
  if (!three) return null
  const [, a, b, count, tail] = three, far = Math.max(a, b), many = Math.min(a, b)
  if (far < 50 || many > 50) return null
  return told(`${count}大组,每组${many}个${far}米,${tail}`)?.reps ?? null
}

function workout(typed) {
  if (PAST.test(typed)) return null
  const t = tidy(typed), grouped = sets(t)
  if (grouped) return grouped
  // 3000 + 2000 + 1000 is a ladder in metres.
  const ladder = /^\s*\d{3,5}\s*\+/.test(t) ? t.replace(/(^|\+)(\s*\d{3,5})(?=\s*(?:\+|休|间歇|$))/g, '$1$2m') : t
  let reps
  try { reps = parseQuickPlan(ladder) } catch { return null }
  if (reps.some((r) => !r.distanceM && NOT_WORK.test(r.label))) return null
  if (!reps.some((r) => r.distanceM)) {
    // Words only become exercises when a count says so.
    const counted = /[x×*]\s*\d/i
    return counted.test(t) && !reps.some((r) => counted.test(r.label) || /^\d+$/.test(r.label)) ? reps : null
  }
  // One rest at the very end is meant between all runs: nobody rests after the last one only.
  const runs = reps.filter((r) => r.distanceM), rest = runs.at(-1).restSec
  if (rest && runs.at(-1).distanceM !== runs[0].distanceM && runs.every((r) => !r.restSec || r === runs.at(-1))) runs.forEach((r) => { r.restSec = rest })
  return reps
}

// 400×8 75秒 休90: the same time for every rep is what they should run, unless the words say it was run.
const TIME = '\\d{1,2}:\\d\\d(?:\\.\\d+)?|\\d+(?:\\.\\d+)?秒|\\d+分(?:\\d+秒?)?'
const AIMED = new RegExp(`^(.*?(?:[×x*]\\s*\\d{1,2}|\\d\\s*(?:组|个|趟|km|公里|千米|米|m)|\\d{1,2}\\s*个\\s*\\d{3,5}))[\\s,]*(目标|每组|每个|控制在|跑)?\\s*(${TIME})\\s*(配速|/km|每公里)?(?!\\S*\\d*(?:${TIME}))\\s*(.*)$`, 'i')
function aimed(typed) {
  if (PAST.test(typed)) return null
  const m = typed.normalize('NFKC').match(AIMED)
  if (!m || new RegExp(TIME).test(m[5].replace(/^[\s,]*(?:组间|每组)?(?:休息?|间歇|歇).*$/, ''))) return null
  const reps = workout(m[1] + ' ' + m[5])
  if (!reps) return null
  const runs = reps.filter((r) => r.distanceM)
  if (!runs.length) return null
  const sec = parseRest(m[3]) ?? parseDuration(m[3].replace('秒', '')), speed = runs[0].distanceM / sec
  return { reps, target: m[3] + (m[4] || ''), sure: !!(m[4] || /目标|控制在/.test(m[2] || '')), many: runs.length > 1,
    // 6个800 2分35 names no rest: an uneven time that a runner can do is the time to run, a round one the rest.
    ran: !/休|歇/.test(m[2] || '') && sec % 30 !== 0 && speed >= 3 && speed <= 9.5 }
}

// These remarks do not put the reading itself in doubt.
const HARMLESS = /^(?:未指定大组间歇|目标、均值)/
function told(typed) {
  let result
  try { result = parseNarrative(typed) } catch { return null }
  if (result.rows.some((r) => r.timeSec != null)) return result.planOnly ? null : { results: true }
  return { reps: result.rows.map((r) => cleanRep(r)), ...(result.warnings.some((w) => !HARMLESS.test(w)) ? { check: true } : {}) }
}

/* kind 'plan': reps, same (the saved plan with the same work), target (typed aim, goes into 本次要求),
     maybeResults (could also be a finished lesson), check (the reading is uncertain: let the coach look first)
   kind 'results': text for the 说成绩 dialog; reps when it could also be a plan still to run
   kind 'search': matches; loose = the words as one item */
export function understand(input, templates) {
  const typed = String(input ?? '').trim()
  if (!typed) return { kind: 'empty', matches: templates.filter((t) => !t.archived) }
  const matches = search(templates, typed)
  const plan = (reps, more = {}) => ({ kind: 'plan', reps, same: sameWorkout(templates, reps), matches, ...more })
  if (typed.length <= 3000) {
    const reps = workout(typed), aim = aimed(typed)
    if (reps && !aim?.ran) return plan(reps)
    if (aim) return aim.many || aim.sure ? plan(aim.reps, { target: aim.target, maybeResults: true }) : { kind: 'results', reps: aim.reps, matches }
    const story = told(typed)
    if (story?.results) return { kind: 'results', matches }
    if (story?.reps.length) return plan(story.reps, story.check ? { check: true } : {})
  }
  let loose = null
  try { loose = /^[\d\s.:×x*+()（）]*$/i.test(typed) || typed.length > 60 ? null : parseQuickPlan(typed) } catch {}
  return { kind: 'search', matches, loose }
}
