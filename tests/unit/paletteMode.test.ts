import { describe, expect, it } from 'vitest'
import { paletteMode } from '../../src/shared/commandSearch'
import { fileAtLine } from '../../src/shared/fileSearch'

describe('the prefixes of the command palette', () => {
  it('picks what the box finds by the first character', () => {
    expect(paletteMode('scjg')).toEqual({ mode: 'commands', rest: 'scjg' })
    expect(paletteMode('>scjg')).toEqual({ mode: 'commands', rest: 'scjg' })
    expect(paletteMode('#physics')).toEqual({ mode: 'tags', rest: 'physics' })
    expect(paletteMode(':42')).toEqual({ mode: 'line', rest: '42' })
  })

  it('takes the full-width forms a Chinese input method types', () => {
    expect(paletteMode('》算出').mode).toBe('commands')
    expect(paletteMode('＃物理').mode).toBe('tags')
    expect(paletteMode('：12').mode).toBe('line')
  })
})

describe('a file name with a line', () => {
  it('reads the line and the column', () => {
    expect(fileAtLine('notes.md:42')).toEqual({ name: 'notes.md', line: 42 })
    expect(fileAtLine('lab/report:7:3')).toEqual({ name: 'lab/report', line: 7, column: 3 })
    expect(fileAtLine('笔记：12')).toEqual({ name: '笔记', line: 12 })
  })

  it('leaves names without a line alone', () => {
    expect(fileAtLine('notes.md')).toBeNull()
    expect(fileAtLine(':42')).toBeNull()
    expect(fileAtLine('notes:0')).toBeNull()
    expect(fileAtLine('time 10:30')).toEqual({ name: 'time 10', line: 30 })
  })
})
