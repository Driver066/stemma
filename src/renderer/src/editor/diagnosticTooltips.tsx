import { completionStatus } from '@codemirror/autocomplete'
import { forEachDiagnostic, linter, setDiagnosticsEffect } from '@codemirror/lint'
import type { Action, Diagnostic } from '@codemirror/lint'
import { Prec, StateEffect } from '@codemirror/state'
import type { EditorState, Extension, Transaction } from '@codemirror/state'
import { closeHoverTooltips, EditorView, repositionTooltips, ViewPlugin } from '@codemirror/view'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { onLocaleChange } from '../i18n'
import { reactionDetails, unmarkedChemistry } from './chemistry'
import { DiagnosticCard, markKey, nearbyWords } from './diagnosticCards'
import type { CardDiagnostic } from './diagnosticCards'
import { isReading } from './reading'

const languageChanged = StateEffect.define<null>()

// CodeMirror owns the tooltip nodes. Its renderMessage hook has no destroy
// callback, so release the React trees after the view removes their hosts.
const cards = ViewPlugin.fromClass(class {
  readonly roots = new Map<HTMLElement, Root>()
  readonly stop: () => void
  constructor(readonly view: EditorView) {
    this.stop = onLocaleChange(() => {
      view.dispatch({ effects: [languageChanged.of(null), closeHoverTooltips] })
    })
  }
  update(): void {
    if (this.roots.size) queueMicrotask(() => this.collect())
  }
  collect(all = false): void {
    for (const [host, root] of this.roots) {
      if (!all && this.view.dom.contains(host)) continue
      this.roots.delete(host)
      root.unmount()
    }
  }
  destroy(): void {
    this.stop()
    queueMicrotask(() => this.collect(true))
  }
})

// The editor moves the tooltip left near the window edge. Keep the
// pointer over the marked word (or the formula) when its position changes.
function pointAt(pointer: HTMLElement | null, target: Element | null) {
  if (!pointer || !target) return
  // CodeMirror attaches the rendered card to its tooltip after card() returns.
  let observer: MutationObserver | undefined
  queueMicrotask(() => {
    const tooltip = pointer.closest('.cm-tooltip-hover')
    if (!tooltip?.isConnected) return
    const position = () => {
      const mark = target.getBoundingClientRect()
      const box = tooltip.getBoundingClientRect()
      const center = mark.left + mark.width / 2 - box.left
      pointer.style.left = Math.max(7, Math.min(center - 7, box.width - 21)) + 'px'
    }
    observer = new MutationObserver(position)
    observer.observe(tooltip, { attributes: true, attributeFilter: ['style'] })
    position()
  })
  return () => observer?.disconnect()
}

/** The same usable viewport for initial placement and later expansion. */
export function tooltipSpace(view: EditorView) {
  const doc = view.dom.ownerDocument
  const win = doc.defaultView ?? window
  const top = doc.querySelector('.title-bar')?.getBoundingClientRect().bottom ?? 0
  return { top, bottom: win.innerHeight, left: 0, right: win.innerWidth }
}

// Measure the free space on the current side before the native disclosure
// opens. Otherwise CodeMirror can flip the card and expose a different
// equation under the stationary pointer.
function toggleMasses(view: EditorView, summary: HTMLElement): void {
  const tooltip = summary.closest('.cm-tooltip-hover')
  const list = summary.closest<HTMLElement>('.cm-tooltip-lint')
  if (!tooltip || !list) return
  const box = tooltip.getBoundingClientRect()
  const above = tooltip.classList.contains('cm-tooltip-above')
  const space = tooltipSpace(view)
  const room = above ? box.top - space.top : space.bottom - box.bottom
  const limit = list.getBoundingClientRect().height + Math.max(0, room)
  list.style.setProperty('--check-room', Math.floor(limit) + 'px')

  // Reposition before the next paint. Scroll only the list if the expanded
  // table would push the disclosure away from where it was clicked.
  const top = summary.getBoundingClientRect().top
  repositionTooltips(view)
  requestAnimationFrame(() => {
    if (summary.isConnected) list.scrollTop += summary.getBoundingClientRect().top - top
  })
}

/** Resolve a mark's current range, including changes made above the mark
 * since the last lint run. Never edit a different document from the preview. */
