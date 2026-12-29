import { markdown } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { pdfSourceLink, plainTextForNote } from '../../src/renderer/src/formulaOcr/insert'

it('escapes literal prices in prose but preserves the transcription in code and math', () => {
  const value = 'C:\\temp $5'
  function insert(doc: string): string {
    const state = EditorState.create({
      doc: doc.replace('|', ''),
      selection: { anchor: doc.indexOf('|') },
      extensions: [markdown({ extensions: [mathSyntax] })]
    })
    return plainTextForNote(state, value)
  }
  expect(insert('See |')).toBe('C:\\\\temp \\$5')
  expect(insert('`x|y`')).toBe(value)
  expect(insert('```\nx|y\n```')).toBe(value)
  expect(insert('$x|y$')).toBe(value)
})

it('links the captured PDF page and respects path collisions and vault link settings', () => {
  const note = 'class/work.md'
  const source = { path: 'lab/sheet.pdf', page: 2 }
  expect(pdfSourceLink(source, note, [source.path], false)).toBe('[[sheet.pdf#page=2]]')
  const files = ['class/sheet.pdf', 'sheet.pdf', source.path]
  expect(pdfSourceLink(source, note, files, false)).toBe('[[lab/sheet.pdf#page=2]]')
  expect(pdfSourceLink({ path: 'sheet.pdf', page: 3 }, note, files, false)).toBe('[sheet.pdf · 3](../sheet.pdf#page=3)')
  expect(pdfSourceLink(source, note, files, true)).toBe('[sheet.pdf · 2](../lab/sheet.pdf#page=2)')
  const special = { path: 'class/a#(1).pdf', page: 4 }
  expect(pdfSourceLink(special, note, [special.path], false)).toBe('[a#(1).pdf · 4](a%23%281%29.pdf#page=4)')
})
