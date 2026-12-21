import { syntaxTree } from '@codemirror/language'
import { Prec, type Range } from '@codemirror/state'
import { Decoration, ViewPlugin } from '@codemirror/view'
import type { DecorationSet, EditorView, ViewUpdate } from '@codemirror/view'
import { highlightTree, tagHighlighter, tags } from '@lezer/highlight'
import { mathTag } from './mathSyntax'

// A single bold phrase may use two fonts. Stroke only its Chinese characters,
// keeping combining marks and variation selectors with the character they follow.
// The CSS variables switch the stroke on and off without rebuilding the editor.
const han = /(?:\p{Script=Han}\p{M}*)+/gu
const bold = Decoration.mark({ class: 'bold-han' })
const heading = Decoration.mark({ class: 'heading-han' })
const styles = tagHighlighter([
  { tag: tags.strong, class: 'bold' },
  { tag: tags.heading, class: 'heading' },
  { tag: [tags.monospace, tags.url, mathTag], class: 'skip' }
])

function build(view: EditorView): DecorationSet {
  const { state } = view
  const tree = syntaxTree(state)
  const ranges: Range<Decoration>[] = []
  for (const visible of view.visibleRanges) {
    if (!/\p{Script=Han}/u.test(state.sliceDoc(visible.from, visible.to))) continue
    highlightTree(tree, styles, (from, to, classes) => {
      if (classes.includes('skip')) return
      const mark = classes.includes('heading') ? heading : bold
      for (const match of state.sliceDoc(from, to).matchAll(han)) {
        const start = from + match.index
        ranges.push(mark.range(start, start + match[0].length))
      }
    }, visible.from, visible.to)
  }
  return Decoration.set(ranges)
}

// Inside the highlighter's span, so em is measured at the actual heading size.
export const boldHan = Prec.highest(ViewPlugin.fromClass(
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
))

/** The same runs in a title or in rendered Markdown, outside CodeMirror. */
export function markHan(element: HTMLElement, isHeading: boolean): void {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest('code, pre, .katex, svg, .bold-han, .heading-han')) nodes.push(node as Text)
  }
  for (const node of nodes) {
    let at = 0
    const pieces: (string | HTMLElement)[] = []
    for (const match of node.data.matchAll(han)) {
      const span = document.createElement('span')
      span.className = isHeading ? 'heading-han' : 'bold-han'
      span.textContent = match[0]
      if (match.index > at) pieces.push(node.data.slice(at, match.index))
      pieces.push(span)
      at = match.index + match[0].length
    }
    if (at === 0) continue
    if (at < node.length) pieces.push(node.data.slice(at))
    node.replaceWith(...pieces)
  }
}

export function markRenderedBold(root: HTMLElement): void {
  for (const element of root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6, strong, th')) {
    // Notebook headings have their own font. Link previews inherit the text font.
    markHan(element, root.classList.contains('nb-markdown') && element.matches('h1, h2, h3, h4, h5, h6'))
  }
}
