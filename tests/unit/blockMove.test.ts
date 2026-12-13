import { describe, expect, it } from 'vitest'
import { isNoMove, moveBlock } from '../../src/shared/blockMove'
import type { DropPlace, MovedBlock } from '../../src/shared/blockMove'

const move = (text: string, block: MovedBlock, place: DropPlace): string | null => {
  const result = moveBlock(text.split('\n'), block, place)
  return result ? result.lines.join('\n') : null
}
const top = (first: number, last = first): MovedBlock => ({ kind: 'block', first, last, indent: 0 })
const item = (first: number, last: number, indent = 0): MovedBlock => ({ kind: 'item', first, last, indent })

describe('moving a block of a note', () => {
  const note = '# Title\n\nFirst paragraph.\n\nSecond paragraph\nover two lines.\n\nLast.\n'

  it('moves a paragraph before another, keeping blank lines between', () => {
    expect(move(note, top(4, 5), { line: 2, indent: 0 })).toBe('# Title\n\nSecond paragraph\nover two lines.\n\nFirst paragraph.\n\nLast.\n')
  })

  it('moves a paragraph down, and to the end of the note', () => {
    expect(move(note, top(2), { line: 7, indent: 0 })).toBe('# Title\n\nSecond paragraph\nover two lines.\n\nFirst paragraph.\n\nLast.\n')
    expect(move(note, top(2), { line: 9, indent: 0 })).toBe('# Title\n\nSecond paragraph\nover two lines.\n\nLast.\n\nFirst paragraph.\n')
  })

  it('moves the last block up, keeping the note’s last line break', () => {
    expect(move(note, top(7), { line: 0, indent: 0 })).toBe('Last.\n\n# Title\n\nFirst paragraph.\n\nSecond paragraph\nover two lines.\n')
  })

  it('puts a blank line in after a block that had none before the place', () => {
    expect(move('# Title\nText.\n\nMoved.', top(3), { line: 1, indent: 0 })).toBe('# Title\n\nMoved.\n\nText.')
  })

  it('does nothing where the block already is', () => {
    const lines = note.split('\n')
    expect(isNoMove(lines, top(4, 5), { line: 4, indent: 0 })).toBe(true)
    expect(isNoMove(lines, top(4, 5), { line: 5, indent: 0 })).toBe(true)
    expect(isNoMove(lines, top(4, 5), { line: 7, indent: 0 })).toBe(true)
    expect(move(note, top(4, 5), { line: 7, indent: 0 })).toBeNull()
  })
})

describe('moving an item of a list', () => {
  const list = '- a\n- b\n  - b1\n  - b2\n- c\n'

  it('moves an item with what is under it', () => {
    expect(move(list, item(1, 3), { line: 5, indent: 0 })).toBe('- a\n- c\n- b\n  - b1\n  - b2\n')
    expect(move(list, item(4, 4), { line: 0, indent: 0 })).toBe('- c\n- a\n- b\n  - b1\n  - b2\n')
  })

  it('takes the depth of its new place', () => {
    expect(move(list, item(4, 4), { line: 3, indent: 2 })).toBe('- a\n- b\n  - b1\n  - c\n  - b2\n')
    expect(move(list, item(2, 2, 2), { line: 0, indent: 0 })).toBe('- b1\n- a\n- b\n  - b2\n- c\n')
  })

  it('numbers numbered lists again', () => {
    expect(move('1. a\n2. b\n3. c\n', item(2, 2), { line: 0, indent: 0 })).toBe('1. c\n2. a\n3. b\n')
    expect(move('3) a\n4) b\n   - x\n5) c\n', item(0, 0), { line: 4, indent: 0 })).toBe('3) b\n   - x\n4) c\n5) a\n')
  })

  it('moves what is under an item along when its number changes width', () => {
    expect(move('8. a\n9. b\n   - child\n10. c\n', item(3, 3), { line: 0, indent: 0 })).toBe('8. c\n9. a\n10. b\n    - child\n')
    expect(move('9. a\n10. b\n    more of b\n', item(0, 0), { line: 3, indent: 0 })).toBe('9. b\n   more of b\n10. a\n')
  })

  it('leaves the numbers of another list alone', () => {
    expect(move('1. a\n2. b\n\n- divider\n\n20. c\n21. d', item(1, 1), { line: 0, indent: 0 })).toBe('1. b\n2. a\n\n- divider\n\n20. c\n21. d')
    expect(move('1. a\n2. b\n1) c\n2) d', item(0, 0), { line: 2, indent: 0, end: true })).toBe('1. b\n2. a\n1) c\n2) d')
  })

  it('leaves the next list alone when the item was the only one of its list', () => {
    expect(move('1. only\n\n20) c\n21) d\n\n- x', item(0, 0), { line: 5, indent: 0 })).toBe('\n20) c\n21) d\n\n1. only\n- x')
  })

  it('takes the blank of its new place as written, tabs too', () => {
    expect(move('- a\n\t- b\n- c', item(2, 2), { line: 1, indent: 1, prefix: '\t' })).toBe('- a\n\t- c\n\t- b')
    expect(move('- a\n  - b\n    more\n- c', item(1, 2, 2), { line: 3, indent: 0, prefix: '' })).toBe('- a\n- b\n  more\n- c')
  })

  it('does not drop an item at the end of its own sublist', () => {
    expect(move('10. a\n    - aa\n11. b', item(0, 1), { line: 2, indent: 4 })).toBeNull()
  })

  it('keeps the start of a list when an item goes to its end, before a list of another kind', () => {
    expect(move('1. a\n2. b\n20) c\n21) d', item(0, 0), { line: 2, indent: 0, end: true })).toBe('1. b\n2. a\n20) c\n21) d')
    // Before the first item of the other list, it joins that list, with its kind of marker.
    expect(move('1. a\n2. b\n20) c\n21) d', item(0, 0), { line: 2, indent: 0 })).toBe('1. b\n20) a\n21) c\n22) d')
    expect(move('- a\n- b\n\n* c', item(0, 0), { line: 3, indent: 0 })).toBe('- b\n\n* a\n* c')
  })

  it('numbers the list it left from an item it kept, not the list after it', () => {
    expect(move('1. a\n2. b\n20) c\n21) d\n\n- x', item(1, 1), { line: 5, indent: 0 })).toBe('1. a\n20) c\n21) d\n\n2. b\n- x')
  })

  it('keeps a line that goes on with an item’s text in the list', () => {
    expect(move('1. a\ncontinuation\n2. b\n3. c', item(0, 1), { line: 4, indent: 0, end: true })).toBe('1. b\n2. c\n3. a\ncontinuation')
  })

  it('numbers the sublist it joins after the list it left moved it', () => {
    expect(move('9. a\n10. b\n    1. child\n    2. child2', item(0, 0), { line: 2, indent: 4 })).toBe('9. b\n   1. a\n   2. child\n   3. child2')
  })

  it('numbers the list it left too', () => {
    const text = '1. a\n2. b\n3. c\n\nText\n\n- x\n'
    expect(move(text, item(0, 0), { line: 6, indent: 0 })).toBe('1. b\n2. c\n\nText\n\n1. a\n- x\n')
  })

  it('does not drop an item into itself', () => {
    expect(move(list, item(1, 3), { line: 3, indent: 2 })).toBeNull()
    expect(move(list, item(1, 3), { line: 4, indent: 0 })).toBeNull()
  })
})
