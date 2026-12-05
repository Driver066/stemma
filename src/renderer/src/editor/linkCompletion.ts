import { autocompletion, pickedCompletion } from '@codemirror/autocomplete'
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { syntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { headingsOf, isNote, resolveWikiTarget, suggestLinkTargets, wikiTargetFor } from '../../../shared/links'
import { baseName, parentDir } from '../../../shared/paths'
import { workspaceFiles } from '../links/fileIndex'
import { documentText } from './registry'
import { notePath } from './notePath'

/**
 * Completion inside `[[` and `![[`: the notes and files of the workspace,
 * and after `#` the headings of the note named before it. Choosing one
 * writes the shortest name that leads to it and closes the link.
 */

/** Nodes inside which `[[` is not a link. */
const NOT_HERE = new Set(['InlineCode', 'FencedCode', 'CodeBlock', 'CodeText', 'InlineMath', 'BlockMath', 'HTMLBlock'])

function inCodeOrMath(state: EditorState, pos: number): boolean {
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (NOT_HERE.has(node.name)) return true
  }
  return false
}

/**
 * Puts `text` in place of what was typed, and of the rest of the target
 * after the cursor, then closes the link with `]]` unless it is already
 * closed or goes on with a heading or shown text. The cursor ends after
 * the link, or before the `#` or `|` that follows.
 */
function insertTarget(view: EditorView, completion: Completion, from: number, to: number, text: string, stop: RegExp): void {
  const line = view.state.doc.lineAt(to)
  const rest = view.state.sliceDoc(to, line.to)
  const extra = stop.exec(rest)?.[0].length ?? 0
  const after = rest.slice(extra)
  const end = to + extra
  const closed = after.startsWith(']]')
  const continues = after.startsWith('|') || after.startsWith('#')
  const insert = closed || continues ? text : `${text}]]`
  const cursor = from + text.length + (closed ? 2 : continues ? 0 : 2)
  view.dispatch({
    changes: { from, to: end, insert },
    selection: { anchor: cursor },
    annotations: pickedCompletion.of(completion)
  })
}

function fileOptions(query: string, from: string): Completion[] {
  const files = workspaceFiles()
  return suggestLinkTargets(query, files)
    .filter((file) => file !== from)
    .map((file) => {
      const name = baseName(file)
      const text = query.includes('/') ? (isNote(file) ? file.replace(/\.(md|markdown)$/i, '') : file) : wikiTargetFor(file, files)
      return {
        label: isNote(file) ? name.replace(/\.(md|markdown)$/i, '') : name,
        detail: parentDir(file),
        type: isNote(file) ? 'text' : 'file',
        apply: (view: EditorView, completion: Completion, start: number, end: number) =>
          insertTarget(view, completion, start, end, text, /^[^\]|#\n]*/)
      }
    })
}

async function headingOptions(target: string, query: string, state: EditorState): Promise<Completion[]> {
  const from = state.facet(notePath)()
  const path = resolveWikiTarget(target, from, workspaceFiles())
  if (path === null || !isNote(path)) return []
  const text =
    path === from && target.trim() === ''
      ? state.doc.toString()
      : (documentText(path) ?? (await window.stemma.fs.read(path).then((file) => file.content, () => '')))
  const wanted = query.toLowerCase()
  return headingsOf(text)
    .filter((heading) => heading.text.toLowerCase().includes(wanted))
    .map((heading) => ({
      label: heading.text,
      detail: 'H' + heading.level,
      type: 'text',
      apply: (view: EditorView, completion: Completion, start: number, end: number) =>
        insertTarget(view, completion, start, end, heading.text, /^[^\]|\n]*/)
    }))
}

export async function wikiLinkCompletion(context: CompletionContext): Promise<CompletionResult | null> {
  const line = context.state.doc.lineAt(context.pos)
  const before = context.state.sliceDoc(line.from, context.pos)
  const match = /!?\[\[([^[\]\n|]*)$/.exec(before)
  if (!match || inCodeOrMath(context.state, context.pos)) return null
  const typed = match[1]
  const hash = typed.indexOf('#')
  if (hash === -1) {
    const options = fileOptions(typed, context.state.facet(notePath)())
    return { from: context.pos - typed.length, options, filter: false }
  }
  const query = typed.slice(typed.lastIndexOf('#') + 1)
  const options = await headingOptions(typed.slice(0, hash), query, context.state)
  if (context.aborted) return null
  return { from: context.pos - query.length, options, filter: false }
}

/** Link completion for notes, with or without the rest of completion. */
export const linkCompletion: Extension = [
  autocompletion({ icons: false, maxRenderedOptions: 60, filterStrict: true }),
  EditorState.languageData.of(() => [{ autocomplete: wikiLinkCompletion }])
]
