import { StateEffect } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { EditorView, gutter, GutterMarker, ViewPlugin } from '@codemirror/view'
import { MAX_BREAKPOINTS } from '../../../shared/debugger'
import { breakpoints, debuggable, remapLines } from '../run/breakpoints'
import { notices } from '../notifications'
import { t } from '../i18n'
import { mirrored } from './docSync'
import { notePath } from './notePath'

export function toggleBreakpoint(path: string, line: number): void {
  if (!breakpoints.toggle(path, line)) notices.publish(t('debug.limit', { count: String(MAX_BREAKPOINTS) }))
}

const refresh = StateEffect.define<null>()
const file = (view: EditorView) => view.state.facet(notePath)()

class Dot extends GutterMarker {
  constructor(readonly line: number, readonly active: boolean) { super() }
  eq(other: Dot): boolean { return this.line === other.line && this.active === other.active }
  toDOM(): HTMLElement {
    const dot = document.createElement('span')
    dot.className = 'cm-breakpoint'
    dot.dataset.line = String(this.line)
    dot.dataset.active = String(this.active)
    dot.title = t(this.active ? 'debug.remove' : 'debug.add', { line: String(this.line) })
    return dot
  }
}

export function breakpointGutter(path: string): Extension {
  if (!debuggable(path)) return []
  return [
    gutter({
      class: 'cm-breakpoints',
      lineMarker(view, block) {
        const line = view.state.doc.lineAt(block.from).number
        return new Dot(line, breakpoints.lines(file(view)).includes(line))
      },
      lineMarkerChange: update => update.docChanged || update.transactions.some(tr => tr.effects.some(effect => effect.is(refresh))),
      domEventHandlers: {
        mousedown(view, block, event) {
          if ((event as MouseEvent).button !== 0) return false
          toggleBreakpoint(file(view), view.state.doc.lineAt(block.from).number)
          view.focus()
          return true
        }
      }
    }),
    ViewPlugin.define(view => {
      // A file may have been shortened on disk while the app was closed.
      const path = file(view)
      const lines = breakpoints.lines(path)
      if (lines.some(n => n > view.state.doc.lines)) {
        breakpoints.update(path, lines.filter(n => n <= view.state.doc.lines))
      }
      let active = true
      const unsubscribe = breakpoints.changed.subscribe(path => {
        if (path !== null && path !== file(view)) return
        // Both halves of a split can receive an edit in one dispatch.
        queueMicrotask(() => {
          if (active) view.dispatch({ effects: refresh.of(null) })
        })
      })
      return { destroy() { active = false; unsubscribe() } }
    }),
    EditorView.updateListener.of(update => {
      if (!update.docChanged || update.transactions.some(tr => tr.annotation(mirrored))) return
      const path = file(update.view)
      const lines = breakpoints.lines(path)
      if (lines.length) breakpoints.update(path, remapLines(lines, update.changes, update.startState.doc, update.state.doc))
    }),
    EditorView.baseTheme({
      '.cm-breakpoints .cm-gutterElement': { cursor: 'pointer', padding: '0 3px' },
      '.cm-breakpoint': { display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', verticalAlign: 'middle' },
      '.cm-breakpoints .cm-gutterElement:hover .cm-breakpoint': { boxShadow: 'inset 0 0 0 2px var(--danger)' },
      '.cm-breakpoint[data-active=true]': { backgroundColor: 'var(--danger)' }
    })
  ]
}
