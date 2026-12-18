import type { Tree } from '@lezer/common'

interface Span {
  from: number
  to: number
}

/**
 * Read the literal parts of Python strings in order, with f-string expressions
 * left to the Python highlighter. Lezer knows the extent of quoted, hex,
 * Unicode and named escapes, but stops at the first digit of an octal escape.
 */
export function pythonEscapes(tree: Tree): (text: string, start: number) => Span[] {
  const octal = /\\[0-7]{1,3}/y
  const terminal = /\\(?:0?33|x1[bB]|u001[bB]|U0000001[bB])\[[0-9;:?]*(?:[A-Za-z]|$)/y
  const command = /\\{1,2}[A-Za-z]+/y
  const afterField = new Set<number>()

  return (text, start) => {
    const ranges: Span[] = []
    // In f"\033[{code}m", color the two literal parts, leaving {code} alone.
    if (afterField.delete(start)) {
      const end = /^[0-9;:?]*[A-Za-z]/.exec(text)
      if (end) ranges.push({ from: 0, to: end[0].length })
    }
    if (!text.includes('\\')) return ranges

    let mathEnd = -1
    const tokens = /\$\$?|\\/g
    for (let match; (match = tokens.exec(text)); ) {
      const from = match.index
      if (match[0] !== '\\') {
        if (from > mathEnd) mathEnd = text.indexOf(match[0], tokens.lastIndex)
        continue
      }
      const node = tree.resolveInner(start + from, 1)
      command.lastIndex = terminal.lastIndex = octal.lastIndex = from
      let to: number
      // A raw string has no Python escapes, but a raw docstring can still contain math.
      if (from < mathEnd && command.test(text)) to = command.lastIndex
      else if (node.name !== 'Escape' || node.from !== start + from) continue
      else if (terminal.test(text)) {
        to = terminal.lastIndex
        if (!/[A-Za-z]/.test(text[to - 1])) {
          const field = node.nextSibling
          if (field?.name === 'FormatReplacement' && field.from === start + to) afterField.add(field.to)
          else to = text.indexOf('[', from)
        }
      } else if (octal.test(text)) to = octal.lastIndex
      else to = node.to - start
      ranges.push({ from, to })
      tokens.lastIndex = to
    }
    return ranges
  }
}
