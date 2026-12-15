import { markdown } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it, vi } from 'vitest'
vi.mock('../../src/renderer/src/settings', () => ({ getSettings: () => ({}) }))

import { sentencesOf } from '../../src/renderer/src/editor/readAloud'

describe('sentences read aloud', () => {
  it('keeps a decimal number in one sentence', () => {
    const state = EditorState.create({ doc: 'The measured value is 3.14 units. Next one.\n', extensions: [markdown()] })
    expect(sentencesOf(state).map((sentence) => sentence.text.trim())).toEqual(['The measured value is 3.14 units.', 'Next one.'])
  })
})
