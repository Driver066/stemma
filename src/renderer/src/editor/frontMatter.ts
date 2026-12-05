import { yamlLanguage } from '@codemirror/lang-yaml'
import { parseMixed } from '@lezer/common'
import type { Element, MarkdownConfig } from '@lezer/markdown'
import { tags } from '@lezer/highlight'

/**
 * YAML front matter at the very start of a note, as Obsidian keeps a
 * note's properties:
 *
 *     ---
 *     title: Midterm 2
 *     tags:
 *       - review
 *     ---
 *
 * Without this, the first `---` was a rule and the last one turned the
 * lines above it into a heading. The YAML inside is parsed as YAML.
 */

const FENCE = /^(?:---|\.\.\.)\s*$/

export const frontMatter: MarkdownConfig = {
  defineNodes: [
    { name: 'FrontMatter', block: true },
    { name: 'FrontMatterMark', style: tags.processingInstruction },
    { name: 'FrontMatterContent' }
  ],
  parseBlock: [
    {
      name: 'FrontMatter',
      before: 'HorizontalRule',
      parse(cx, line) {
        if (cx.lineStart !== 0 || cx.parentType().name !== 'Document' || !/^---\s*$/.test(line.text)) return false
        const start = cx.lineStart
        const children: Element[] = [cx.elt('FrontMatterMark', start, start + 3)]
        let contentFrom = -1
        let contentTo = -1
        let end = start + line.text.length
        let closed = false
        while (cx.nextLine()) {
          const at = cx.lineStart
          if (FENCE.test(line.text)) {
            if (contentFrom >= 0) children.push(cx.elt('FrontMatterContent', contentFrom, contentTo))
            children.push(cx.elt('FrontMatterMark', at, at + 3))
            end = at + line.text.length
            closed = true
            cx.nextLine()
            break
          }
          if (contentFrom < 0) contentFrom = at
          contentTo = at + line.text.length
          end = contentTo
        }
        if (!closed && contentFrom >= 0) children.push(cx.elt('FrontMatterContent', contentFrom, contentTo))
        cx.addElement(cx.elt('FrontMatter', start, end, children))
        return true
      }
    }
  ],
  wrap: parseMixed((node) => (node.name === 'FrontMatterContent' ? { parser: yamlLanguage.parser } : null))
}
