import { Terminal } from '@xterm/xterm'
import { expect, it } from 'vitest'
import { terminalWriter } from '../../src/renderer/src/terminal/output'

const erase = '\b \b'

async function screen(input: string, keys: number, ...chunks: string[]) {
  const terminal = new Terminal({ cols: 20, rows: 2 })
  const write = terminalWriter(terminal)
  try {
    write(input)
    for (let i = 0; i < keys; i++) terminal.input('\x7f')
    const drawn: number[] = []
    await Promise.all(chunks.map((chunk, index) => new Promise<void>((resolve) => {
      write(chunk, () => {
        drawn.push(index)
        resolve()
      })
    })))
    expect(drawn).toEqual(chunks.map((_, index) => index))
    const buffer = terminal.buffer.active
    return [buffer.getLine(buffer.cursorY)?.translateToString(true).trimEnd(), buffer.cursorX]
  } finally {
    terminal.dispose()
  }
}

it('erases mixed narrow and wide input in one batch', async () => {
  expect(await screen('年龄？嘻a', 2, erase + erase + '18')).toEqual(['年龄？18', 8])
  expect(await screen('>a嘻嘻', 2, erase + erase, 'b')).toEqual(['>ab', 3])
})

it('recognizes an erase echo split across writes without delaying a bare backspace', async () => {
  expect(await screen('>嘻', 1, '\b')).toEqual(['>嘻', 2])
  expect(await screen('>嘻', 1, '\b', ' ', '\b18')).toEqual(['>18', 3])
  expect(await screen('>嘻', 1, '\b ', '\b', '18')).toEqual(['>18', 3])
})

it('leaves program output, cursor movement and alternate-screen drawing alone', async () => {
  expect(await screen('>嘻', 0, erase + 'x')).toEqual(['> x', 3])
  expect(await screen('>嘻', 1, '\b\b  \b\bx')).toEqual(['>x', 2])
  expect(await screen('\x1b[?1049h>嘻', 1, erase + 'x')).toEqual(['> x', 3])
  expect(await screen('>', 1, '\r\n>嘻' + erase + 'x')).toEqual(['> x', 3])
})

it('counts a second erase from the line editor only once at every PTY split', async () => {
  const output = erase + erase + 'x'
  for (let i = 0; i < output.length; i++) {
    expect(await screen('>嘻', 1, output.slice(0, i), output.slice(i))).toEqual(['>x', 2])
  }
  expect(await screen('>嘻', 1, ...output)).toEqual(['>x', 2])
})

it('handles a run of queued keys whether the program erases characters or columns', async () => {
  for (const [input, cells] of [['>a嘻', 3], ['>嘻a', 3], ['>嘻嘻', 4]] as const) {
    for (const count of [2, cells]) {
      const output = erase.repeat(count) + 'x'
      expect(await screen(input, 2, output)).toEqual(['>x', 2])
      expect(await screen(input, 2, ...output)).toEqual(['>x', 2])
    }
  }
})