function card(view: EditorView, mark: CardDiagnostic, arrow = false): HTMLElement {
  const host = document.createElement('span')
  const owner = view.plugin(cards)
  if (!owner) {
    host.textContent = mark.message
    return host
  }
  let from = mark.from, to = mark.to
  forEachDiagnostic(view.state, (diagnostic, start, end) => {
    if (diagnostic === mark) {
      from = start
      to = end
    }
  })
  const { doc } = view.state
  const context = mark.spellFinding ? nearbyWords(doc, from, to) : ['', ''] as [string, string]
  const apply = (action: Action): void => {
    if (doc !== view.state.doc || view.state.readOnly || isReading(view.state)) return
    view.dispatch({ effects: closeHoverTooltips })
    action.apply(view, from, to)
    view.focus()
  }
  const shown = view.state.readOnly || isReading(view.state) ? { ...mark, actions: [] } : mark
  const target = arrow ? view.contentDOM.querySelector('.cm-lintRange:hover, .cm-math-flagged:hover') : null
  const root = createRoot(host)
  owner.roots.set(host, root)
  // CodeMirror can measure the host immediately. An empty first render makes
  // the tooltip jump when it repositions around the full card.
  flushSync(() => root.render(<>
    {arrow && <span ref={(node) => pointAt(node, target)} className="cm-tooltip-arrow check-pointer" aria-hidden="true" />}
    <DiagnosticCard mark={shown} context={context} apply={apply} select={selectChoice} />
  </>))
  const details = mark.reaction && reactionDetails(view, from, to)
  if (!details) return host
  const summary = details.querySelector('summary')
  if (summary) summary.addEventListener('click', () => toggleMasses(view, summary))
  const group = document.createElement('div')
  group.append(host, details)
  return group
}

/** Customize only the hover and gutter copies. Keep ordinary messages and
 * actions available to the Problems panel and CodeMirror's lint panel. */
export function cardTooltips(marks: readonly Diagnostic[]): Diagnostic[] {
  return marks.map((mark, index) => ({
    ...mark,
    actions: undefined,
    source: undefined,
    renderMessage: (view) => card(view, mark, index === 0)
  }))
}

/** A typeset formula replaces the source ranges that normally trigger lint hover. */
export function formulaCards(view: EditorView, pos: number, marks: readonly CardDiagnostic[]): HTMLElement {
  const list = document.createElement('ul')
  list.className = 'cm-tooltip-lint'
  for (const mark of marks) {
    const item = document.createElement('li')
    item.className = 'cm-diagnostic cm-diagnostic-' + mark.severity
    item.append(card(view, mark, !list.childElementCount))
    list.append(item)
  }
  if (marks.some((mark) => mark.reaction)) {
    const extra = unmarkedChemistry(view, pos, 'diagnostic')
    if (extra) list.appendChild(document.createElement('li')).append(extra.dom)
  }
  return list
}

function selectChoice(button: HTMLElement): void {
  if (button.hasAttribute('data-current')) return
  const list = button.closest('.cm-tooltip-lint')!
  list.querySelector('[data-current]')?.removeAttribute('data-current')
  button.setAttribute('data-current', '')
}

// Keep focus in the editor. In particular, an ordinary Enter must never
// accept a suggestion just because the pointer happened to open a card.
function keydown(event: KeyboardEvent, view: EditorView): boolean {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      !['Escape', 'ArrowDown', 'ArrowUp', 'Enter'].includes(event.key) || completionStatus(view.state)) return false
  const list = view.dom.querySelector(':scope > .cm-tooltip-hover .cm-tooltip-lint')
  if (!list) return false
  if (event.key === 'Escape') {
    view.dispatch({ effects: closeHoverTooltips })
    return true
  }
  const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>('.check-choice, .check-more'))
  if (!buttons.length) return false
  const at = buttons.findIndex((button) => button.hasAttribute('data-current'))
  if (event.key === 'Enter') {
    if (at < 0) return false
    buttons[at].click()
    return true
  }
  const next = event.key === 'ArrowDown' ? (at + 1) % buttons.length : at <= 0 ? buttons.length - 1 : at - 1
  selectChoice(buttons[next])
  buttons[next].scrollIntoView({ block: 'nearest' })
  return true
}

/** The marks that cover from–to, written out so two states can be compared. */
function marksOver(state: EditorState, from: number, to: number): string {
  const found: string[] = []
  forEachDiagnostic(state, (diagnostic, start, end) => {
    if (start <= to && end >= from) found.push(markKey(diagnostic, start, end))
  })
  return found.sort().join('\n')
}

/**
 * Keeps a mark's tooltip open when new marks arrive but the ones under it
 * are the same. Every linter's results are set together, and this check's
 * come in a moment after the others' (Harper runs in a worker), so without
 * this the tooltip of a step check, unit or chemistry mark closed by itself
 * soon after it opened, with the pointer still on the mark.
 */
export function sameMarks(transaction: Transaction, from: number, to: number): boolean {
  return marksOver(transaction.startState, from, to) === marksOver(transaction.state, from, to)
}

export const diagnosticTooltips: Extension = [
  cards,
  Prec.highest(EditorView.domEventHandlers({ keydown })),
  linter(null, {
    tooltipFilter: cardTooltips,
    needsRefresh: (update) => update.transactions.some((tr) => tr.effects.some((e) => e.is(languageChanged))),
    hideOn: (tr, from, to) => {
      if (tr.docChanged || tr.selection) return true
      if (!tr.effects.some((effect) => effect.is(setDiagnosticsEffect))) return null
      return !sameMarks(tr, from, to)
    }
  })
]
