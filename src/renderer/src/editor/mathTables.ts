import type { BlockContext, Element, LeafBlock, LeafBlockParser, Line, MarkdownConfig } from '@lezer/markdown'
import { cellBars } from '../../../shared/tableRows'

/**
 * GitHub tables as @lezer/markdown reads them, with cells divided where
 * tableRows.ts divides them: a bar inside math, as in `$|x|$`, or inside a
 * wiki link belongs to its cell. It takes the place of the parser's own
 * `Table`, and makes the same nodes.
 */

const delimiterLine = /^(?:\s*>)*(?:\s*\|)?(\s*:?-+:?\s*\|)+(\s*:?-+:?\s*)?$/

/** Counts the cells of a row, and with `elts` adds them and their bars. */
function parseRow(cx: BlockContext, line: string, startI = 0, elts?: Element[], offset = 0): number {
  const bars = new Set(cellBars(line, startI))
  let count = 0
  let first = true
  let cellStart = -1
  let cellEnd = -1
  let esc = false
  const parseCell = (): void => {
    elts!.push(
      cx.elt(
        'TableCell',
        offset + cellStart,
        offset + cellEnd,
        cx.parser.parseInline(line.slice(cellStart, cellEnd), offset + cellStart)
      )
    )
  }
  for (let i = startI; i < line.length; i++) {
    const next = line.charCodeAt(i)
    if (bars.has(i)) {
      if (!first || cellStart > -1) count++
      first = false
      if (elts) {
        if (cellStart > -1) parseCell()
        elts.push(cx.elt('TableDelimiter', i + offset, i + offset + 1))
      }
      cellStart = cellEnd = -1
    } else if (esc || (next !== 32 && next !== 9)) {
      if (cellStart < 0) cellStart = i
      cellEnd = i + 1
    }
    esc = !esc && next === 92
  }
  if (cellStart > -1) {
    count++
    if (elts) parseCell()
  }
  return count
}

const hasBar = (text: string, start: number): boolean => cellBars(text, start).length > 0

class TableParser implements LeafBlockParser {
  /** Null before the second line, false if this is no table, else the rows so far. */
  rows: Element[] | false | null = null

  nextLine(cx: BlockContext, line: Line, leaf: LeafBlock): boolean {
    if (this.rows === null) {
      this.rows = false
      const text = line.text.slice(line.pos)
      if ((line.next === 45 || line.next === 58 || line.next === 124) && delimiterLine.test(text)) {
        const firstRow: Element[] = []
        const firstCount = parseRow(cx, leaf.content, 0, firstRow, leaf.start)
        if (firstCount === parseRow(cx, text, 0)) {
          this.rows = [
            cx.elt('TableHeader', leaf.start, leaf.start + leaf.content.length, firstRow),
            cx.elt('TableDelimiter', cx.lineStart + line.pos, cx.lineStart + line.text.length)
          ]
        }
      }
    } else if (this.rows) {
      const content: Element[] = []
      parseRow(cx, line.text, line.pos, content, cx.lineStart)
      this.rows.push(cx.elt('TableRow', cx.lineStart + line.pos, cx.lineStart + line.text.length, content))
    }
    return false
  }

  finish(cx: BlockContext, leaf: LeafBlock): boolean {
    if (!this.rows) return false
    cx.addLeafElement(leaf, cx.elt('Table', leaf.start, leaf.start + leaf.content.length, this.rows))
    return true
  }
}

export const mathTables: MarkdownConfig = {
  parseBlock: [
    {
      name: 'Table',
      leaf: (_cx, leaf) => (hasBar(leaf.content, 0) ? new TableParser() : null),
      endLeaf(cx, line, leaf) {
        if (leaf.parsers.some((parser) => parser instanceof TableParser) || !hasBar(line.text, line.basePos))
          return false
        const next = cx.peekLine()
        return delimiterLine.test(next) && parseRow(cx, line.text, line.basePos) === parseRow(cx, next, line.basePos)
      },
      before: 'SetextHeading'
    }
  ]
}
