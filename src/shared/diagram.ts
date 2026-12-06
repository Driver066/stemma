/**
 * Commutative diagrams written as tikz-cd writes them, in a ```tikzcd
 * block:
 *
 *     A \arrow[r, "f"] \arrow[d, "g"'] & B \arrow[d, "h"] \\
 *     C \arrow[r, "k"'] & D
 *
 * Cells are split by `&` and rows by `\\`. An arrow is written in the cell
 * it starts from, with the way to its end as letters (`r`, `dl`, `rr`),
 * labels in quotes (a `'` after the quotes puts it on the other side), and
 * the tikz-cd styles most diagrams use: `hook`, `two heads`, `tail`,
 * `dashed`, `dotted`, `equal`, `Rightarrow`, `no head` or `dash`, `mapsto`,
 * `bend left`, `bend right`, `shift left`, `shift right`, `phantom` and
 * `description`. The block is drawn here, and an export to LaTeX takes it
 * as it is, with the tikz-cd package.
 */

export interface DiagramLabel {
  latex: string
  /** On the right of the arrow, going from its start, rather than the left. */
  swap: boolean
  /** On the arrow, with the line broken under it. */
  description: boolean
  /** Where along the arrow, from 0 at its start to 1 at its end. */
  at: number
}

export interface DiagramArrow {
  from: [number, number]
  to: [number, number]
  labels: DiagramLabel[]
  head: 'arrow' | 'two heads' | 'none' | 'double'
  tail: 'none' | 'hook' | 'hook-other' | 'tail' | 'mapsto'
  line: 'solid' | 'dashed' | 'dotted' | 'double' | 'none'
  /** Degrees the arrow bends to the left; negative is to the right. */
  bend: number
  /** How far the arrow is moved to its left, in arrow widths; negative is to the right. */
  shift: number
}

export interface Diagram {
  /** The cells' math, row by row. */
  rows: string[][]
  arrows: DiagramArrow[]
  /** Space between rows and between columns, in em. */
  rowSep: number
  columnSep: number
  /** What could not be read, as written. */
  problems: string[]
}

export function isDiagramFence(info: string): boolean {
  return info.trim().split(/[\s{]/)[0].toLowerCase() === 'tikzcd'
}

const SEPARATIONS: Record<string, number> = { tiny: 0.8, small: 1.8, scriptsize: 1.3, normal: 2.8, large: 4, huge: 5.5 }

/** Splits at `sep` where no bracket or quote is open. */
function splitTop(text: string, sep: string): string[] {
  const out: string[] = []
  let depth = 0
  let quoted = false
  let start = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '\\' && !text.startsWith(sep, index)) {
      index++
      continue
    }
    if (char === '"') quoted = !quoted
    else if (!quoted && (char === '{' || char === '[')) depth++
    else if (!quoted && (char === '}' || char === ']')) depth--
    else if (!quoted && depth === 0 && text.startsWith(sep, index)) {
      out.push(text.slice(start, index))
      start = index + sep.length
      index += sep.length - 1
    }
  }
  out.push(text.slice(start))
  return out
}

/** The bracket group that starts at `open`, without its brackets, and where it ends. */
function bracketed(text: string, open: number): { inside: string; end: number } | null {
  if (text[open] !== '[') return null
  let depth = 0
  let quoted = false
  for (let index = open; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') {
      index++
      continue
    }
    if (char === '"') quoted = !quoted
    else if (quoted) continue
    else if (char === '[' || char === '{') depth++
    else if ((char === ']' || char === '}') && --depth === 0) return { inside: text.slice(open + 1, index), end: index + 1 }
  }
  return null
}

const ARROW = /\\(?:arrow|ar)(?![a-zA-Z])\s*/g
/** The short forms `\rar`, `\dar` and the like that older tikz-cd had. */
const SHORT = /\\([rldu]{1,2})ar(?![a-zA-Z])\s*/g

