import type { RegExpCursor, SearchQuery } from '@codemirror/search'
import { Text } from '@codemirror/state'
import type { NotebookCell } from '../../../shared/notebook'
import { searchableOutput } from './outputText'

/** Offsets use CodeMirror's normalized newlines. -1 denotes cell source. */
export interface FindRegion {
  order: number
  cell: string
  output: number
  text: string
}

export interface FindHit {
  region: FindRegion
  from: number
  to: number
  captures?: string[]
}

export interface FindAnchor {
  cell: string
  output: number
  from: number
}

export function findRegions(cells: readonly NotebookCell[], id: string | null, outputs: boolean): FindRegion[] {
  const regions: FindRegion[] = []
  for (const cell of cells) {
    if (id !== null && id !== cell.id) continue
    regions.push({ order: regions.length, cell: cell.id, output: -1, text: cell.source.replace(/\r\n?/g, '\n') })
    if (outputs && cell.cell_type === 'code') {
      cell.outputs.forEach((value, output) => {
        const text = searchableOutput(value)
        if (text) regions.push({ order: regions.length, cell: cell.id, output, text: text.replace(/\r\n?/g, '\n') })
      })
    }
  }
  return regions
}

/** Share the editor's search syntax, Unicode word boundaries and non-overlapping matches. */
export function findMatches(regions: FindRegion[], query: SearchQuery): FindHit[] {
  const hits: FindHit[] = []
  if (!query.valid) return hits
  for (const region of regions) {
    const cursor = query.getCursor(Text.of(region.text.split('\n')))
    for (let match = cursor.next(); !match.done; match = cursor.next()) {
      const { from, to } = match.value
      const hit: FindHit = { region, from, to }
      // Don't retain the RegExpExecArray: its input can be an entire output.
      if (query.regexp) hit.captures = (match.value as RegExpCursor['value']).match.slice()
      hits.push(hit)
    }
  }
  return hits
}

/** Anchor by cell identity, not by index. A scope change keeps the current occurrence. */
export function nearest(hits: FindHit[], regions: FindRegion[], anchor: FindAnchor): number {
  const start = regions.findIndex((region) => region.cell === anchor.cell && region.output === anchor.output)
  if (start < 0) return 0
  const index = hits.findIndex((hit) => {
    const region = hit.region.order
    return region > start || (region === start && hit.from >= anchor.from)
  })
  return Math.max(index, 0)
}

/** CodeMirror replace interprets escapes, and for patterns also $$, $& and $1 etc. */
export function replacement(hit: FindHit, value: string): string {
  const text = value.replace(/\\([nrt\\])/g, (_, ch: string) => ch === 'n' ? '\n' : ch === 'r' ? '\r' : ch === 't' ? '\t' : '\\')
  const groups = hit.captures
  if (!groups) return text
  return text.replace(/\$([$&]|\d+)/g, (raw, part: string) => {
    if (part === '$') return '$'
    if (part === '&') return groups[0]
    for (let end = part.length; end > 0; end--) {
      const group = Number(part.slice(0, end))
      if (group > 0 && group < groups.length) return (groups[group] ?? '') + part.slice(end)
    }
    return raw
  })
}
