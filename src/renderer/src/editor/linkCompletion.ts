import { autocompletion, pickedCompletion } from '@codemirror/autocomplete'
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { syntaxTree } from '@codemirror/language'
import { EditorState, Prec } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { keymap, type EditorView } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { anchorsOf, blocksOf, headingsOf, isNote, resolveWikiTarget, suggestLinkTargets, wikiTargetFor } from '../../../shared/links'
import { baseName, parentDir } from '../../../shared/paths'
import { parseNotebook } from '../../../shared/notebook'
import { fileExists, workspaceFiles } from '../links/fileIndex'
import { shownCompletion } from './completionRanking'
import { documentText } from './registry'
import { notePath, wholeNote } from './notePath'

/**
 * Completion inside `[[` and `![[`: the notes and files of the workspace,
 * then headings and anchors after `#` or block ids after `#^`. Choosing one
 * writes the shortest name that leads to it and closes the link.
 */

/** Nodes inside which `[[` is not a link. */
const NOT_HERE = new Set(['InlineCode', 'FencedCode', 'CodeBlock', 'CodeText', 'InlineMath', 'BlockMath', 'HTMLBlock', 'PageBreak'])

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
    annotations: pickedCompletion.of(completion),
    userEvent: 'input.complete'
  })
}

const fileTargets = new WeakMap<Completion, { file: string; start: number }>()

function fileOptions(query: string, from: string, start: number): Completion[] {
  const files = workspaceFiles()
  return suggestLinkTargets(query, files)
    .filter((file) => file !== from)
    .map((file) => {
      const name = baseName(file)
      const option: Completion = {
        label: isNote(file) ? name.replace(/\.(md|markdown)$/i, '') : name,
        detail: parentDir(file),
        type: isNote(file) ? 'text' : 'file',
        apply: (view, completion, start, end) => {
          const typed = view.state.sliceDoc(start, end)
          const text = typed.includes('/') ? file.replace(/\.md$/i, '') : wikiTargetFor(file, workspaceFiles())
          insertTarget(view, completion, start, end, text, /^[^\]|#\n]*/)
        }
      }
      fileTargets.set(option, { file, start })
      return option
    })
}

async function subpathOptions(target: string, query: string, state: EditorState): Promise<Completion[]> {
  const from = state.facet(notePath)()
  const path = resolveWikiTarget(target, from, workspaceFiles())
  if (path === null) return []
  const notebook = /\.ipynb$/i.test(path)
  if (!isNote(path) && !notebook) return []
  const text = path === from && !notebook
    ? wholeNote(state)
    : (documentText(path) ?? (await window.stemma.fs.read(path).then((file) => file.content, () => '')))
  let sources = [text]
  if (notebook) {
    // Parse cells independently: a code cell or an unfinished fence cannot supply or swallow headings.
    try {
      sources = parseNotebook(text).cells.filter((cell) => cell.cell_type === 'markdown').map((cell) => cell.source)
    } catch {
      return []
    }
  }
  const wanted = query.toLowerCase()
  if (wanted.startsWith('^')) {
    const fragment = wanted.slice(1)
    const seen = new Set<string>()
    const options: Completion[] = []
    for (const { id, line } of sources.flatMap((source) => blocksOf(source))) {
      const key = id.toLowerCase()
      if (!/^[A-Za-z0-9-]+$/.test(id) || !key.includes(fragment) || seen.has(key)) continue
      seen.add(key)
      const label = '^' + id
      options.push({
        label,
        detail: 'L' + line,
        type: 'reference',
        apply: (view, completion, start, end) => insertTarget(view, completion, start, end, label, /^[^\]|\n]*/)
      })
    }
    return options
  }
  const options: Completion[] = sources.flatMap((source) => headingsOf(source))
    .filter((heading) => heading.text.toLowerCase().includes(wanted))
    .map((heading) => ({
      label: heading.text,
      detail: 'H' + heading.level,
      type: 'text',
      apply: (view: EditorView, completion: Completion, start: number, end: number) =>
        insertTarget(view, completion, start, end, heading.text, /^[^\]|\n]*/)
    }))
  const seen = new Set(options.map((option) => option.label))
  for (const { id, line } of sources.flatMap(anchorsOf)) {
    if (!id.toLowerCase().includes(wanted) || seen.has(id)) continue
    seen.add(id)
    options.push({
      label: id,
      detail: 'L' + line,
      type: 'reference',
      apply: (view, completion, start, end) => insertTarget(view, completion, start, end, id, /^[^\]|\n]*/)
    })
  }
  return options
}