function readArrow(options: string, at: [number, number], problems: string[]): DiagramArrow | null {
  const arrow: DiagramArrow = { from: at, to: at, labels: [], head: 'arrow', tail: 'none', line: 'solid', bend: 0, shift: 0 }
  let way = ''
  for (const raw of splitTop(options, ',')) {
    const option = raw.trim()
    if (option === '') continue
    const label = /^"((?:[^"\\]|\\.)*)"\s*('?)\s*(.*)$/s.exec(option)
    if (label) {
      const rest = label[3].replace(/^\{|\}$/g, '').trim()
      arrow.labels.push({
        latex: label[1],
        swap: label[2] === "'" || /\bswap\b|'/.test(rest),
        description: /\bdescription\b/.test(rest),
        at: /\bnear start\b/.test(rest) ? 0.25 : /\bnear end\b/.test(rest) ? 0.75 : /\bvery near start\b/.test(rest) ? 0.12 : 0.5
      })
      continue
    }
    if (/^[rlud]+$/.test(option)) {
      way = option
      continue
    }
    const named = /^(?:from|to)\s*=\s*(.*)$/.exec(option)
    if (named) {
      problems.push(option)
      continue
    }
    const bend = /^bend\s+(left|right)(?:\s*=\s*(-?\d+(?:\.\d+)?))?$/.exec(option)
    if (bend) {
      const angle = bend[2] !== undefined ? Number(bend[2]) : 30
      arrow.bend = bend[1] === 'left' ? angle : -angle
      continue
    }
    const shift = /^shift\s+(left|right)(?:\s*=\s*(-?\d+(?:\.\d+)?))?$/.exec(option)
    if (shift) {
      const amount = shift[2] !== undefined ? Number(shift[2]) : 1
      arrow.shift = shift[1] === 'left' ? amount : -amount
      continue
    }
    switch (option) {
      case 'hook':
      case 'hookrightarrow':
        arrow.tail = 'hook'
        break
      case "hook'":
        arrow.tail = 'hook-other'
        break
      case 'two heads':
      case '->>':
      case 'twoheadrightarrow':
        arrow.head = 'two heads'
        break
      case 'tail':
      case '>->':
      case 'rightarrowtail':
        arrow.tail = 'tail'
        break
      case 'dashed':
      case 'dashrightarrow':
        arrow.line = 'dashed'
        break
      case 'dotted':
        arrow.line = 'dotted'
        break
      case 'equal':
      case 'equals':
      case '=':
        arrow.line = 'double'
        arrow.head = 'none'
        break
      case 'Rightarrow':
      case 'Longrightarrow':
      case 'Rightarrow, ':
        arrow.line = 'double'
        arrow.head = 'double'
        break
      case 'no head':
      case 'dash':
      case '-':
      case 'no tail':
        if (option !== 'no tail') arrow.head = 'none'
        break
      case 'mapsto':
      case '|->':
        arrow.tail = 'mapsto'
        break
      case 'phantom':
        arrow.line = 'none'
        arrow.head = 'none'
        break
      case 'swap':
        for (const each of arrow.labels) each.swap = !each.swap
        break
      case "'":
        break
      case 'description':
        for (const each of arrow.labels) each.description = true
        break
      case '->':
      case 'rightarrow':
      case 'to':
      case 'thick':
      case 'thin':
        break
      default:
        problems.push(option)
    }
  }
  if (way === '') {
    problems.push(`\\arrow[${options}]`)
    return null
  }
  let [row, column] = at
  for (const step of way) {
    if (step === 'r') column++
    else if (step === 'l') column--
    else if (step === 'd') row++
    else row--
  }
  arrow.to = [row, column]
  return arrow
}

