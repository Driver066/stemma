import { PDFArray, PDFDocument, PDFName, PDFString } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { PROBLEM_MARK, problemRanges, problemTable, readHomeworkInfo, takeProblemMarks } from '../../src/shared/homework'
import { normalizePdfExport } from '../../src/shared/pdfExport'

/** A PDF of `pages` pages, with a link to `uri` on each page given. */
async function markedPdf(pages: number, links: Record<number, string[]>): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  for (let index = 0; index < pages; index++) {
    const page = document.addPage([612, 792])
    const uris = links[index + 1] ?? []
    if (uris.length === 0) continue
    const annotations = uris.map((uri) =>
      document.context.register(
        document.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [10, 10, 11, 11],
          A: document.context.register(document.context.obj({ S: 'URI', URI: PDFString.of(uri) }))
        })
      )
    )
    page.node.set(PDFName.of('Annots'), document.context.obj(annotations))
  }
  return document.save()
}

describe('the cover of a homework', () => {
  it('reads the name, course, assignment and date by their usual keys', () => {
    expect(
      readHomeworkInfo('---\nName: Ada Lovelace\ncourse: PHYSICS 1250\nhw: 3\ndue: 2026-12-15\n---\n# HW\n')
    ).toEqual({ name: 'Ada Lovelace', course: 'PHYSICS 1250', assignment: '3', date: '2026-12-15' })
    expect(readHomeworkInfo('---\n姓名: 张三\n课号: MATH 2153\n作业: 第五次\n---\n')).toEqual({
      name: '张三',
      course: 'MATH 2153',
      assignment: '第五次'
    })
  })

  it('prefers the first key of a field and gives nothing without front matter', () => {
    expect(readHomeworkInfo('---\nauthor: B\nname: A\n---\n').name).toBe('A')
    expect(readHomeworkInfo('# no front matter\n')).toEqual({})
    expect(readHomeworkInfo('---\n: [broken\n---\n')).toEqual({})
  })

  it('keeps the homework choices valid', () => {
    const choices = normalizePdfExport({ homework: true, problemSplit: 'nope', cover: 'page', studentName: 'A\nB' })
    expect(choices).toMatchObject({ homework: true, problemSplit: 'auto', cover: 'page', studentName: 'A B' })
    expect(normalizePdfExport({}).homework).toBe(false)
  })
})

describe('the pages of each problem', () => {
  it('finds where each problem starts and takes the marks out of the PDF', async () => {
    const data = await markedPdf(5, {
      1: [`${PROBLEM_MARK}1`],
      2: [`${PROBLEM_MARK}2`, 'https://example.com/'],
      4: [`${PROBLEM_MARK}3`]
    })
    const marked = await takeProblemMarks(data)
    expect(marked.pages).toBe(5)
    expect([...marked.starts]).toEqual([
      [1, 1],
      [2, 2],
      [3, 4]
    ])
    // Nothing of the marks is left in the file; the PDF's own link stays.
    const document = await PDFDocument.load(marked.data)
    const objects = document.context
      .enumerateIndirectObjects()
      .map(([, object]) => object.toString())
      .join('\n')
    expect(objects).not.toContain('stemma.invalid')
    expect(objects).toContain('example.com')
    expect(document.getPage(0).node.lookupMaybe(PDFName.of('Annots'), PDFArray)).toBeUndefined()
    expect(document.getPage(1).node.lookupMaybe(PDFName.of('Annots'), PDFArray)?.size()).toBe(1)
  })

  it('leaves a PDF without marks as it was', async () => {
    const data = await markedPdf(2, { 1: ['https://example.com/'] })
    const marked = await takeProblemMarks(data)
    expect(marked.data).toBe(data)
    expect(marked.starts.size).toBe(0)
  })

  it('runs each problem to the page before the next', () => {
    const starts = new Map([
      [1, 1],
      [2, 2],
      [3, 4]
    ])
    expect(problemRanges(['A', 'B', 'C'], starts, 6)).toEqual([
      { title: 'A', start: 1, end: 1 },
      { title: 'B', start: 2, end: 3 },
      { title: 'C', start: 4, end: 6 }
    ])
    // Two on one page share it; a problem whose mark is missing is left out.
    expect(problemRanges(['A', 'B', 'C'], new Map([[1, 2], [3, 2]]), 3)).toEqual([
      { title: 'A', start: 2, end: 2 },
      { title: 'C', start: 2, end: 3 }
    ])
  })

  it('writes the table as text to paste', () => {
    const table = problemTable(
      [
        { title: 'Problem 1', start: 1, end: 1 },
        { title: 'Problem 2', start: 2, end: 4 }
      ],
      { page: 'p. {span}', pages: 'pp. {span}' }
    )
    expect(table).toBe('1. Problem 1\tp. 1\n2. Problem 2\tpp. 2–4')
  })
})
