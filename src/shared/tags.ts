/**
 * The tags of a note, as Obsidian reads them: `#topic` or `#topic/sub` in
 * the text, after a space or at the start of a line, and the `tags` of
 * the front matter. A number alone, as in "#1", is no tag, and neither is
 * a `#` in code or math. For the command palette's `#`, which lists the
 * tags of the folder and where each is used.
 */

import { GFM, parser } from '@lezer/markdown'
import { LineCounter, isMap, isScalar, isSeq, parseDocument } from 'yaml'
import { cjkEmphasis } from '../renderer/src/editor/cjkEmphasis'
import { mathSyntax } from '../renderer/src/editor/mathSyntax'
import { mathTables } from '../renderer/src/editor/mathTables'
import { obsidianSyntax } from '../renderer/src/editor/obsidianSyntax'
import { wikiLinkSyntax } from '../renderer/src/editor/wikiLinkSyntax'

export interface TagPlace {
  /** The tag as written, without its `#`. */
  tag: string
  /** Line number, counted from 1, and where `#` starts in it, counted from 0. */
  line: number
  column: number
  /** How long it is in the line: `#` and the tag, or the tag alone in the front matter. */
  length: number
}

/** Notes as the editor parses them (editor/languages.ts), less the front matter, which is read here. */
const noteParser = parser.configure([
  GFM,
  mathSyntax,
  wikiLinkSyntax,
  cjkEmphasis,
  mathTables,
  obsidianSyntax
])

/** Whether `tag` is one: a number alone is not. */
export function isTag(tag: string): boolean {
  return tag !== '' && !/^[\d/]+$/.test(tag)
}

/** The tags in a piece of front matter, such as `[a, b]` or `a, b`, with where they start in it. */
function listedTags(text: string): { tag: string; column: number }[] {
  const found: { tag: string; column: number }[] = []
  for (const match of text.matchAll(/[^\s,[\]"'#]+/g)) {
    if (isTag(match[0])) found.push({ tag: match[0], column: match.index })
  }
  return found
}

export function tagsIn(text: string): TagPlace[] {
  const places: TagPlace[] = []
  const lines = text.split(/\r?\n/)
  let at = 0
  // The front matter: only its tags count.
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((line, index) => index > 0 && /^(---|\.\.\.)\s*$/.test(line))
    if (end > 0) {
      // Read by a YAML parser, so lists, quotes and comments are all as Obsidian reads them.
      const source = lines.slice(1, end).join('\n')
      const counter = new LineCounter()
      const document = parseDocument(source, { lineCounter: counter })
      const map = isMap(document.contents) ? document.contents : null
      for (const pair of map?.items ?? []) {
        if (!isScalar(pair.key) || !/^tags?$/i.test(String(pair.key.value))) continue
        const values = isSeq(pair.value) ? pair.value.items : [pair.value]
        for (const value of values) {
          if (!isScalar(value) || !value.range) continue
          // The tags come from the value YAML decodes; where each is written is looked up in the source,
          // or is where the value starts when it is written another way, as with escapes.
          const [from, to] = value.range
          const written = source.slice(from, to)
          let after = 0
          for (const found of listedTags(String(value.value ?? ''))) {
            const index = written.indexOf(found.tag, after)
            if (index >= 0) after = index + found.tag.length
            const place = counter.linePos(from + Math.max(index, 0))
            places.push({ tag: found.tag, line: place.line + 1, column: place.col - 1, length: found.tag.length })
          }
        }
      }
      at = end + 1
    }
  }
  // The rest is read by the editor's own parser, so code, math and links hide tags just as they do there.
  const bodyLines = lines.map((line, index) => (index < at ? '' : line))
  const body = bodyLines.join('\n')
  const starts = [0]
  for (const text of bodyLines) starts.push(starts[starts.length - 1] + text.length + 1)
  // Tags come in order, so the line only moves on.
  let line = 0
  noteParser.parse(body).iterate({
    enter(node) {
      if (node.name !== 'HashTag') return
      while (starts[line + 1] <= node.from) line++
      places.push({ tag: body.slice(node.from + 1, node.to), line: line + 1, column: node.from - starts[line], length: node.to - node.from })
    }
  })
  return places
}
