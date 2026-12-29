import { t } from '../i18n'
import './referenceList.css'

interface Reference {
  label: string
  snippet: string
  go(): void
}

/** A keyboard-accessible picker with real buttons, including multiple uses on one line. */
export function showReferences(rows: Reference[]): void {
  const dialog = document.createElement('dialog')
  dialog.className = 'reference-list'
  dialog.setAttribute('aria-label', t('code.references'))
  const header = document.createElement('header')
  const title = document.createElement('strong')
  title.textContent = `${t('code.references')} · ${rows.length}`
  const close = document.createElement('button')
  close.textContent = t('output.close')
  close.onclick = () => dialog.close()
  header.append(title, close)
  const filter = document.createElement('input')
  filter.type = 'search'
  filter.placeholder = t('code.referenceFilter')
  filter.setAttribute('aria-label', filter.placeholder)
  const list = document.createElement('div')
  const render = () => {
    const needle = filter.value.toLowerCase().trim()
    list.replaceChildren()
    for (const row of rows) {
      if (needle && !(row.label + ' ' + row.snippet).toLowerCase().includes(needle)) continue
      const button = document.createElement('button')
      const code = document.createElement('code')
      button.textContent = row.label
      code.textContent = row.snippet
      button.append(code)
      button.onclick = () => {
        dialog.close()
        row.go()
      }
      list.append(button)
    }
    if (!list.childElementCount) list.textContent = t('code.referenceEmpty')
  }
  filter.oninput = render
  dialog.onkeydown = (event) => {
    if (event.key === 'Enter' && event.target === filter) list.querySelector('button')?.click()
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const active = document.activeElement
    const next = active && list.contains(active)
      ? (event.key === 'ArrowDown' ? active.nextElementSibling : active.previousElementSibling)
      : (event.key === 'ArrowDown' ? list.firstElementChild : list.lastElementChild)
    if (next instanceof HTMLElement) next.focus()
    else filter.focus()
  }
  dialog.onclose = () => dialog.remove()
  dialog.append(header, filter, list)
  document.body.append(dialog)
  render()
  dialog.showModal()
  filter.focus()
}
