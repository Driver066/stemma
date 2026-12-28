import { describe, expect, it } from 'vitest'
import {
  appendOutput,
  attachmentFileName,
  attachmentUrl,
  availableAttachmentName,
  emptyNotebook,
  kernelNameOf,
  NotebookFormatError,
  parseNotebook,
  serializeNotebook,
  splitLines,
  stripAnsi,
  terminalText
} from '../../src/shared/notebook'

/** A notebook as Jupyter 4.x writes one (keys sorted, indent 1), with things this does not know about. */
const JUPYTER = `{
 "cells": [
  {
   "cell_type": "markdown",
   "id": "a1b2c3d4",
   "metadata": {},
   "source": [
    "# Title\\n",
    "\\n",
    "Text with $x^2$ and 中文."
   ]
  },
  {
   "cell_type": "code",
   "execution_count": 3,
   "id": "e5f6a7b8",
   "metadata": {
    "tags": [
     "keep"
    ]
   },
   "outputs": [
    {
     "name": "stdout",
     "output_type": "stream",
     "text": [
      "one\\n",
      "two\\n"
     ]
    },
    {
     "data": {
      "image/png": "iVBORw0KGgo=\\n",
      "text/html": [
       "<b>bold</b>\\n",
       "<i>it</i>"
      ],
      "text/plain": [
       "<Figure>"
      ]
     },
     "execution_count": 3,
     "metadata": {
      "needs_background": "light"
     },
     "output_type": "execute_result"
    }
   ],
   "source": [
    "print('one')\\n",
    "print('two')"
   ]
  },
  {
   "attachments": {
    "pic.png": {
     "image/png": "AAAA"
    }
   },
   "cell_type": "markdown",
   "id": "c9d0e1f2",
   "metadata": {},
   "source": [
    "![pic](attachment:pic.png)"
   ]
  }
 ],
 "metadata": {
  "kernelspec": {
   "display_name": "Physics (conda)",
   "language": "python",
   "name": "physics"
  },
  "language_info": {
   "name": "python",
   "version": "3.12.4"
  }
 },
 "nbformat": 4,
 "nbformat_minor": 5
}
`

