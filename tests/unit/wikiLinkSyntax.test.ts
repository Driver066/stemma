import { parser as baseParser } from '@lezer/markdown'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { wikiLinkSyntax } from '../../src/renderer/src/editor/wikiLinkSyntax'

const parser = baseParser.configure([mathSyntax, wikiLinkSyntax])

/** Each link node with the text of its parts. */
function links(doc: string): string[][] {
  const found: string[][] = []
  parser.parse(doc).iterate({
    enter(node) {
      if (node.name !== 'WikiLink' && node.name !== 'Embed') return
      const parts = [node.name]
      for (let child = node.node.firstChild; child; child = child.nextSibling) {
        parts.push(`${child.name}:${doc.slice(child.from, child.to)}`)
      }
      found.push(parts)
      return false
    }
  })
  return found
}

describe('wiki link syntax', () => {
  it('reads links, headings, shown text and embeds', () => {
    expect(links('See [[Newton#Laws|laws]] and ![[graph.png]].')).toEqual([
      ['WikiLink', 'WikiLinkMark:[[', 'WikiLinkTarget:Newton#Laws', 'WikiLinkMark:|', 'WikiLinkAlias:laws', 'WikiLinkMark:]]'],
      ['Embed', 'WikiLinkMark:![[', 'WikiLinkTarget:graph.png', 'WikiLinkMark:]]']
    ])
  })

  it('is not a Markdown link, and not found in code, math or across lines', () => {
    expect(links('[[a]](b)')).toEqual([['WikiLink', 'WikiLinkMark:[[', 'WikiLinkTarget:a', 'WikiLinkMark:]]']])
    expect(links('`[[a]]` $[[b]]$ [[c\nd]] \\[[e]]')).toEqual([])
  })

})
