import { languageDataProp, syntaxTree } from '@codemirror/language'
import type { Range } from '@codemirror/state'
import { Decoration, ViewPlugin } from '@codemirror/view'
import type { DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'
import { highlightTree, tagHighlighter, tags } from '@lezer/highlight'
import { pythonDescription } from './languages'
import { pythonEscapes } from './pythonEscapes'

// Giving escapes and strings the same tag here joins the pieces on either
// side of an Escape node. Code between f-string braces keeps its own colors.
const strings = tagHighlighter([{ tag: [tags.string, tags.escape], class: 'string' }], {
  scope: (type) => type.prop(languageDataProp) === pythonDescription.support?.language.data
})
const mark = Decoration.mark({ class: 'cm-python-escape' })

function build(view: EditorView): DecorationSet {
  if (!pythonDescription.support) return Decoration.none
  const tree = syntaxTree(view.state)
  const escapes = pythonEscapes(tree)
  const decorations: Range<Decoration>[] = []
  for (const visible of view.visibleRanges) {
    if (!view.state.sliceDoc(visible.from, visible.to).includes('\\')) continue
    highlightTree(tree, strings, (from, to) => {
      for (const range of escapes(view.state.sliceDoc(from, to), from)) {
        decorations.push(mark.range(from + range.from, from + range.to))
      }
    }, visible.from, visible.to)
  }
  return Decoration.set(decorations)
}

export const pythonHighlight = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = build(view)
    }
    update(update: ViewUpdate): void {
      if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) {
        this.decorations = build(update.view)
      }
    }
  },
  { decorations: (plugin) => plugin.decorations }
)
