import { headingParts } from '../../shared/outline'
import type { HeadingPart } from '../../shared/outline'
import katex from './katex'

/**
 * A heading's text drawn into an element, outside React: its math typeset
 * and its bold, italic, struck and highlighted runs shown so, as the
 * outline shows them. For the titles of previews.
 */
export function appendHeading(element: HTMLElement, markup: string): void {
  element.append(...headingParts(markup).map(nodeOf))
}

function nodeOf(part: HeadingPart): Node {
  switch (part.kind) {
    case 'text':
      return document.createTextNode(part.text)
    case 'math': {
      const math = document.createElement('span')
      math.className = 'formula-math'
      katex.render(part.tex, math, { throwOnError: false, errorColor: 'var(--danger)', strict: 'ignore', trust: false })
      return math
    }
    case 'code': {
      const code = document.createElement('code')
      code.textContent = part.text
      return code
    }
    default: {
      const tag = { strong: 'strong', em: 'em', del: 'del', mark: 'mark' }[part.kind]
      const run = document.createElement(tag)
      run.append(...part.parts.map(nodeOf))
      return run
    }
  }
}
