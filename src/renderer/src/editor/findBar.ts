import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  openSearchPanel,
  replaceAll,
  replaceNext,
  search,
  SearchQuery,
  setSearchQuery
} from '@codemirror/search'
import type { EditorState, Extension } from '@codemirror/state'
import { EditorView, runScopeHandlers } from '@codemirror/view'
import type { Panel, ViewUpdate } from '@codemirror/view'
import { onLocaleChange, t, translate } from '../i18n'
import type { MessageKey } from '../../../shared/i18n'

/**
 * The find and replace bar. It takes the place of CodeMirror's stock search
 * panel, which does not match the rest of the app and cannot be translated
 * piece by piece. Searching itself is still CodeMirror's.
 */

/** Matches are counted up to this many; beyond it the bar shows "999+". */
const COUNT_LIMIT = 999

const ICONS = {
  chevron: 'M6 4l4 4-4 4',
  previous: 'M8 12.5v-9M4.5 7L8 3.5 11.5 7',
  next: 'M8 3.5v9M4.5 9L8 12.5 11.5 9',
  close: 'M4.5 4.5l7 7M11.5 4.5l-7 7'
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  attributes: Record<string, string> = {}
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  return node
}

function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('width', '16')
  svg.setAttribute('height', '16')
  svg.setAttribute('aria-hidden', 'true')
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  shape.setAttribute('d', path)
  shape.setAttribute('fill', 'none')
  shape.setAttribute('stroke', 'currentColor')
  shape.setAttribute('stroke-width', '1.4')
  shape.setAttribute('stroke-linecap', 'round')
  shape.setAttribute('stroke-linejoin', 'round')
  svg.append(shape)
  return svg
}

function button(label: MessageKey, content: string | SVGSVGElement, className: string): HTMLButtonElement {
  const node = translate(element('button', className, { type: 'button' }), { title: label, 'aria-label': label })
  node.append(content)
  return node
}

/** Where the selected match is among all matches, and how many there are. */
export function countMatches(
  state: EditorState,
  query: SearchQuery,
  limit = COUNT_LIMIT
): { current: number; total: number; more: boolean } {
  if (!query.search || !query.valid) return { current: 0, total: 0, more: false }
  const { from, to } = state.selection.main
  const cursor = query.getCursor(state)
  let total = 0
  let current = 0
  for (let match = cursor.next(); !match.done; match = cursor.next()) {
    if (total === limit) return { current, total, more: true }
    total++
    if (match.value.from === from && match.value.to === to) current = total
  }
  return { current, total, more: false }
}

/** The bar open in each editor, so that it can be asked to show its replace row. */
const bars = new WeakMap<EditorView, FindBar>()

class FindBar implements Panel {
  readonly dom: HTMLElement
  readonly top = true
  private query: SearchQuery
  private readonly searchField: HTMLInputElement
  private readonly replaceField: HTMLInputElement
  private readonly count: HTMLElement
  private readonly replaceRow: HTMLElement
  private readonly expand: HTMLButtonElement
  private readonly stopFollowingLocale: () => void
  private readonly toggles: { key: 'caseSensitive' | 'wholeWord' | 'regexp'; node: HTMLButtonElement }[]

  constructor(private readonly view: EditorView, label: MessageKey) {
    this.query = getSearchQuery(view.state)

    this.searchField = element('input', 'find-input', {
      type: 'text',
      name: 'search',
      // CodeMirror focuses the element with this attribute when the bar opens.
      'main-field': 'true',
      spellcheck: 'false',
      autocomplete: 'off'
    })
    this.replaceField = element('input', 'find-input', {
      type: 'text',
      name: 'replace',
      spellcheck: 'false',
      autocomplete: 'off'
    })
    translate(this.searchField, { placeholder: label, 'aria-label': label })
    translate(this.replaceField, { placeholder: 'find.replacePlaceholder', 'aria-label': 'find.replacePlaceholder' })
    this.count = element('span', 'find-count', { 'aria-live': 'polite' })

    this.toggles = [
      { key: 'caseSensitive', node: button('find.matchCase', 'Aa', 'find-toggle') },
      { key: 'wholeWord', node: button('find.wholeWord', 'ab', 'find-toggle find-toggle-word') },
      { key: 'regexp', node: button('find.regexp', '.*', 'find-toggle') }
    ]
    for (const toggle of this.toggles) {
      toggle.node.addEventListener('click', () => {
        toggle.node.setAttribute(
          'aria-pressed',
          String(toggle.node.getAttribute('aria-pressed') !== 'true')
        )
        this.commit()
        this.searchField.focus()
      })
    }

    this.expand = button('find.toggleReplace', icon(ICONS.chevron), 'find-button find-expand')
    this.expand.addEventListener('click', () => this.showReplace(this.replaceRow.hidden !== false))

    const previous = button('find.previous', icon(ICONS.previous), 'find-button')
    previous.addEventListener('click', () => findPrevious(view))
    const next = button('find.next', icon(ICONS.next), 'find-button')
    next.addEventListener('click', () => findNext(view))
    const close = button('find.close', icon(ICONS.close), 'find-button')
    close.addEventListener('click', () => closeSearchPanel(view))

    const replaceOne = element('button', 'find-text-button', { type: 'button' })
    translate(replaceOne, { text: 'find.replace' })
    replaceOne.addEventListener('click', () => replaceNext(view))
    const replaceEvery = element('button', 'find-text-button', { type: 'button' })
    translate(replaceEvery, { text: 'find.replaceAll' })
    replaceEvery.addEventListener('click', () => replaceAll(view))

    const field = element('div', 'find-field')
    field.append(this.searchField, ...this.toggles.map((toggle) => toggle.node))
    const searchRow = element('div', 'find-row')
    searchRow.append(field, this.count, previous, next, close)

    const replaceFieldBox = element('div', 'find-field')
    replaceFieldBox.append(this.replaceField)
    this.replaceRow = element('div', 'find-row')
    this.replaceRow.append(replaceFieldBox, replaceOne, replaceEvery)

    const rows = element('div', 'find-rows')
    rows.append(searchRow, this.replaceRow)
    this.dom = element('div', 'find-bar', { role: 'search' })
    this.dom.append(this.expand, rows)

    this.searchField.addEventListener('input', () => {
      this.commit()
      this.selectNearest()
    })
    this.replaceField.addEventListener('input', () => this.commit())
    this.dom.addEventListener('keydown', (event) => this.keydown(event))

    this.show(this.query)
    this.expand.hidden = view.state.readOnly
    this.showReplace(this.query.replace !== '')
    this.showCount()
    this.stopFollowingLocale = onLocaleChange(() => this.showCount())
    bars.set(view, this)
  }

