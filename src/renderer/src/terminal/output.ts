import type { Terminal } from '@xterm/xterm'

/**
 * Unix canonical input echoes BS, space, BS once per erased UTF-8 character.
 * When the BS lands in the second cell of a wide glyph, xterm clears the
 * whole glyph on the space but leaves the cursor one column too far right.
 */
export function terminalWriter(terminal: Terminal) {
  let backspaces = 0
  let expected = ''
  let wide = false
  let pending: Promise<void> | undefined

  // Keep key presses, echo fragments and their acknowledgements in order
  // while waiting for xterm to parse the text before a cursor check.
  function enqueue(action: () => void | Promise<void>): void {
    const next = (pending ?? Promise.resolve()).then(action)
    pending = next
    void next.then(() => {
      if (pending === next) pending = undefined
    })
  }

  // Limit the correction to Backspace keys. Programs also use BS to redraw.
  terminal.onData((key) => {
    if (key === '\x7f') {
      enqueue(() => {
        backspaces++
      })
    }
  })

  const draw = (text: string) => new Promise<void>((resolve) => terminal.write(text, resolve))

  async function render(data: string): Promise<void> {
    while (data) {
      // The echo can be split across PTY reads. Show even a lone BS immediately.
      if (expected) {
        if (data === ' ' && expected === ' \b') {
          expected = '\b'
          return draw(data)
        }
        if (data.startsWith(expected)) {
          data = data.slice(expected.length)
          // Some line editors already erase both columns for one key.
          const alreadyDouble = backspaces === 0 && data.startsWith('\b \b')
          await draw(wide && !alreadyDouble ? expected + '\b' : expected)
        }
        expected = ''
      }

      if (!backspaces) break
      const index = data.search(/[\b\r\n\x1b]/)
      if (index < 0) break
      if (data[index] !== '\b') {
        // A new line or an application redraw ends any outstanding echo.
        backspaces = 0
        break
      }
      backspaces--
      await draw(data.slice(0, index + 1))
      data = data.slice(index + 1)
      const buffer = terminal.buffer.active
      const line = buffer.getLine(buffer.baseY + buffer.cursorY)
      wide = buffer.type === 'normal' && line?.getCell(buffer.cursorX)?.getWidth() === 0
      expected = ' \b'
    }
    if (data) await draw(data)
  }

  return (data: string, drawn?: () => void): void => {
    // Keep ordinary output on xterm's own write queue.
    if (!pending && !backspaces && !expected) return terminal.write(data, drawn)
    enqueue(async () => {
      await render(data)
      drawn?.()
    })
  }
}
