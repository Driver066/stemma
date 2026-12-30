/** Offsets refer to the editor's LF-normalized text, including the quotes. */
interface Field {
  from: number
  to: number
  value: string
  quoted: boolean
}

interface Table {
  separator: ',' | '\t'
  rows: Field[][]
  width: number
  end: number
  finalBreak: boolean
}

// Bound the full rectangular grid, including empty cells in ragged rows.
export const maxTableLength = 500_000
export const maxTableCells = 5000

/** Parse without trimming, typing values, or assuming the first row is a header. */
export function parseDelimited(text: string, separator: Table['separator']): Table | 'large' | 'invalid' {
  if (text.length > maxTableLength) return 'large'
  const rows: Field[][] = []
  let width = 0
  let pos = text.startsWith('\uFEFF') ? 1 : 0
  do {
    const fields: Field[] = []
    do {
      const from = pos
      const quoted = text[pos] === '"'
      if (quoted) {
        pos++
        for (;;) {
          const quote = text.indexOf('"', pos)
          if (quote < 0) return 'invalid'
          pos = quote + 1
          if (text[pos] !== '"') break
          pos++ // Doubled quote inside a quoted field.
        }
        if (pos < text.length && text[pos] !== separator && text[pos] !== '\n') return 'invalid'
      } else {
        while (pos < text.length && text[pos] !== separator && text[pos] !== '\n') {
          if (text[pos] === '"') return 'invalid'
          pos++
        }
      }
      const value = quoted ? text.slice(from + 1, pos - 1).replaceAll('""', '"') : text.slice(from, pos)
      fields.push({ from, to: pos, value, quoted })
      width = Math.max(width, fields.length)
      if (width * (rows.length + 1) > maxTableCells) return 'large'
      if (text[pos] !== separator) break
      pos++
    } while (true)
    rows.push(fields)
    pos++
  } while (pos < text.length)
  return { separator, rows, width, end: text.length, finalBreak: text.endsWith('\n') }
}

/** Replace just one field. A missing cell only pads its own row when edited. */
export function editField(table: Table, row: number, column: number, value: string) {
  const fields = table.rows[row]
  const field = fields[column]
  const from = field?.from ?? fields[fields.length - 1].to
  const padding = table.separator.repeat(Math.max(0, column - fields.length + 1))
  // Clearing the only field of the last row must not turn it into a final newline.
  const emptyLast = !value && row > 0 && column === 0 && fields.length === 1 && field.to === table.end
  const quote = field?.quoted || emptyLast || value.includes(table.separator) || /["\n]/.test(value)
  const encoded = quote ? '"' + value.replaceAll('"', '""') + '"' : value
  return { from, to: field?.to ?? from, insert: padding + encoded }
}

export function appendRow(table: Table) {
  const emptyRow = table.separator.repeat(table.width - 1)
  // An empty, single-field final row without a trailing newline needs explicit quotes.
  return { from: table.end, insert: table.finalBreak ? emptyRow + '\n' : '\n' + (emptyRow || '""') }
}

export function appendColumn(table: Table) {
  return table.rows.map((fields) => ({
    from: fields[fields.length - 1].to,
    insert: table.separator.repeat(table.width + 1 - fields.length)
  }))
}
