import { defaultKeymap, toggleBlockComment, toggleComment } from '@codemirror/commands'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import type { Command } from '@codemirror/view'

/** CodeMirror's comment command supplies no user event. Tag both the shortcut and the menu action. */
export function commentChange(state: EditorState, command = toggleComment): TransactionSpec | null {
  let spec: TransactionSpec | null = null
  command({
    state,
    dispatch: (tr) => {
      spec = {
        changes: tr.changes, selection: tr.newSelection, effects: tr.effects,
        scrollIntoView: tr.scrollIntoView, userEvent: 'input.comment'
      }
    }
  })
  return spec
}

// Leave Mod-Alt-\ to View > Toggle Right Sidebar. CodeMirror's indentSelection
// consumes the key even when the current line needs no change.
export const editorKeymap = defaultKeymap
  .filter((binding) => binding.key !== 'Mod-Alt-\\')
  .map((binding) => {
    const command = [toggleComment, toggleBlockComment].find((fn) => fn === binding.run)
    if (!command) return binding
    const run: Command = (view) => {
      const spec = commentChange(view.state, command)
      if (!spec) return false
      view.dispatch(spec)
      return true
    }
    return { ...binding, run }
  })