describe('notebooks', () => {
  it('reads cells with their text joined', () => {
    const notebook = parseNotebook(JUPYTER)
    expect(notebook.cells.map((cell) => cell.cell_type)).toEqual(['markdown', 'code', 'markdown'])
    expect(notebook.cells[0].source).toBe('# Title\n\nText with $x^2$ and 中文.')
    expect(notebook.cells[1].execution_count).toBe(3)
    expect(notebook.cells[1].outputs[0]).toEqual({ name: 'stdout', output_type: 'stream', text: 'one\ntwo\n' })
    expect((notebook.cells[1].outputs[1].data as Record<string, unknown>)['text/html']).toBe('<b>bold</b>\n<i>it</i>')
    expect(kernelNameOf(notebook)).toBe('physics')
  })

  it('writes back exactly what Jupyter wrote, when nothing changed', () => {
    expect(serializeNotebook(parseNotebook(JUPYTER))).toBe(JUPYTER)
  })

  it('keeps a picture through changing cell types and reopening without putting attachments on code cells', () => {
    const book = parseNotebook(JUPYTER)
    const cell = book.cells[2]
    const metadata = { ...cell.metadata, 'stemma.markdownAttachments': { unknown: true }, tags: ['keep'] }
    cell.metadata = metadata
    const original = serializeNotebook(book)
    cell.cell_type = 'code'
    const saved = serializeNotebook(book)
    const code = JSON.parse(saved).cells[2]
    expect(code).not.toHaveProperty('attachments')
    expect(code.metadata.tags).toEqual(['keep'])
    expect(cell.rest.attachments).toEqual({ 'pic.png': { 'image/png': 'AAAA' } })
    const again = parseNotebook(saved)
    expect(serializeNotebook(again)).toBe(saved)
    again.cells[2].cell_type = 'markdown'
    expect(serializeNotebook(again)).toBe(original)
    again.cells[2].cell_type = 'raw'
    expect(JSON.parse(serializeNotebook(again)).cells[2].attachments).toEqual(cell.rest.attachments)
  })

  it('writes changes as Jupyter would', () => {
    const notebook = parseNotebook(JUPYTER)
    notebook.cells[1].source = 'x = 1\ny = 2\n'
    notebook.cells[1].outputs = appendOutput([], { output_type: 'stream', name: 'stderr', text: 'warn\n' })
    const raw = JSON.parse(serializeNotebook(notebook))
    expect(raw.cells[1].source).toEqual(['x = 1\n', 'y = 2\n'])
    expect(raw.cells[1].outputs).toEqual([{ name: 'stderr', output_type: 'stream', text: ['warn\n'] }])
    // The cell's metadata and the attachments of the other cell stay.
    expect(raw.cells[1].metadata).toEqual({ tags: ['keep'] })
    expect(raw.cells[2].attachments).toEqual({ 'pic.png': { 'image/png': 'AAAA' } })
  })

  it('gives cells ids when an older notebook has none, and new notebooks a cell', () => {
    const old = parseNotebook(
      JSON.stringify({ cells: [{ cell_type: 'code', source: 'a' }, { cell_type: 'code', source: 'b' }], metadata: {}, nbformat: 4, nbformat_minor: 2 })
    )
    const [first, second] = old.cells
    expect(first.id).toMatch(/^[a-z0-9]{8}$/)
    expect(second.id).not.toBe(first.id)
    expect(JSON.parse(serializeNotebook(old)).nbformat_minor).toBe(5)
    expect(parseNotebook('').cells).toHaveLength(1)
    expect(parseNotebook('  \n')).toEqual({ ...emptyNotebook(), cells: [expect.objectContaining({ cell_type: 'code' })] })
  })

  it('refuses files that are not notebooks this can open', () => {
    expect(() => parseNotebook('{ nope')).toThrow(new NotebookFormatError('not-json'))
    expect(() => parseNotebook('{"a": 1}')).toThrow(new NotebookFormatError('not-notebook'))
    expect(() => parseNotebook('{"cells": [], "nbformat": 3}')).toThrow(new NotebookFormatError('old-format'))
  })

  it('splits text into lines as Python does', () => {
    expect(splitLines('a\nb')).toEqual(['a\n', 'b'])
    expect(splitLines('a\r\nb\rc\n')).toEqual(['a\r\n', 'b\r', 'c\n'])
    expect(splitLines('')).toEqual([])
  })

  it('shows program output as a terminal would', () => {
    expect(stripAnsi('\u001b[31mError\u001b[0m')).toBe('Error')
    expect(terminalText('10%\r50%\r100%\ndone')).toBe('100%\ndone')
    expect(terminalText('abc\rX')).toBe('Xbc')
    expect(terminalText('ab\bc')).toBe('ac')
  })

  it('joins text written to the same stream one after the other', () => {
    const one = appendOutput([], { output_type: 'stream', name: 'stdout', text: 'a' })
    const two = appendOutput(one, { output_type: 'stream', name: 'stdout', text: 'b\n' })
    expect(two).toEqual([{ output_type: 'stream', name: 'stdout', text: 'ab\n' }])
    expect(appendOutput(two, { output_type: 'stream', name: 'stderr', text: 'c' })).toHaveLength(2)
  })
})

describe('attachmentUrl', () => {
  const attachments = {
    'pic.png': { 'image/png': ['iVBORw0K\n', 'GgoAAAA='] },
    'drawing.svg': { 'image/svg+xml': '<svg xmlns="http://www.w3.org/2000/svg"/>' },
    'bad.png': { 'image/png': 'not base64 <script>' },
    'notes.txt': { 'text/plain': 'hello' }
  }

  it('gives the picture of a name as a data URL', () => {
    expect(attachmentUrl(attachments, 'pic.png')).toBe('data:image/png;base64,iVBORw0KGgoAAAA=')
    expect(attachmentUrl(attachments, 'drawing.svg')).toBe(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"/>')}`
    )
  })

  it('gives nothing for a missing name, data that is not base64, or something that is not a picture', () => {
    expect(attachmentUrl(attachments, 'other.png')).toBeNull()
    expect(attachmentUrl(attachments, 'bad.png')).toBeNull()
    expect(attachmentUrl(attachments, 'notes.txt')).toBeNull()
    expect(attachmentUrl(undefined, 'pic.png')).toBeNull()
  })

  it('decodes a Markdown destination only once, leaving invalid escapes alone', () => {
    expect(attachmentFileName('attachment:plot%20one.png')).toBe('plot one.png')
    expect(attachmentFileName('attachment:plot%2520one.png')).toBe('plot%20one.png')
    expect(attachmentFileName('attachment:50%.png')).toBe('50%.png')
  })

  it('keeps duplicate names unique within each cell and clear of reserved names on merge', () => {
    expect(availableAttachmentName('pic.png', {})).toBe('pic.png')
    expect(availableAttachmentName('pic.png', attachments)).toBe('pic-2.png')
    expect(availableAttachmentName('pic.png', attachments, { 'pic-2.png': {} })).toBe('pic-3.png')
    expect(availableAttachmentName('toString', {})).toBe('toString-2')
  })
})
