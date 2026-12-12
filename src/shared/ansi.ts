/**
 * Text written for a terminal, as a terminal would show it: the colors and
 * weights of its escape sequences (as IPython's tracebacks, pytest, rich or
 * colorama write them), a carriage return going back to the start of the
 * line, as progress bars use it, and a backspace moving back a character.
 */

/**
 * A color: 0–15 is one of the terminal's own sixteen, which the page draws
 * in the colors of its theme; a string is an exact CSS color, from the 256
 * colors or 24-bit color.
 */
export type AnsiColor = number | string

export interface AnsiStyle {
  fg?: AnsiColor
  bg?: AnsiColor
  bold?: boolean
  dim?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  inverse?: boolean
}

export interface AnsiRun {
  text: string
  style: AnsiStyle
}

/** CSI (as `ESC[31m`) and OSC (as a window title or a link) sequences. */
const SEQUENCE = /\u001b\[([0-?]*)([ -/]*)([@-~])|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-Z\\-_]/y

/** The 256 colors past the first sixteen: a 6×6×6 cube, then 24 grays. */
function color256(index: number): AnsiColor | undefined {
  if (!Number.isInteger(index) || index < 0 || index > 255) return undefined
  if (index < 16) return index
  if (index < 232) {
    const n = index - 16
    const level = (value: number): number => (value === 0 ? 0 : 55 + value * 40)
    return `rgb(${level(Math.floor(n / 36))}, ${level(Math.floor(n / 6) % 6)}, ${level(n % 6)})`
  }
  const gray = 8 + (index - 232) * 10
  return `rgb(${gray}, ${gray}, ${gray})`
}

/** A color given as `5;n` or `2;r;g;b` after 38 or 48; returns how many numbers it took. */
function extendedColor(codes: number[], at: number): [AnsiColor | undefined, number] {
  if (codes[at] === 5) return [color256(codes[at + 1]), 2]
  if (codes[at] === 2) {
    const [r, g, b] = codes.slice(at + 1, at + 4)
    const ok = [r, g, b].every((value) => Number.isInteger(value) && value >= 0 && value <= 255)
    return [ok ? `rgb(${r}, ${g}, ${b})` : undefined, 4]
  }
  return [undefined, 1]
}

/** The style after a Select Graphic Rendition sequence (`ESC[…m`). */
function applySgr(style: AnsiStyle, parameters: string): AnsiStyle {
  const number = (part: string): number => (part === '' ? 0 : Number(part))
  // Parameters are separated by ';'. One written with ':' carries its own
  // subparameters, as `38:2::255:0:0` (a color, with an empty color space)
  // or `4:3` (a curly underline), and is read as a whole.
  const groups = parameters === '' ? ['0'] : parameters.split(';')
  let next: AnsiStyle = { ...style }
  // Plain codes waiting to be applied, in order with the groups between them.
  let codes: number[] = []
  for (const group of groups) {
    if (!group.includes(':')) {
      codes.push(number(group))
      continue
    }
    next = applyCodes(next, codes)
    codes = []
    const [head, ...rest] = group.split(':').map(number)
    if (head === 38 || head === 48) {
      const components = rest[0] === 2 && rest.length >= 5 ? [2, ...rest.slice(2, 5)] : rest
      const [color] = extendedColor(components, 0)
      if (color !== undefined) next[head === 38 ? 'fg' : 'bg'] = color
    } else if (head === 4) {
      if (rest[0] === 0) delete next.underline
      else next.underline = true
    } else if (head !== 58) {
      next = applyCodes(next, [head])
    }
  }
  return applyCodes(next, codes)
}

/** The style after plain SGR codes, separated by ';'. */
function applyCodes(style: AnsiStyle, codes: number[]): AnsiStyle {
  let next: AnsiStyle = { ...style }
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i]
    if (code === 0) next = {}
    else if (code === 1) next.bold = true
    else if (code === 2) next.dim = true
    else if (code === 3) next.italic = true
    else if (code === 4) next.underline = true
    else if (code === 7) next.inverse = true
    else if (code === 9) next.strike = true
    else if (code === 21 || code === 22) {
      delete next.bold
      delete next.dim
    } else if (code === 23) delete next.italic
    else if (code === 24) delete next.underline
    else if (code === 27) delete next.inverse
    else if (code === 29) delete next.strike
    else if (code >= 30 && code <= 37) next.fg = code - 30
    else if (code >= 90 && code <= 97) next.fg = code - 90 + 8
    else if (code === 39) delete next.fg
    else if (code >= 40 && code <= 47) next.bg = code - 40
    else if (code >= 100 && code <= 107) next.bg = code - 100 + 8
    else if (code === 49) delete next.bg
    else if (code === 38 || code === 48 || code === 58) {
      // 58 is the underline's color, which is not drawn; its numbers are still taken.
      const [color, used] = extendedColor(codes, i + 1)
      i += used
      if (color !== undefined && code !== 58) next[code === 38 ? 'fg' : 'bg'] = color
    }
  }
  return next
}

