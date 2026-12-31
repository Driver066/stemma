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
  const runs: AnsiRun[] = []
  appendLines(runs, {}, text)
  return runs
}

/**
 * One terminal display. The kernel can append to its previous text, replace
 * it, or clear it. A newline seals everything through it: carriage returns,
 * backspaces and partial escape sequences affect only the unfinished line.
 * Keep that line out of the cache, but carry the current style across lines.
 */
export class AnsiStream {
  private prefix = ''
  private style: AnsiStyle = {}
  private completed: AnsiRun[] = []

  read(text: string): AnsiRun[] {
    if (!text.startsWith(this.prefix)) {
      this.prefix = ''
      this.style = {}
      this.completed = []
    }
    const end = text.lastIndexOf('\n') + 1
    if (end > this.prefix.length) {
      this.style = appendLines(this.completed, this.style, text.slice(this.prefix.length, end))
      this.prefix = text.slice(0, end)
    }
    const runs = this.completed.slice()
    if (end < text.length) appendLines(runs, this.style, text.slice(end))
    return runs
  }
}

/** Append without mutating a previous result's last run when its style continues. */
function appendLines(runs: AnsiRun[], initial: AnsiStyle, text: string): AnsiStyle {
  const styles: AnsiStyle[] = []
  const known = new Map<string, number>()
  const styleId = (style: AnsiStyle): number => {
    const key = styleKey(style)
    const id = known.get(key)
    if (id !== undefined) return id
    known.set(key, styles.length)
    return styles.push(style) - 1
  }
  styleId({}) // Erased columns always use the default style (0).
  const previous = runs.at(-1)
  if (previous) {
    styles[styleId(previous.style)] = previous.style
    runs[runs.length - 1] = { ...previous }
  }
  let style = styleId(initial)
  const add = (piece: string, id: number): void => {
    if (piece === '') return
    const last = runs[runs.length - 1]
    if (last && last.style === styles[id]) last.text += piece
    else runs.push({ text: piece, style: styles[id] })
  }

  const lines = text.split('\n')
  lines.forEach((source, index) => {
    if (index > 0) add('\n', style)
    // A line with nothing a terminal acts on is shown as it is, in one piece.
    if (!/[\u001b\r\b\u0007]/.test(source)) {
      add(source, style)
      return
    }
    // Otherwise each character on the line is kept with the style it was written in.
    let chars: string[] = []
    let ids: number[] = []
    let column = 0
    const write = (char: string): void => {
      if (column < chars.length) {
        chars[column] = char
        ids[column] = style
      } else {
        chars.push(char)
        ids.push(style)
      }
      column++
    }
    let i = 0
    while (i < source.length) {
      const char = source[i]
      if (char === '\u001b') {
        SEQUENCE.lastIndex = i
        const match = SEQUENCE.exec(source)
        if (!match) {
          i++
          continue
        }
        i = SEQUENCE.lastIndex
        const [, parameters, intermediates, final] = match
        if (final === 'm' && !intermediates && !parameters?.startsWith('?')) {
          style = styleId(applySgr(styles[style], parameters ?? ''))
        } else if (final === 'K') {
          // Erase in line: from the cursor to its end (0), from its start
          // through the cursor (1), or all of it (2); the cursor stays.
          const mode = Number(parameters || 0)
          if (mode === 0) {
            chars.length = Math.min(chars.length, column)
            ids.length = chars.length
          } else if (mode === 2) {
            chars = new Array<string>(column).fill(' ')
            ids = new Array<number>(column).fill(0)
          } else if (mode === 1) {
            for (let c = 0; c <= Math.min(column, chars.length - 1); c++) {
              chars[c] = ' '
              ids[c] = 0
            }
          }
        } else if (final === 'G') {
          column = Math.min(MAX_COLUMN, Math.max(0, (Number(parameters) || 1) - 1))
          while (chars.length < column) {
            chars.push(' ')
            ids.push(0)
          }
        }
        continue
      }
      if (char === '\r') {
        // Back to the start of the line, unless it ends the line (\r\n).
        if (i < source.length - 1) column = 0
      } else if (char === '\b') {
        column = Math.max(0, column - 1)
      } else if (char !== '\u0007') {
        write(char)
      }
      i++
    }
    // Runs of one style, joined at once rather than a character at a time.
    let from = 0
    for (let c = 1; c <= chars.length; c++) {
      if (c === chars.length || ids[c] !== ids[from]) {
        add(chars.slice(from, c).join(''), ids[from])
        from = c
      }
    }
  })
  return styles[style]
}

/** Text as a terminal shows it, without its colors. */
export function ansiPlain(text: string): string {
  return ansiRuns(text)
    .map((run) => run.text)
    .join('')
}
