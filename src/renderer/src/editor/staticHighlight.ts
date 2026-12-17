import { highlightCode, tagHighlighter, tags as t } from '@lezer/highlight'
import { parser as cppParser } from '@lezer/cpp'
import { parser as pythonParser } from '@lezer/python'

/**
 * Code as HTML in the colors of the editor, for code shown without an
 * editor, as the cells of a notebook in a link preview. The classes are
 * colored in styles.css with the editor's syntax colors.
 */

const highlighter = tagHighlighter([
  { tag: [t.comment, t.lineComment, t.blockComment], class: 'hl-comment' },
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword], class: 'hl-keyword' },
  { tag: [t.string, t.special(t.string), t.character], class: 'hl-string' },
  { tag: [t.number, t.bool, t.null, t.atom], class: 'hl-number' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName], class: 'hl-function' },
  { tag: [t.typeName, t.className, t.namespace], class: 'hl-type' },
  { tag: [t.operator, t.punctuation, t.bracket], class: 'hl-punctuation' }
])

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

/** Python code as HTML, colored. */
export function highlightPython(code: string): string {
  return highlighted(code, pythonParser)
}

export function highlightCpp(code: string): string {
  return highlighted(code, cppParser)
}

function highlighted(code: string, parser: typeof pythonParser): string {
  let html = ''
  highlightCode(
    code,
    parser.parse(code),
    highlighter,
    (text, classes) => {
      html += classes ? `<span class="${classes}">${escape(text)}</span>` : escape(text)
    },
    () => {
      html += '\n'
    }
  )
  return html
}