/** One string per style, so that a style seen before is found at once. */
function styleKey(style: AnsiStyle): string {
  const flags = [style.bold, style.dim, style.italic, style.underline, style.strike, style.inverse]
  return `${style.fg ?? ''}|${style.bg ?? ''}|${flags.map((flag) => (flag ? 1 : 0)).join('')}`
}

/** The farthest a cursor-position sequence may move along a line, so that a huge one cannot fill memory. */
const MAX_COLUMN = 1000

/**
 * Text as a terminal shows it, in runs of one style each. Lines end with
 * '\n' inside the runs; sequences that move the cursor elsewhere than the
 * start of its line are left out.
 */
export function ansiRuns(text: string): AnsiRun[] {
  // Each line is the characters on it and the style each was written in.
  const styles: AnsiStyle[] = [{}]
  const known = new Map<string, number>([[styleKey({}), 0]])
  let style = 0
  const lines: { chars: string[]; styles: number[] }[] = [{ chars: [], styles: [] }]
  let line = lines[0]
  let column = 0

  const write = (char: string): void => {
    if (column < line.chars.length) {
      line.chars[column] = char
      line.styles[column] = style
    } else {
      line.chars.push(char)
      line.styles.push(style)
    }
    column++
  }

  let i = 0
  while (i < text.length) {
    const char = text[i]
    if (char === '\u001b') {
      SEQUENCE.lastIndex = i
      const match = SEQUENCE.exec(text)
      if (!match) {
        i++
        continue
      }
      i = SEQUENCE.lastIndex
      const [, parameters, intermediates, final] = match
      if (final === 'm' && !intermediates && !parameters?.startsWith('?')) {
        const next = applySgr(styles[style], parameters ?? '')
        const key = styleKey(next)
        let id = known.get(key)
        if (id === undefined) {
          id = styles.push(next) - 1
          known.set(key, id)
        }
        style = id
      } else if (final === 'K') {
        // Erase in line: to its end (0), to the cursor (1) or all of it (2).
        const mode = Number(parameters || 0)
        if (mode === 0) {
          line.chars.length = Math.min(line.chars.length, column)
          line.styles.length = line.chars.length
        } else if (mode === 2) {
          // The cursor stays where it is, after the blanks.
          line.chars = new Array<string>(column).fill(' ')
          line.styles = new Array<number>(column).fill(0)
        } else if (mode === 1) {
          for (let c = 0; c <= Math.min(column, line.chars.length - 1); c++) {
            line.chars[c] = ' '
            line.styles[c] = 0
          }
        }
      } else if (final === 'G') {
        column = Math.min(MAX_COLUMN, Math.max(0, (Number(parameters) || 1) - 1))
        while (line.chars.length < column) {
          line.chars.push(' ')
          line.styles.push(0)
        }
      }
      continue
    }
    if (char === '\n') {
      line = { chars: [], styles: [] }
      lines.push(line)
      column = 0
    } else if (char === '\r') {
      if (text[i + 1] !== '\n') column = 0
    } else if (char === '\b') {
      column = Math.max(0, column - 1)
    } else if (char !== '\u0007') {
      write(char)
    }
    i++
  }

  const runs: AnsiRun[] = []
  const add = (piece: string, id: number): void => {
    const last = runs[runs.length - 1]
    if (last && last.style === styles[id]) last.text += piece
    else runs.push({ text: piece, style: styles[id] })
  }
  lines.forEach((each, index) => {
    for (let c = 0; c < each.chars.length; c++) add(each.chars[c], each.styles[c])
    if (index < lines.length - 1) {
      const last = runs[runs.length - 1]
      if (last) last.text += '\n'
      else runs.push({ text: '\n', style: styles[0] })
    }
  })
  return runs
}

/** Text as a terminal shows it, without its colors. */
export function ansiPlain(text: string): string {
  return ansiRuns(text)
    .map((run) => run.text)
    .join('')
}