/** Reads a ```tikzcd block. */
export function readDiagram(source: string): Diagram {
  const problems: string[] = []
  let text = source.replace(/(^|[^\\])%.*$/gm, '$1').trim()
  // The environment around it may be written or left out.
  text = text.replace(/^\\begin\s*\{tikzcd\}/, '').replace(/\\end\s*\{tikzcd\}\s*$/, '').trim()
  let rowSep = SEPARATIONS.normal
  let columnSep = SEPARATIONS.normal + 0.8
  const settings = bracketed(text, 0)
  if (settings) {
    for (const raw of splitTop(settings.inside, ',')) {
      const setting = /^\s*(row|column)?\s*sep\s*=\s*(\w+|[\d.]+\s*(?:em|cm|pt|mm|ex)?)\s*$/.exec(raw)
      if (!setting) continue
      const value = toEm(setting[2])
      if (value === null) continue
      if (setting[1] !== 'column') rowSep = value
      if (setting[1] !== 'row') columnSep = value
    }
    text = text.slice(settings.end).trim()
  }
  const rows: string[][] = []
  const arrows: DiagramArrow[] = []
  const rowTexts = splitTop(text, '\\\\')
  rowTexts.forEach((rowText, row) => {
    const cells: string[] = []
    splitTop(rowText, '&').forEach((cellText, column) => {
      let math = ''
      let index = 0
      const pattern = new RegExp(`${ARROW.source}|${SHORT.source}`, 'g')
      for (let match = pattern.exec(cellText); match; match = pattern.exec(cellText)) {
        math += cellText.slice(index, match.index)
        let end = match.index + match[0].length
        const group = bracketed(cellText, end)
        let options = group ? group.inside : ''
        if (group) end = group.end
        // `\rar{f}` is `\arrow[r, "f"]`.
        if (match[1]) {
          const label = /^\s*\{([^{}]*)\}/.exec(cellText.slice(end))
          options = [match[1], options, label ? `"${label[1]}"` : ''].filter(Boolean).join(', ')
          if (label) end += label[0].length
        }
        const arrow = readArrow(options, [row, column], problems)
        if (arrow) arrows.push(arrow)
        index = end
        pattern.lastIndex = end
      }
      math += cellText.slice(index)
      cells.push(math.trim())
    })
    // A row that is only a line break at the end is no row; an empty one between others is.
    if (row === rowTexts.length - 1 && row > 0 && cells.length === 1 && cells[0] === '' && !arrows.some((arrow) => arrow.from[0] === row)) return
    rows.push(cells)
  })
  const width = Math.max(1, ...rows.map((cells) => cells.length))
  for (const cells of rows) while (cells.length < width) cells.push('')
  // An arrow to a place outside the grid cannot be drawn.
  const inside = ([row, column]: [number, number]): boolean => row >= 0 && row < rows.length && column >= 0 && column < width
  const drawn = arrows.filter((arrow) => {
    if (inside(arrow.to)) return true
    problems.push(`\\arrow → (${arrow.to[0] + 1}, ${arrow.to[1] + 1})`)
    return false
  })
  return { rows, arrows: drawn, rowSep, columnSep, problems }
}

function toEm(value: string): number | null {
  if (value in SEPARATIONS) return SEPARATIONS[value]
  const size = /^([\d.]+)\s*(em|cm|pt|mm|ex)?$/.exec(value.trim())
  if (!size) return null
  const number = Number(size[1])
  switch (size[2]) {
    case 'cm':
      return number * 2.37
    case 'mm':
      return number * 0.237
    case 'pt':
      return number / 10
    case 'ex':
      return number * 0.43
    default:
      return number
  }
}

const escapeAttribute = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

/**
 * A diagram as HTML: its cells in a grid, typeset with `tex`, and its
 * labels, to be placed, with the arrows, by `layoutDiagram` once the page
 * has laid the cells out.
 */
export function diagramHtml(diagram: Diagram, tex: (latex: string) => string): string {
  const columns = diagram.rows[0]?.length ?? 1
  const cells = diagram.rows
    .flatMap((cells, row) =>
      cells.map((latex, column) => `<div class="diagram-cell" data-cell="${row},${column}">${latex ? `<span class="diagram-node">${tex(latex)}</span>` : ''}</div>`)
    )
    .join('')
  const labels = diagram.arrows
    .flatMap((arrow, index) =>
      arrow.labels.map((label, at) => `<span class="diagram-label${label.description ? ' diagram-label-on' : ''}" data-label="${index},${at}">${tex(label.latex)}</span>`)
    )
    .join('')
  const style = `grid-template-columns: repeat(${columns}, auto); column-gap: ${diagram.columnSep}em; row-gap: ${diagram.rowSep}em`
  return (
    `<div class="diagram" data-arrows="${escapeAttribute(JSON.stringify(diagram.arrows))}">` +
    `<div class="diagram-grid" style="${style}">${cells}</div>${labels}</div>`
  )
}
