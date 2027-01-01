import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import { readAnchor } from '../../../shared/inlineHtml'
import { pairCenterTags, readCenterTag } from '../../../shared/centered'
import type { CenterTag } from '../../../shared/centered'

/** Where the centered blocks of a note are (see `shared/centered.ts`), from its syntax tree. */

export interface CenterTagAt {
  from: number
  to: number
  tag: CenterTag
  container: string
}

/** Nodes that hold blocks, where the tags of a centered block can be. */
const CONTAINERS = new Set(['Document', 'Blockquote', 'BulletList', 'OrderedList', 'ListItem'])

/** The pairs of tags of the centered blocks of a note, in order. */
export function centerPairs(state: EditorState): [CenterTagAt, CenterTagAt][] {
  return blockMarkers(state).centers
}

/** Collect the markers for live preview in one walk, skipping code and other leaf blocks. */
export function blockMarkers(state: EditorState) {
  const anchors: { from: number; to: number; id: string }[] = []
  const pageBreaks: { from: number; to: number }[] = []
  const found: CenterTagAt[] = []
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name === 'CustomAnchor') {
        const id = readAnchor(state.sliceDoc(node.from, node.to))
        if (id) anchors.push({ from: node.from, to: node.to, id })
        return false
      }
      if (node.name === 'PageBreak') pageBreaks.push({ from: node.from, to: node.to })
      if (node.name === 'CenterTag') {
        const tag = readCenterTag(state.sliceDoc(node.from, node.to))
        const parent = node.node.parent
        if (tag) found.push({ from: node.from, to: node.to, tag, container: parent ? `${parent.name}:${parent.from}` : '' })
        return false
      }
      return CONTAINERS.has(node.name)
    }
  })
  return { centers: pairCenterTags(found), pageBreaks, anchors }
}
