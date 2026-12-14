// Events live on the current library panel, which is replaced on navigation.
export function setupGuide(root, unit, reset) {
  const byId = id => root.querySelector('#' + id)
  const dialog = byId('mask')
  byId('close').onclick = () => dialog.close()
  dialog.onclick = e => { if (e.target === dialog) dialog.close() }
  root.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card,.ex')) {
      e.preventDefault()
      e.target.click()
    }
  })
  for (const link of root.querySelectorAll('.ex')) {
    link.tabIndex = 0
    link.setAttribute('role', 'button')
  }
  const tabs = root.querySelectorAll('nav button')
  for (const tab of tabs) {
    tab.setAttribute('aria-pressed', tab.classList.contains('on'))
    tab.onclick = () => {
      for (const button of tabs) {
        const active = button === tab
        button.classList.toggle('on', active)
        button.setAttribute('aria-pressed', active)
        byId(button.dataset.t).hidden = !active
      }
      scrollTo(0, 0)
    }
  }
  for (const id of ['filter', 'guide']) {
    const button = byId(id)
    const panel = byId(button.getAttribute('aria-controls'))
    button.onclick = () => {
      panel.hidden = !panel.hidden
      button.setAttribute('aria-expanded', !panel.hidden)
    }
  }
  byId('reset').onclick = reset
  return (length, filters, query) => {
    byId('matches').textContent = (query || filters ? '找到 ' : '全部 ') + length + ' ' + unit
    byId('count').textContent = filters || ''
    byId('reset').hidden = !filters && !query
    for (const chip of root.querySelectorAll('.chip')) {
      chip.setAttribute('aria-pressed', chip.classList.contains('on'))
    }
  }
}
