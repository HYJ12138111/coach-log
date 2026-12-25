// The number pad of the live page.
const SAYS = { ':': '冒号，分和秒之间', '.': '小数点', del: '退格' }

export const padHtml = () => `<div class="lv-pad" role="group" aria-label="数字键盘">${[1, 2, 3, 'del', 4, 5, 6, 7, 8, 9, ':', 0, '.'].map((k) =>
  `<button type="button" data-key="${k}"${SAYS[k] ? ` aria-label="${SAYS[k]}"` : ''}>${k === 'del' ? '⌫' : k}</button>`).join('')}</div>`

// Act when the finger lands. A browser reports a click for one finger at a time only,
// so two fingers typing fast would lose digits.
export function onTouch(root, selector, act) {
  const held = new Map()
  root.addEventListener('pointerdown', (e) => {
    const b = e.target.closest(selector)
    if (!b || b.disabled || e.button > 0) return
    e.preventDefault()
    const press = {}
    held.set(b, press)
    const free = () => setTimeout(() => { if (held.get(b) === press) held.delete(b) }, 400)
    for (const end of ['pointerup', 'pointercancel']) b.addEventListener(end, free, { once: true })
    act(b, e)
  })
  // The click that follows is the same touch. One without a touch comes from VoiceOver or a keyboard.
  root.addEventListener('click', (e) => {
    const b = e.target.closest(selector)
    if (b && !held.delete(b)) act(b, e)
  })
}

const TYPED = { Backspace: 'del', Enter: 'enter', Escape: 'escape', '：': ':', '。': '.', ',': '.', '，': '.' }
// The same keys on a keyboard. Fields and dialogs keep their own typing.
export function onKeyboard(press, signal) {
  document.addEventListener('keydown', (e) => {
    const key = TYPED[e.key] || e.key
    if (!/^([\d:.]|del|enter|escape)$/.test(key) || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    if (e.target.closest?.('input,textarea,select') || document.querySelector('dialog[open]')) return
    if (e.repeat && key !== 'del') return e.preventDefault()
    if (press(key, e)) e.preventDefault()
  }, { signal })
}
