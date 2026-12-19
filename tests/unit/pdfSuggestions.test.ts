import { expect, test } from 'vitest'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { pageHeading, safeTitle, suggestTitles } from '../../src/renderer/src/pdfTools/suggestions'

test('sanitizes PDF titles and prefers prominent headings over page numbers', () => {
  expect(safeTitle('   Geometry: Sine / Cosine?.pdf ')).toBe('Geometry Sine Cosine')
  expect(safeTitle('NUL')).toBeNull()
  expect(safeTitle('...')).toBeNull()
  expect(pageHeading([{ text: '42', y: 700, height: 30 }, { text: 'header', y: 680, height: 9 },
    { text: '第三章', y: 560, height: 20 }])).toBe('第三章')
})

test('takes a bookmark first, then a linked or dotted contents entry, then local text', async () => {
  const pages = [['Contents', 'Linked title', 'Printed ... 3', 'Other ... 1'], ['ignored'], ['ignored'], ['ignored'], ['Local title']]
  const pdf = {
    numPages: pages.length,
    getOutline: async () => [{ title: 'Book', dest: [1], items: [] }],
    getPageLabels: async () => ['i', '1', '2', '3', '4'],
    getPage: async (n: number) => ({
      getTextContent: async () => ({
        items: pages[n - 1].map((str, i) => ({ str, height: 12, transform: [1, 0, 0, 1, 0, 700 - i * 20] }))
      }),
      getAnnotations: async () => [{ subtype: 'Link', dest: [2], rect: [0, 678, 80, 690] }]
    })
  } as unknown as PDFDocumentProxy
  const result = await suggestTitles(pdf, new Set([2, 3, 4, 5]), new AbortController().signal)
  expect(result.get(2)).toEqual({ name: 'Book', source: 'bookmark' })
  expect(result.get(3)).toEqual({ name: 'Linked title', source: 'contents' })
  expect(result.get(4)).toEqual({ name: 'Printed', source: 'contents' })
  expect(result.get(5)).toEqual({ name: 'Local title', source: 'heading' })
})
