import { tags } from '@lezer/highlight'
import type { Element, InlineContext, MarkdownConfig } from '@lezer/markdown'

/**
 * Teaches the Markdown parser about Obsidian's links between notes:
 * `[[note]]`, `[[note#heading]]`, `[[note|shown text]]` and embeds such as
 * `![[picture.png]]`. Without this, `[[note]]` would be read as brackets
 * around a reference link.
 *
 * The syntax tree gets a `WikiLink` or `Embed` node. Inside it are a
 * `WikiLinkMark` for `[[` (or `![[`), a `WikiLinkTarget` for the note and
 * heading, and if there is shown text a `WikiLinkMark` for `|` and a
 * `WikiLinkAlias`, and last a `WikiLinkMark` for `]]`.
 */

const BANG = 33
const OPEN = 91

/** The same pattern as in shared/links.ts, anchored where the parser stands. */
const AT_LINK = /!?\[\[([^[\]\n|]*?)(?:(\\?\|)([^[\]\n]*))?\]\]/y

function parseWikiLink(cx: InlineContext, next: number, pos: number): number {
  const embed = next === BANG
  if (embed ? cx.char(pos + 1) !== OPEN || cx.char(pos + 2) !== OPEN : next !== OPEN || cx.char(pos + 1) !== OPEN) {
    return -1
  }
  AT_LINK.lastIndex = 0
  const match = AT_LINK.exec(cx.slice(pos, Math.min(cx.end, pos + 2000)))
  if (!match) return -1
  const end = pos + match[0].length
  const targetFrom = pos + (embed ? 3 : 2)
  const targetTo = targetFrom + match[1].length
  const children: Element[] = [cx.elt('WikiLinkMark', pos, targetFrom)]
  if (targetTo > targetFrom) children.push(cx.elt('WikiLinkTarget', targetFrom, targetTo))
  if (match[2] !== undefined) {
    // `|`, or `\|` in a table.
    const aliasFrom = targetTo + match[2].length
    children.push(cx.elt('WikiLinkMark', targetTo, aliasFrom))
    if (match[3].length > 0) children.push(cx.elt('WikiLinkAlias', aliasFrom, end - 2))
  }
  children.push(cx.elt('WikiLinkMark', end - 2, end))
  return cx.addElement(cx.elt(embed ? 'Embed' : 'WikiLink', pos, end, children))
}

export const wikiLinkSyntax: MarkdownConfig = {
  defineNodes: [
    { name: 'WikiLink', style: tags.link },
    { name: 'Embed', style: tags.link },
    { name: 'WikiLinkMark', style: tags.processingInstruction },
    { name: 'WikiLinkTarget' },
    { name: 'WikiLinkAlias' }
  ],
  // Before Markdown's own links and images, which would take the brackets.
  parseInline: [{ name: 'WikiLink', parse: parseWikiLink, before: 'Link' }]
}
