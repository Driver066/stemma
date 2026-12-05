import { Tag, tags } from '@lezer/highlight'
import type { BlockContext, Element, InlineContext, Line, MarkdownConfig } from '@lezer/markdown'

/**
 * Teaches the Markdown parser about math, the way Obsidian and Pandoc write
 * it: `$x^2$` inside a line and `$$ ... $$` on lines of its own. Without
 * this, characters such as `_` and `*` in a formula would be read as
 * emphasis and the formula could not be found for rendering.
 *
 * The syntax tree gets `InlineMath` and `BlockMath` nodes. Each contains a
 * `MathMark` for the opening dollars and, if the math is closed, one for
 * the closing dollars.
 */

/** Highlighting tags for math and for the dollars around it. */
export const mathTag = Tag.define()
export const mathMarkTag = Tag.define(tags.processingInstruction)

const DOLLAR = 36
const BACKSLASH = 92

function isSpace(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13
}

function isDigit(code: number): boolean {
  return code >= 48 && code <= 57
}

/**
 * Parses math inside a line. `$` opens math only if what follows is not a
 * space, and closes it only if what follows is not a digit, so that prices
 * such as "$5 and $10" stay text. Unlike in Pandoc, a space may come before
 * the closing dollar: a formula that already has its closing dollar, as
 * every formula started by a snippet does, would otherwise stop being math
 * each time a space is typed at its end. `$$ ... $$` inside a line is math
 * shown on its own line.
 */
function parseInlineMath(cx: InlineContext, next: number, pos: number): number {
  if (next !== DOLLAR) return -1
  const width = cx.char(pos + 1) === DOLLAR ? 2 : 1
  const start = pos + width
  const first = cx.char(start)
  if (first < 0 || (width === 1 && isSpace(first))) return -1

  for (let index = start; index < cx.end; index++) {
    const code = cx.char(index)
    if (code === BACKSLASH) {
      index++ // whatever is escaped, including a dollar, is part of the math
      continue
    }
    if (code !== DOLLAR) continue
    if (index === start) return -1 // nothing between the dollars
    if (width === 2) {
      if (cx.char(index + 1) !== DOLLAR) continue
    } else if (isDigit(cx.char(index + 1))) {
      continue
    }
    return cx.addElement(
      cx.elt('InlineMath', pos, index + width, [
        cx.elt('MathMark', pos, start),
        cx.elt('MathMark', index, index + width)
      ])
    )
  }
  return -1
}

/**
 * Whether a line starts a block of math: "single" if the block also ends on
 * this line, "open" if it continues on the following lines.
 */
function blockStart(line: Line): 'single' | 'open' | null {
  if (line.next !== DOLLAR || line.text.charCodeAt(line.pos + 1) !== DOLLAR) return null
  const rest = line.text.slice(line.pos + 2).trimEnd()
  const close = rest.indexOf('$$')
  if (close === -1) return 'open'
  // "$$ a $$ and then text" is a paragraph with math in it, not a block.
  return close === rest.length - 2 && rest.slice(0, close).trim() !== '' ? 'single' : null
}

function parseBlockMath(cx: BlockContext, line: Line): boolean {
  const kind = blockStart(line)
  if (kind === null) return false
  const from = cx.lineStart + line.pos
  const children: Element[] = [cx.elt('MathMark', from, from + 2)]

  if (kind === 'single') {
    const end = cx.lineStart + line.text.trimEnd().length
    children.push(cx.elt('MathMark', end - 2, end))
    cx.nextLine()
  } else {
    // Up to the line that ends with the closing dollars. Like a code fence
    // that is never closed, math without them runs to the end of its
    // container, such as a quote. The parser's own fenced code detects that
    // end the same way; `depth` is there at run time but missing from the types.
    const inContainer = (): boolean => (line as Line & { depth: number }).depth >= cx.depth
    while (cx.nextLine() && inContainer()) {
      for (const marker of line.markers) children.push(marker)
      const text = line.text.trimEnd()
      if (text.endsWith('$$') && text.length >= line.pos + 2) {
        const end = cx.lineStart + text.length
        children.push(cx.elt('MathMark', end - 2, end))
        cx.nextLine()
        break
      }
    }
  }
  cx.addElement(cx.elt('BlockMath', from, cx.prevLineEnd(), children))
  return true
}

export const mathSyntax: MarkdownConfig = {
  defineNodes: [
    { name: 'InlineMath', style: mathTag },
    { name: 'BlockMath', block: true, style: mathTag },
    { name: 'MathMark', style: mathMarkTag }
  ],
  parseInline: [{ name: 'InlineMath', parse: parseInlineMath }],
  parseBlock: [
    {
      name: 'BlockMath',
      parse: parseBlockMath,
      // Math may follow a paragraph without a blank line in between.
      endLeaf: (_cx, line) => blockStart(line) !== null
    }
  ]
}
