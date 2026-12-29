import { SearchQuery } from '@codemirror/search'
import { undoDepth } from '@codemirror/commands'
import { describe, expect, it } from 'vitest'
import { findMatches, findRegions, nearest, replacement } from '../../src/renderer/src/notebook/find'
import { MarkdownHistory } from '../../src/renderer/src/notebook/markdownHistory'
import { parseNotebook } from '../../src/shared/notebook'

function fixture() {
  return parseNotebook(JSON.stringify({
    nbformat: 4, nbformat_minor: 5, metadata: {},
    cells: [
      { id: 'a', cell_type: 'markdown', source: ['# **test**\r\n', 'test tests Test'], metadata: {}, attachments: { test: {} } },
      {
        id: 'b', cell_type: 'code', source: ['print("test")'], metadata: { hidden: 'test' }, execution_count: 2,
        outputs: [
          { output_type: 'stream', name: 'stdout', text: ['old!\rte', '\x1b[31mst\x1b[0m'] },
          { output_type: 'error', traceback: ['\x1b[31mtest\x1b[0m', 'stack'], ename: 'test' },
          { output_type: 'error', ename: 'TypeError', evalue: 'test' },
          { output_type: 'display_data', data: { 'text/plain': ['te', 'st'] } },
          { output_type: 'execute_result', data: { 'text/markdown': ['**test**'], 'text/plain': ['extra test'] } },
          { output_type: 'execute_result', data: { 'image/png': 'test', 'text/plain': 'test' } },
          { output_type: 'display_data', data: { 'text/html': '<b>test</b>' } },
          { output_type: 'display_data', data: { 'application/json': { field: 'test' } } }
        ]
      },
      { id: 'c', cell_type: 'raw', source: 'test', metadata: {} }
    ]
  })).cells
}

describe('in-memory notebook search', () => {
  const query = new SearchQuery({ search: 'test', wholeWord: true, caseSensitive: true })

  it('counts every occurrence in source order, independent of rendering, attachments and saved state', () => {
    const cells = fixture()
    cells[2].source = 'test test'
    expect(findMatches(findRegions(cells, 'a', false), query).map((hit) => hit.from)).toEqual([4, 11])
    const regions = findRegions(cells, null, false)
    const hits = findMatches(regions, query)
    expect(hits.map((hit) => hit.region.cell)).toEqual(['a', 'a', 'b', 'c', 'c'])
    expect(nearest(hits, regions, { cell: 'b', output: -1, from: 0 })).toBe(2)
    expect(nearest(hits, regions, { cell: 'c', output: -1, from: 10 })).toBe(0)
    expect(findMatches(regions, new SearchQuery({ search: '[', regexp: true }))).toEqual([])
  })

  it('uses visible terminal text and the displayed MIME in source, output, next-cell order', () => {
    const regions = findRegions(fixture(), null, true)
    expect(regions.slice(2, -1).map((region) => region.text)).toEqual(['test', 'test\nstack', 'TypeError: test', 'test', '**test**'])
    const hits = findMatches(regions, query)
    expect(hits.map((hit) => [hit.region.cell, hit.region.output])).toEqual([
      ['a', -1], ['a', -1], ['b', -1], ['b', 0], ['b', 1], ['b', 2], ['b', 3], ['b', 4], ['c', -1]
    ])
    const anchor = { cell: 'b', output: 3, from: 0 }
    expect(nearest(hits, regions, anchor)).toBe(6)
    const local = findRegions(fixture(), 'b', true)
    expect(nearest(findMatches(local, query), local, anchor)).toBe(4)
  })

  it('keeps regex captures and replaces rendered Markdown as one undoable edit', () => {
    const regions = findRegions(fixture(), 'a', false)
    const pattern = new SearchQuery({ search: '(te)(st)\\b', regexp: true, caseSensitive: true })
    const matches = findMatches(regions, pattern)
    const changes = matches.map((hit) => ({ from: hit.from, to: hit.to, insert: replacement(hit, '$2$1') }))
    const history = new MarkdownHistory()
    const next = history.replace('a', regions[0].text, { changes }).state.doc.toString()
    expect(next).toBe('# **stte**\nstte tests Test')
    expect(undoDepth(history.get('a', next)!)).toBe(1)
    const [multiline] = findMatches(regions, new SearchQuery({ search: '\\n(te)st', regexp: true }))
    expect(replacement(multiline, '$1\\n$$')).toBe('te\n$')
  })
})