function linkQuery(state: EditorState, pos: number): string | null {
  const before = state.sliceDoc(state.doc.lineAt(pos).from, pos)
  const match = /!?\[\[([^[\]\n|]*)$/.exec(before)
  return match && !inCodeOrMath(state, pos) ? match[1] : null
}

export async function wikiLinkCompletion(context: CompletionContext): Promise<CompletionResult | null> {
  const typed = linkQuery(context.state, context.pos)
  if (typed === null) return null
  const hash = typed.indexOf('#')
  if (hash === -1) {
    const from = context.pos - typed.length
    const options = fileOptions(typed, context.state.facet(notePath)(), from)
    return { from, options, filter: false }
  }
  const query = typed.slice(typed.lastIndexOf('#') + 1)
  const options = await subpathOptions(typed.slice(0, hash), query, context.state)
  if (context.aborted) return null
  return { from: context.pos - query.length, options, filter: false }
}

/**
 * Typing `【【` with a Chinese input method writes `[[`, as in Obsidian, so
 * that a link can be started without switching to English input. Like
 * typing `[[`, it is closed with `]]` and completion opens. `！【【` gives
 * `![[`. Not in code or math.
 */
export const fullWidthBrackets = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !tr.isUserEvent('input') || tr.newSelection.ranges.length > 1) return tr
  const { head, empty } = tr.newSelection.main
  if (!empty) return tr
  let typedAt = -1
  tr.changes.iterChanges((fromA, _toA, _fromB, toB, inserted) => {
    if (toB === head && inserted.toString().endsWith('【')) typedAt = fromA
  })
  if (typedAt === -1) return tr
  const doc = tr.newDoc
  const before = doc.sliceString(Math.max(0, head - 3), head)
  if (!before.endsWith('【【') || inCodeOrMath(tr.startState, typedAt)) return tr
  const embed = before.endsWith('！【【')
  const from = head - (embed ? 3 : 2)
  // An input method that pairs brackets has written `】】` after the cursor.
  const paired = doc.sliceString(head, head + 2) === '】】'
  const after = doc.sliceString(head + (paired ? 2 : 0), head + (paired ? 3 : 1))
  const close = paired || after === '' || /[\s)\]}>:;，。；：、！？]/.test(after)
  const open = embed ? '![[' : '[['
  return [
    tr,
    {
      changes: { from, to: head + (paired ? 2 : 0), insert: open + (close ? ']]' : '') },
      selection: { anchor: from + open.length },
      sequential: true
    }
  ]
})

/**
 * Typing `】` before a `]` that closes an open bracket on the line moves
 * past it, as typing `]` does in English input, so `】】` steps out of a
 * link that `【【` opened. Not in code or math.
 */
export const fullWidthClose = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !tr.isUserEvent('input.type') || tr.startState.selection.ranges.length > 1) return tr
  const start = tr.startState.selection.main
  if (!start.empty) return tr
  let typed = ''
  let changes = 0
  tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
    changes++
    if (fromA === start.head && toA === fromA) typed = inserted.toString()
  })
  if (changes !== 1 || !/^】+$/.test(typed)) return tr
  const state = tr.startState
  const line = state.doc.lineAt(start.head)
  const after = state.sliceDoc(start.head, start.head + typed.length)
  if (after !== ']'.repeat(typed.length) || inCodeOrMath(state, start.head)) return tr
  // Brackets opened before the cursor and not closed before it, so that a
  // stray `]` earlier on the line, as in `$(0,1]$`, does not count.
  const before = state.sliceDoc(line.from, start.head)
  let open = 0
  for (let i = before.length - 1, depth = 0; i >= 0; i--) {
    if (before[i] === ']') depth++
    else if (before[i] === '[') depth > 0 ? depth-- : open++
  }
  if (open < typed.length) return tr
  return { selection: { anchor: start.head + typed.length }, scrollIntoView: true, userEvent: 'input.type' }
})

/**
 * Enter can arrive while CodeMirror still shows the previous list but has
 * disabled it for the next query. Only take the highlighted file if the
 * text is still a file target in the same link and still matches that file.
 */
function acceptShownFile(view: EditorView): boolean {
  const option = view.plugin(shownCompletion)?.current
  if (!option || typeof option.apply !== 'function') return false
  const target = fileTargets.get(option)
  const { state } = view
  if (!target || state.readOnly || state.selection.ranges.length !== 1 || !state.selection.main.empty) return false
  const { file, start } = target
  const { head } = state.selection.main
  const typed = linkQuery(state, head)
  if (!typed?.trim() || typed.includes('#') || head - typed.length !== start) return false
  if (!fileExists(file) || suggestLinkTargets(typed, [file]).length === 0) return false
  option.apply(view, option, start, head)
  return true
}

/** Link completion for notes, with or without the rest of completion. */
export const linkCompletion: Extension = [
  autocompletion({ icons: false, maxRenderedOptions: 60, filterStrict: true }),
  EditorState.languageData.of(() => [{ autocomplete: wikiLinkCompletion }]),
  shownCompletion,
  Prec.highest(keymap.of([{ key: 'Enter', run: acceptShownFile }])),
  fullWidthBrackets,
  fullWidthClose
]
