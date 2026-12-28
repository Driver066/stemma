import { history, isolateHistory } from '@codemirror/commands'
import { EditorState, StateEffect } from '@codemirror/state'
import type { Transaction } from '@codemirror/state'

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
    if (this.saved.size >= 48) this.forget(this.saved.keys().next().value!)
    this.saved.set(id, state.update({ effects: StateEffect.reconfigure.of([history(), EditorState.allowMultipleSelections.of(true)]) }).state)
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
