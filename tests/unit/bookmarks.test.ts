import { PDFDocument, PDFName, PDFDict, PDFArray } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { describe, expect, it } from 'vitest'
import {
  bookmarkTree,
  deleteBookmark,
  flattenBookmarks,
  indentBookmark,
  insertBookmark,
  moveBookmark,
  outdentBookmark,
  sameBookmarks,
  updateBookmark
} from '../../src/shared/bookmarks'
import type { BookmarkNode } from '../../src/shared/bookmarks'
import { BookmarkWriteError, countBookmarks, writeBookmarks } from '../../src/shared/bookmarkWriter'

const node = (id: string, title: string, page: number | null, items: BookmarkNode[] = [], source: number | null = null): BookmarkNode => ({
  id,
  title,
  page,
  source,
  open: true,
  items
})

const shape = (nodes: readonly BookmarkNode[]): unknown => nodes.map((item) => (item.items.length ? [item.title, shape(item.items)] : item.title))

describe('editing bookmarks', () => {
  const tree = (): BookmarkNode[] => [node('a', 'A', 1), node('b', 'B', 2, [node('b1', 'B1', 2), node('b2', 'B2', 3)]), node('c', 'C', 4)]

  it('indents, outdents, moves, adds and deletes', () => {
    expect(shape(indentBookmark(tree(), 'b'))).toEqual([['A', [['B', ['B1', 'B2']]]], 'C'])
    // The first at its depth has nothing to go under.
    expect(shape(indentBookmark(tree(), 'a'))).toEqual(shape(tree()))
    expect(shape(outdentBookmark(tree(), 'b1'))).toEqual(['A', ['B', ['B2']], 'B1', 'C'])
    expect(shape(outdentBookmark(tree(), 'a'))).toEqual(shape(tree()))
    expect(shape(moveBookmark(tree(), 'c', -1))).toEqual(['A', 'C', ['B', ['B1', 'B2']]])
    expect(shape(moveBookmark(tree(), 'b2', 1))).toEqual(shape(tree()))
    expect(shape(insertBookmark(tree(), node('n', 'N', 1), 'b1'))).toEqual(['A', ['B', ['B1', 'N', 'B2']], 'C'])
    expect(shape(insertBookmark(tree(), node('n', 'N', 1), 'c', true))).toEqual(['A', ['B', ['B1', 'B2']], ['C', ['N']]])
    expect(shape(insertBookmark([], node('n', 'N', 1), null))).toEqual(['N'])
    expect(shape(deleteBookmark(tree(), 'b'))).toEqual(['A', 'C'])
    const before = tree()
    const renamed = updateBookmark(before, 'b2', { title: 'Two', page: 4 })
    expect(flattenBookmarks(renamed)[3]).toMatchObject({ level: 2, node: { title: 'Two', page: 4, retargeted: true } })
    // The tree it was made from is left as it was.
    expect(before[1].items[1].title).toBe('B2')
    expect(sameBookmarks(before, tree())).toBe(true)
    expect(sameBookmarks(before, renamed)).toBe(false)
  })

  it('reads the tree from the bookmarks pdf.js lists, each with its place in the file', () => {
    const nodes = bookmarkTree([
      { title: 'A', page: 1, items: [{ title: 'A1', page: 2, items: [] }] },
      { title: 'B', page: 3, count: -2, items: [] }
    ])
    expect(flattenBookmarks(nodes).map(({ node: item, level }) => [item.title, item.source, level, item.open])).toEqual([
      ['A', 0, 1, true],
      ['A1', 1, 2, true],
      ['B', 2, 1, false]
    ])
  })
})

/** A PDF of `pages` pages, made with pdf-lib. */
async function blankPdf(pages: number): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  for (let index = 0; index < pages; index++) document.addPage([600, 800])
  return document.save()
}

/** The bookmarks pdf.js reads from `bytes`, with the page each leads to. */
async function readBack(bytes: Uint8Array): Promise<unknown> {
  const task = getDocument({ data: bytes.slice() })
  const document = await task.promise
  const outline = (await document.getOutline()) ?? []
  const read = async (items: typeof outline): Promise<unknown> =>
    Promise.all(
      items.map(async (item) => {
        const dest = typeof item.dest === 'string' ? await document.getDestination(item.dest) : item.dest
        const page = Array.isArray(dest) ? (await document.getPageIndex(dest[0])) + 1 : null
        const title = `${item.title}@${page}${(item.count ?? 0) < 0 ? ' closed' : ''}`
        return item.items.length ? [title, await read(item.items)] : title
      })
    )
  const result = await read(outline)
  await task.destroy()
  return result
}

describe('writing bookmarks into a PDF', () => {
  it('writes new bookmarks that pdf.js reads, then keeps, renames, moves and drops them', async () => {
    const blank = await blankPdf(4)
    expect(await countBookmarks(blank)).toBe(0)
    const first = await writeBookmarks(
      blank,
      [node('a', 'Intro', 1), { ...node('b', 'Kinematik ü 动量', 2, [node('b1', 'Detail', 3)]), open: false }],
      0
    )
    expect(await readBack(first)).toEqual(['Intro@1', ['Kinematik ü 动量@2 closed', ['Detail@3']]])
    expect(await countBookmarks(first)).toBe(3)

    // Give the second bookmark a colour and a named action of its own, which a rename keeps.
    const coloured = await PDFDocument.load(first)
    const outlines = coloured.catalog.lookup(PDFName.of('Outlines'), PDFDict)
    const intro = coloured.context.lookup(outlines.get(PDFName.of('First')), PDFDict)
    const second = coloured.context.lookup(intro.get(PDFName.of('Next')), PDFDict)
    second.set(PDFName.of('C'), coloured.context.obj([1, 0, 0]))
    const withColour = await coloured.save()

    const edited = bookmarkTree([
      { title: 'Intro', page: 1, items: [] },
      { title: 'Kinematik ü 动量', page: 2, count: -1, items: [{ title: 'Detail', page: 3, items: [] }] }
    ])
    let next = updateBookmark(edited, edited[1].id, { title: 'Momentum' })
    next = outdentBookmark(next, edited[1].items[0].id)
    next = updateBookmark(next, edited[1].items[0].id, { page: 4 })
    next = deleteBookmark(next, edited[0].id)
    next = insertBookmark(next, node('n', 'New', 2), null)
    const second2 = await writeBookmarks(withColour, next, 3)
    expect(await readBack(second2)).toEqual(['Momentum@2', 'Detail@4', 'New@2'])
    const check = await PDFDocument.load(second2)
    const top = check.catalog.lookup(PDFName.of('Outlines'), PDFDict)
    const momentum = check.context.lookup(top.get(PDFName.of('First')), PDFDict)
    expect(momentum.lookup(PDFName.of('C'), PDFArray).size()).toBe(3)

    // All of them gone, the outline goes too.
    const none = await writeBookmarks(second2, [], 3)
    expect(await readBack(none)).toEqual([])
    expect((await PDFDocument.load(none)).catalog.get(PDFName.of('Outlines'))).toBeUndefined()
  })

  it('writes nothing when the file has other bookmarks than the editor read', async () => {
    const blank = await blankPdf(1)
    await expect(writeBookmarks(blank, [node('a', 'A', 1)], 2)).rejects.toBeInstanceOf(BookmarkWriteError)
  })
})