  /**
   * Shows the replace row and puts the cursor where typing goes next: in
   * the search field while it is empty, otherwise in the replace field.
   */
  revealReplace(): void {
    this.showReplace(true)
    if (this.searchField.value === '') this.searchField.focus()
    else this.replaceField.select()
  }

  /** Fills the fields from a query. */
  private show(query: SearchQuery): void {
    this.query = query
    if (this.searchField.value !== query.search) this.searchField.value = query.search
    if (this.replaceField.value !== query.replace) this.replaceField.value = query.replace
    for (const toggle of this.toggles) {
      toggle.node.setAttribute('aria-pressed', String(query[toggle.key]))
    }
  }

  private showReplace(visible: boolean): void {
    if (this.view.state.readOnly) visible = false
    this.replaceRow.hidden = !visible
    this.expand.setAttribute('aria-expanded', String(visible))
    if (visible && document.activeElement === this.expand) this.replaceField.focus()
  }

  private pressed(key: 'caseSensitive' | 'wholeWord' | 'regexp'): boolean {
    return this.toggles.find((toggle) => toggle.key === key)?.node.getAttribute('aria-pressed') === 'true'
  }

  /** Makes what is in the fields the editor's search query. */
  private commit(): void {
    const query = new SearchQuery({
      search: this.searchField.value,
      replace: this.replaceField.value,
      caseSensitive: this.pressed('caseSensitive'),
      wholeWord: this.pressed('wholeWord'),
      regexp: this.pressed('regexp')
    })
    if (query.eq(this.query)) return
    this.query = query
    this.view.dispatch({ effects: setSearchQuery.of(query) })
  }

  /**
   * Selects the first match at or after the cursor, so that the text moves
   * to what is being typed without waiting for Enter.
   */
  private selectNearest(): void {
    if (!this.query.search || !this.query.valid) return
    // Not findNext: it starts after the selected match, which would skip a
    // match that is still growing, and it selects the field's text, so the
    // next keystroke would replace what was typed.
    const { state } = this.view
    let match = this.query.getCursor(state, state.selection.main.from).next()
    if (match.done) match = this.query.getCursor(state).next()
    if (match.done) return
    const { from, to } = match.value
    this.view.dispatch({
      selection: { anchor: from, head: to },
      effects: EditorView.scrollIntoView(from, { y: 'center' }),
      userEvent: 'select.search'
    })
  }

  private showCount(): void {
    const { state } = this.view
    this.searchField.toggleAttribute('aria-invalid', this.query.search !== '' && !this.query.valid)
    if (!this.query.search) {
      this.count.textContent = ''
      this.count.removeAttribute('data-empty')
      return
    }
    const { current, total, more } = countMatches(state, this.query)
    this.count.toggleAttribute('data-empty', total === 0)
    this.count.textContent =
      total === 0 ? t('find.noResults') : `${current}/${total}${more ? '+' : ''}`
  }

  private keydown(event: KeyboardEvent): void {
    // Enter that confirms an input method's candidate is not a command.
    if (event.isComposing || event.keyCode === 229) return
    if (runScopeHandlers(this.view, event, 'search-panel')) {
      event.preventDefault()
    } else if (event.key === 'Enter' && event.target === this.searchField) {
      event.preventDefault()
      if (event.shiftKey) findPrevious(this.view)
      else findNext(this.view)
    } else if (event.key === 'Enter' && event.target === this.replaceField) {
      event.preventDefault()
      replaceNext(this.view)
    }
  }

  update(update: ViewUpdate): void {
    if (update.startState.readOnly !== update.state.readOnly) {
      this.expand.hidden = update.state.readOnly
      if (update.state.readOnly) this.showReplace(false)
    }
    let changed = update.docChanged || update.selectionSet
    for (const transaction of update.transactions) {
      for (const effect of transaction.effects) {
        if (!effect.is(setSearchQuery)) continue
        changed = true
        if (!effect.value.eq(this.query)) this.show(effect.value)
      }
    }
    if (changed) this.showCount()
  }

  mount(): void {
    this.searchField.select()
  }

  destroy(): void {
    this.stopFollowingLocale()
    if (bars.get(this.view) === this) bars.delete(this.view)
  }
}

/** Opens the find bar with its replace row showing. */
export function openReplacePanel(view: EditorView): boolean {
  openSearchPanel(view)
  const bar = bars.get(view)
  if (!bar) return false
  if (!view.state.readOnly) bar.revealReplace()
  return true
}

export function findBar(label: MessageKey = 'find.placeholder'): Extension {
  return search({ top: true, createPanel: (view) => new FindBar(view, label) })
}
