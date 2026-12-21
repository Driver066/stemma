import { defaultKeymap } from '@codemirror/commands'

// Leave Mod-Alt-\ to View > Toggle Right Sidebar. CodeMirror's indentSelection
// consumes the key even when the current line needs no change.
export const editorKeymap = defaultKeymap.filter((binding) => binding.key !== 'Mod-Alt-\\')
