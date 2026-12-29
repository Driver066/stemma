import { history as edits, undoDepth } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { MarkdownHistory } from '../../src/renderer/src/notebook/markdownHistory'

describe('tasks in a rendered notebook cell', () => {
  it('changes just the marker of the requested task and remembers each change separately', () => {
    const history = new MarkdownHistory()
    const source = 'Heading\r\n\r\n> 1. [ ] repeat\n> 2. [X] repeat'
    const next = history.toggle('a', source, 3)!
    expect(next).toBe(source.replace('[ ]', '[x]'))
    const last = history.toggle('a', next, 4)!
    expect(last).toBe(next.replace('[X]', '[ ]'))
    expect(undoDepth(history.get('a', last)!)).toBe(2)
    expect(history.get('b', last)).toBeUndefined()
    expect(history.get('a', next)).toBeUndefined()
    history.forget('a')
    expect(history.get('a', last)).toBeUndefined()
  })

  it('preserves edited cells when a long source view closes all its editors', () => {
    const history = new MarkdownHistory()
    const next = history.toggle('a', '- [ ] one', 1)!
    const untouched = EditorState.create({ doc: '## Test', extensions: edits() })
    for (let i = 0; i < 80; i++) history.save(String(i), untouched)
    expect(undoDepth(history.get('a', next)!)).toBe(1)
    expect(history.get('0', '## Test')).toBeUndefined()
  })

  it('ignores invalid line numbers and brackets inside prose', () => {
    const history = new MarkdownHistory()
    for (const line of [0, 1, 2, 1.1, 3, NaN]) {
      expect(history.toggle('a', 'Text - [ ] task\n- [x]ample', line)).toBeNull()
    }
    expect(history.get('a', '')).toBeUndefined()
  })
})
