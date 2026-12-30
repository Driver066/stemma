import type { Parser } from '@lezer/common'
import { highlightTree, tagHighlighter, tags as t } from '@lezer/highlight'
import { parser as javaParser } from '@lezer/java'
import { parser as cppParser } from '@lezer/cpp'
import { parser as pythonParser } from '@lezer/python'
import { pythonEscapes } from './pythonEscapes'

/**
 * Code as HTML in the colors of the editor, for code shown without an
 * editor, as the cells of a notebook in a link preview. The classes are
 * colored in styles.css with the editor's syntax colors.
 */

const colors = [
  { tag: [t.comment, t.lineComment, t.blockComment], class: 'hl-comment' },
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword], class: 'hl-keyword' },
  { tag: [t.string, t.special(t.string), t.character], class: 'hl-string' },
  { tag: [t.number, t.bool, t.null, t.atom], class: 'hl-number' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName], class: 'hl-function' },
  { tag: [t.typeName, t.className, t.namespace], class: 'hl-type' },
  { tag: [t.operator, t.punctuation, t.bracket], class: 'hl-punctuation' }
]

const highlighter = tagHighlighter(colors)
const pythonHighlighter = tagHighlighter([...colors, { tag: t.escape, class: 'hl-string' }])

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

/** Python code as HTML, colored. */
export function highlightPython(code: string): string {
  return highlighted(code, pythonParser)
}

export function highlightJava(code: string): string {
  return highlighted(code, javaParser)
}

export function highlightCpp(code: string): string {
  return highlighted(code, cppParser)
}

export function highlighted(code: string, parser: Parser): string {
  const tree = parser.parse(code)
  const escapes = parser === pythonParser ? pythonEscapes(tree) : null
  let html = ''
  let pos = 0
  highlightTree(tree, escapes ? pythonHighlighter : highlighter, (from, to, classes) => {
    html += escape(code.slice(pos, from))
    const text = code.slice(from, to)
    html += `<span class="${classes}">`
    let at = 0
    if (escapes && classes === 'hl-string') {
      for (const range of escapes(text, from)) {
        html += escape(text.slice(at, range.from))
        html += `<span class="hl-escape">${escape(text.slice(range.from, range.to))}</span>`
        at = range.to
      }
    }
    html += escape(text.slice(at)) + '</span>'
    pos = to
  })
  return html + escape(code.slice(pos))
}
