import { markdown } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { plainTextForNote } from '../../src/renderer/src/formulaOcr/insert'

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
