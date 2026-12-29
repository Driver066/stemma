import { history, isolateHistory, redoDepth, undoDepth } from '@codemirror/commands'
import { EditorState, StateEffect } from '@codemirror/state'
import type { Transaction, TransactionSpec } from '@codemirror/state'

/**
 * Keep recent selections and undo stacks, never editor views, language
 * services or DOM listeners. A reload starts a new cache for the tab.
 */
export class MarkdownHistory {
  private readonly saved = new Map<string, EditorState>()

  get(id: string, source: string): EditorState | undefined {
    const state = this.saved.get(id)
    return state?.doc.toString() === source.replace(/\r\n?/g, '\n') ? state : undefined
  }

  forget(id: string): void {
    this.saved.delete(id)
  }

  save(id: string, state: EditorState): void {
    this.forget(id)
    // Source views mount every Markdown cell. Untouched cells must not push
    // an edited cell out of the cache when switching to reading view.
    if (!state.selection.main.from && !state.selection.main.to && state.selection.ranges.length === 1 &&
        !undoDepth(state) && !redoDepth(state)) return
    this.saved.set(id, state.update({ effects: StateEffect.reconfigure.of([history(), EditorState.allowMultipleSelections.of(true)]) }).state)
  }

  /** A replacement in the preview has the same undo boundary as a mounted editor. */
  replace(id: string, source: string, spec: TransactionSpec): Transaction {
    const state = this.get(id, source) ?? EditorState.create({ doc: source, extensions: history() })
    const change = state.update(spec)
    this.save(id, change.state)
    return change
  }

  /** Ticking a task in a rendered cell participates in that cell's text undo. */
  toggle(id: string, source: string, number: number, onEdit?: (change: Transaction) => void): string | null {
    const state = this.get(id, source) ?? EditorState.create({ doc: source, extensions: history() })
    if (!Number.isInteger(number) || number < 1 || number > state.doc.lines) return null
    const line = state.doc.line(number)
    const match = /^[ \t]*(?:>[ \t]*)*(?:[-+*]|\d+[.)])[ \t]+\[([ xX])\](?=\s)/.exec(line.text)
    if (!match) return null
    const from = line.from + match[0].length - 2
    const insert = match[1] === ' ' ? 'x' : ' '
    const change = state.update({
      changes: { from, to: from + 1, insert },
      annotations: isolateHistory.of('full'),
      userEvent: 'input.task'
    })
    const next = change.state
    this.save(id, next)
    onEdit?.(change)
    // CodeMirror normalizes line breaks. A checkbox click should change just one character.
    if (!source.includes('\r')) return next.doc.toString()
    const breaks = source.match(/\r\n?|\n/g) ?? []
    const at = from + breaks.slice(0, number - 1).filter((text) => text === '\r\n').length
    return source.slice(0, at) + insert + source.slice(at + 1)
  }
}
