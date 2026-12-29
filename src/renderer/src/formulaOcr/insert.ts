import type { EditorState } from '@codemirror/state'
import { contextAt } from '../editor/snippets/context'

/** Escape prices in Markdown prose only. In code and math the characters are literal input. */
export function plainTextForNote(state: EditorState, text: string): string {
  return contextAt(state, state.selection.main.from).mode === 'text' ? text.replace(/[\\$]/g, '\\$&') : text
}
