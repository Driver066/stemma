import { describe, expect, it } from 'vitest'
import { ansiPlain, ansiRuns, AnsiStream } from '../../src/shared/ansi'

describe('terminal text', () => {
  it('splits text into runs by the colors and weights it asks for', () => {
    expect(ansiRuns('\u001b[1;32m✓ passed\u001b[0m and \u001b[31mred\u001b[39m')).toEqual([
      { text: '✓ passed', style: { bold: true, fg: 2 } },
      { text: ' and ', style: {} },
      { text: 'red', style: { fg: 1 } }
    ])
  })

  it('knows bright, 256 and 24-bit colors, backgrounds and resets of one property', () => {
    expect(ansiRuns('\u001b[91;44ma\u001b[49mb')).toEqual([
      { text: 'a', style: { fg: 9, bg: 4 } },
      { text: 'b', style: { fg: 9 } }
    ])
    expect(ansiRuns('\u001b[38;5;196mx')[0].style.fg).toBe('rgb(255, 0, 0)')
    expect(ansiRuns('\u001b[38;5;3mx')[0].style.fg).toBe(3)
    expect(ansiRuns('\u001b[38;5;244mx')[0].style.fg).toBe('rgb(128, 128, 128)')
    expect(ansiRuns('\u001b[48;2;10;20;30mx')[0].style.bg).toBe('rgb(10, 20, 30)')
    // Colors written with ':' subparameters, with or without a color space.
    expect(ansiRuns('\u001b[1m\u001b[38:2::255:0:0mred')[0].style).toEqual({ bold: true, fg: 'rgb(255, 0, 0)' })
    expect(ansiRuns('\u001b[48:2:0:128:0mx')[0].style).toEqual({ bg: 'rgb(0, 128, 0)' })
    // An underline color is not drawn, and its numbers are not read as other codes.
    expect(ansiRuns('\u001b[1;31m\u001b[58;2;0;255;0mx')[0].style).toEqual({ bold: true, fg: 1 })
    expect(ansiRuns('\u001b[58;5;32;4mx')[0].style).toEqual({ underline: true })
    expect(ansiRuns('\u001b[38:5:9;4:3mx')[0].style).toEqual({ fg: 9, underline: true })
    expect(ansiRuns('\u001b[1;31m\u001b[0;38:2::0:0:255;1mx')[0].style).toEqual({ fg: 'rgb(0, 0, 255)', bold: true })
    expect(ansiRuns('\u001b[3;4;9mx\u001b[23;24;29my')).toEqual([
      { text: 'x', style: { italic: true, underline: true, strike: true } },
      { text: 'y', style: {} }
    ])
    expect(ansiRuns('\u001b[1;2mx\u001b[22my')).toEqual([
      { text: 'x', style: { bold: true, dim: true } },
      { text: 'y', style: {} }
    ])
  })

  it('reads an IPython traceback line', () => {
    const line = '\u001b[31m---> \u001b[39m\u001b[32m1\u001b[39m \u001b[32;43m1\u001b[39;49m/\u001b[32m0\u001b[39m'
    expect(ansiPlain(line)).toBe('---> 1 1/0')
    expect(ansiRuns(line).map((run) => run.style.fg)).toEqual([1, 2, undefined, 2, undefined, 2])
  })

  it('goes back to the start of a line on a carriage return, keeping colors', () => {
    expect(ansiPlain('10%\r50%\r100%\ndone')).toBe('100%\ndone')
    expect(ansiPlain('abc\rX')).toBe('Xbc')
    expect(ansiPlain('a\r\nb')).toBe('a\nb')
    expect(ansiRuns('\u001b[31mabc\u001b[0m\rX')).toEqual([
      { text: 'X', style: {} },
      { text: 'bc', style: { fg: 1 } }
    ])
  })

  it('moves back a character on a backspace, and erases lines', () => {
    expect(ansiPlain('ab\bc')).toBe('ac')
    expect(ansiPlain('long line\r\u001b[Kshort')).toBe('short')
    expect(ansiPlain('abcdef\u001b[3G\u001b[0Kx')).toBe('abx')
    // Erasing the whole line leaves the cursor where it was.
    expect(ansiPlain('abc\u001b[2Kd')).toBe('   d')
    expect(ansiPlain('abc\r\u001b[2Kd')).toBe('d')
    expect(ansiPlain('abcd\u001b[3G\u001b[1Kx')).toBe('  xd')
    // A huge cursor position does not fill memory with spaces.
    expect(ansiPlain('\u001b[999999999Gx').length).toBeLessThanOrEqual(1001)
  })

  it('reads long plain output quickly', () => {
    const line = 'step 12345: loss = 0.0123456789, accuracy = 0.987654321\n'
    const text = line.repeat(100_000)
    const start = performance.now()
    expect(ansiPlain(text)).toBe(text)
    expect(ansiRuns(text)).toHaveLength(1)
    expect(performance.now() - start).toBeLessThan(1000)
  })

  it('reads many distinct colors quickly', () => {
    let text = ''
    for (let i = 0; i < 20000; i++) text += `\u001b[38;2;${i % 256};${(i >> 8) % 256};7m#`
    const start = performance.now()
    const runs = ansiRuns(text)
    expect(runs).toHaveLength(20000)
    expect(runs[300].style).toEqual({ fg: 'rgb(44, 1, 7)' })
    expect(performance.now() - start).toBeLessThan(2000)
  })

  it('leaves out sequences it does not draw', () => {
    expect(ansiPlain('\u001b]0;title\u0007a\u001b[?25lb\u001b[2Ac\u0007')).toBe('abc')
    expect(ansiPlain('\u001b]8;;https://example.com\u001b\\link\u001b]8;;\u001b\\')).toBe('link')
    expect(ansiPlain('dangling \u001b')).toBe('dangling ')
  })
})

describe('a growing terminal stream', () => {
  it('has the same runs after every split, including incomplete escapes, line edits and styles across lines', () => {
    const text = 'one\n\n\x1b[1;32mgreen\n\nagain\r\x1b[31mnew\b!\x1b[K\n\x1b[0mplain\n\x1b]0;title\x07end\r\n🚀\n'
    const stream = new AnsiStream()
    const previous = []
    for (let i = 0; i <= text.length; i++) {
      const prefix = text.slice(0, i)
      const runs = stream.read(prefix)
      expect(runs).toEqual(ansiRuns(prefix))
      previous.push(runs)
    }
    previous.forEach((runs, i) => expect(runs).toEqual(ansiRuns(text.slice(0, i))))
  })

  it('forgets replaced output and preserves the color after erased or empty lines', () => {
    const stream = new AnsiStream()
    for (const text of ['a\n', 'a\n\x1b[31m1\r\x1b[K\n', 'a\n\x1b[31m1\r\x1b[K\n2', 'a\nb', '', '\n\n', '\n\nhello']) {
      expect(stream.read(text)).toEqual(ansiRuns(text))
    }
  })
})
