import { Prec } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import type { Command } from '@codemirror/view'
import { applyFormatById } from './formatting'
import type { FileKind } from './languages'

/**
 * Mod-B and Mod-I: bold and italic, in notes and in LaTeX, as in Obsidian
 * and in word processors. They come before the editor's own Mod-I, which
 * selects the enclosing piece of syntax. Shift-Mod-C centers paragraphs of
 * a note. The keys are listed under `bold`, `italic` and `center` in
 * `shared/shortcuts.ts`.
 */
export function formatKeys(kind: FileKind): Extension {
  const prefix = kind === 'markdown' ? 'md' : kind === 'latex' ? 'tex' : null
  if (prefix === null) return []
  const apply =
    (style: string): Command =>
    (view) => {
      const spec = applyFormatById(view.state, `${prefix}.${style}`, kind)
      if (spec) view.dispatch(spec)
      return true
    }
  return Prec.high(
    keymap.of([
      { key: 'Mod-b', run: apply('bold') },
      { key: 'Mod-i', run: apply('italic') },
      // Centering is a note's own; LaTeX has its center environment in the menus.
      ...(kind === 'markdown' ? [{ key: 'Shift-Mod-c', run: apply('center') }] : [])
    ])
  )
}
