import { searchTerms, termRanges } from './searchTerms'

/**
 * Reads the parts of a docstring or a doc comment, so that a function's
 * card can show its parameters, what it returns and its examples apart
 * from the prose. Google, NumPy and reStructuredText docstrings are read,
 * and Doxygen or Javadoc comments in C and C++.
 */

export interface DocItem {
  /** A parameter's or an exception's name; absent for what a function returns. */
  name?: string
  type?: string
  text: string
}

export interface FunctionDoc {
  /** The first paragraph. */
  summary: string
  params: DocItem[]
  returns: DocItem[]
  raises: DocItem[]
  /** Examples as code: doctest sessions, or the lines under an Examples heading. */
  examples: string[]
  /** The rest, as Markdown: notes and any part that is not read on its own. */
  details: string
}

type Section = 'params' | 'returns' | 'raises' | 'examples' | 'notes'

const HEADINGS: Record<string, Section> = {
  args: 'params',
  arguments: 'params',
  parameters: 'params',
  params: 'params',
  'keyword args': 'params',
  'keyword arguments': 'params',
  'other parameters': 'params',
  returns: 'returns',
  return: 'returns',
  yields: 'returns',
  yield: 'returns',
  raises: 'raises',
  raise: 'raises',
  throws: 'raises',
  exceptions: 'raises',
  example: 'examples',
  examples: 'examples',
  note: 'notes',
  notes: 'notes',
  'see also': 'notes',
  warning: 'notes',
  warnings: 'notes',
  references: 'notes'
}

export function parseDoc(doc: string): FunctionDoc {
  const result: FunctionDoc = { summary: '', params: [], returns: [], raises: [], examples: [], details: '' }
  if (doc.trim() === '') return result
  const lines = doc.replace(/\r\n?/g, '\n').split('\n')
  const prose: string[] = []
  let section: Section | null = null
  // NumPy sections run to the next heading; Google ones end where the indent does.
  let numpySection = false
  let sectionLines: string[] = []

  const flush = (): void => {
    if (section !== null) readSection(section, sectionLines, result, prose, numpySection)
    section = null
    sectionLines = []
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()
    // A reStructuredText literal block of examples.
    if (line === 'Examples::' && lines[i + 1]?.trim() === '') {
      flush()
      const examples: string[] = []
      while (i + 1 < lines.length && /^(?:\s|$)/.test(lines[i + 1])) examples.push(lines[++i])
      readSection('examples', examples, result, prose)
      continue
    }
    // NumPy: a heading over a line of dashes.
    const underline = lines[i + 1]?.trim() ?? ''
    const numpy = /^-{3,}$/.test(underline) ? HEADINGS[trimmed.toLowerCase()] : undefined
    if (numpy) {
      flush()
      section = numpy
      numpySection = true
      i++
      continue
    }
    // Google: `Args:` alone on a line, not indented.
    const google = /^([A-Za-z][A-Za-z ]*):$/.exec(line)
    const googleSection = google ? HEADINGS[google[1].toLowerCase()] : undefined
    if (googleSection) {
      flush()
      section = googleSection
      numpySection = false
      continue
    }
    // reST fields and Doxygen commands are read line by line, wherever they are.
    const field = readField(line, lines, i)
    if (field) {
      flush()
      i = field.last
      if (field.section === 'summary') prose.push(field.item.text)
      else if (field.section === 'type') setType(result.params, field.item)
      else if (field.section === 'rtype') setReturnType(result, field.item.type ?? field.item.text)
      else result[field.section].push(field.item)
      continue
    }
    if (section !== null) {
      // A section ends at a line that is not indented after a blank line.
      if (
        !numpySection &&
        trimmed !== '' &&
        !/^\s/.test(line) &&
        sectionLines.length > 0 &&
        sectionLines[sectionLines.length - 1].trim() === '' &&
        section !== 'examples'
      ) {
        flush()
        prose.push(line)
        continue
      }
      sectionLines.push(line)
      continue
    }
    prose.push(line)
  }
  flush()

  // Doctest sessions in the prose are examples.
  const rest: string[] = []
  for (let i = 0; i < prose.length; i++) {
    if (/^\s*>>>/.test(prose[i])) {
      const session: string[] = []
      while (i < prose.length && prose[i].trim() !== '') session.push(prose[i++])
      result.examples.push(dedent(session).join('\n'))
      continue
    }
    rest.push(prose[i])
  }
  const paragraphs = trimBlank(rest).join('\n').split(/\n\s*\n/)
  result.summary = paragraphs[0]?.trim() ?? ''
  result.details = paragraphs.slice(1).join('\n\n').trim()
  return result
}

/** A line such as `:param x: text` or `@param x text`, with the lines that continue it. */
function readField(
  line: string,
  lines: string[],
  at: number
): { section: 'params' | 'returns' | 'raises' | 'summary' | 'type' | 'rtype'; item: DocItem; last: number } | null {
  const rest = (first: string): { text: string; last: number } => {
    const parts = [first.trim()]
    let last = at
    // Lines indented more continue the field; in Doxygen, any line until a blank one or the next command.
    const indent = line.length - line.trimStart().length
    const doxygen = /^\s*[@\\]/.test(line)
    while (last + 1 < lines.length) {
      const next = lines[last + 1]
      if (next.trim() === '' || /^\s*[:@\\]\w/.test(next)) break
      if (!doxygen && next.length - next.trimStart().length <= indent) break
      parts.push(next.trim())
      last++
    }
    return { text: parts.join(' ').trim(), last }
  }
  let match = /^\s*:(param|parameter|arg|argument|key|keyword)\s+(?:(.+?)\s+)?(\*{0,2}\w+):\s*(.*)$/.exec(line)
  if (match) {
    const { text, last } = rest(match[4])
    return { section: 'params', item: { name: match[3], ...(match[2] ? { type: match[2] } : {}), text }, last }
  }
  match = /^\s*:type\s+(\*{0,2}\w+):\s*(.*)$/.exec(line)
  if (match) return { section: 'type', item: { name: match[1], type: match[2].trim(), text: '' }, last: at }
  match = /^\s*:(returns?|yields?):\s*(.*)$/.exec(line)
  if (match) {
    const { text, last } = rest(match[2])
    return { section: 'returns', item: { text }, last }
  }
  match = /^\s*:rtype:\s*(.*)$/.exec(line)
  if (match) return { section: 'rtype', item: { type: match[1].trim(), text: '' }, last: at }
  match = /^\s*:(raises?|except|exception|throws)\s+([\w.]+):\s*(.*)$/.exec(line)
  if (match) {
    const { text, last } = rest(match[3])
    return { section: 'raises', item: { name: match[2], text }, last }
  }
  match = /^\s*[@\\]param(?:\[[a-z, ]+\])?\s+(<[\p{ID_Continue}$]+>|[\p{ID_Continue}$]+)\s*(.*)$/u.exec(line)
  if (match) {
    const { text, last } = rest(match[2])
    return { section: 'params', item: { name: match[1], text }, last }
  }
  match = /^\s*[@\\](?:returns?|retval|result)\s+(.*)$/.exec(line)
  if (match) {
    const { text, last } = rest(match[1])
    return { section: 'returns', item: { text }, last }
  }
  match = /^\s*[@\\](?:throws?|exception)\s+([\w:.]+)\s*(.*)$/.exec(line)
  if (match) {
    const { text, last } = rest(match[2])
    return { section: 'raises', item: { name: match[1], text }, last }
  }
  match = /^\s*[@\\]brief\s+(.*)$/.exec(line)
  if (match) {
    const { text, last } = rest(match[1])
    return { section: 'summary', item: { text }, last }
  }
  return null
}

function setType(params: DocItem[], typed: DocItem): void {
  const param = params.find((item) => item.name === typed.name)
  if (param) param.type = typed.type
  else params.push({ name: typed.name, type: typed.type, text: '' })
}

function setReturnType(doc: FunctionDoc, type: string): void {
  if (doc.returns.length > 0) doc.returns[0].type = type
  else doc.returns.push({ type, text: '' })
}

/** The lines of a Google or NumPy section, read into the doc. */
function readSection(section: Section, lines: string[], doc: FunctionDoc, prose: string[], numpy = false): void {
  const body = trimBlank(dedent(lines))
  if (body.length === 0) return
  // In NumPy style the type is flush left. A description can stand alone at its usual indent.
  if (numpy && section === 'returns' && lines.every((line) => !line || /^\s/.test(line))) {
    doc.returns.push({ text: body.join('\n') })
    return
  }
  if (section === 'examples') {
    doc.examples.push(body.join('\n'))
    return
  }
  if (section === 'notes') {
    prose.push('', ...body)
    return
  }
  const items: DocItem[] = []
  for (const line of body) {
    if (line.trim() === '') continue
    if (/^\s/.test(line) && items.length > 0) {
      const last = items[items.length - 1]
      last.text = last.text ? `${last.text} ${line.trim()}` : line.trim()
      continue
    }
    if (numpy && section === 'params' && !line.includes(':')) items.push({ name: line.trim(), text: '' })
    else if (numpy && section === 'returns' && !line.includes(':')) items.push({ type: line.trim(), text: '' })
    else items.push(readItem(line.trim(), section))
  }
  doc[section].push(...items)
}

/**
 * One item of a section: `name (type): text` in Google style, `name : type`
 * in NumPy style, or `type: text` for what is returned.
 */
function readItem(line: string, section: 'params' | 'returns' | 'raises'): DocItem {
  if (section === 'params') {
    let match = /^(\*{0,2}[\w.]+)\s*\(([^)]*)\)\s*:\s*(.*)$/.exec(line)
    if (match) return { name: match[1], type: match[2].trim(), text: match[3].trim() }
    match = /^(\*{0,2}[\w.]+(?:\s*,\s*\*{0,2}[\w.]+)*)\s+:\s*(.*)$/.exec(line)
    if (match) return { name: match[1], ...(match[2].trim() ? { type: match[2].trim() } : {}), text: '' }
    match = /^(\*{0,2}[\w.]+)\s*:\s*(.*)$/.exec(line)
    if (match) return { name: match[1], text: match[2].trim() }
    return { text: line }
  }
  if (section === 'raises') {
    const match = /^([\w.]+)\s*:\s*(.*)$/.exec(line)
    return match ? { name: match[1], text: match[2].trim() } : { name: line, text: '' }
  }
  // NumPy names what it returns as `name : type`; Google as `type: text`.
  let match = /^(\w+)\s+:\s*(.+)$/.exec(line)
  if (match) return { name: match[1], type: match[2].trim(), text: '' }
  match = /^([\w.[\], ]+?)\s*:\s*(.*)$/.exec(line)
  if (match && match[2] !== '') return { type: match[1].trim(), text: match[2].trim() }
  if (match) return { type: match[1].trim(), text: '' }
  return { text: line }
}

function dedent(lines: string[]): string[] {
  const indents = lines.filter((line) => line.trim() !== '').map((line) => line.length - line.trimStart().length)
  const common = indents.length > 0 ? Math.min(...indents) : 0
  return lines.map((line) => line.slice(common))
}

function trimBlank(lines: string[]): string[] {
  let start = 0
  let end = lines.length
  while (start < end && lines[start].trim() === '') start++
  while (end > start && lines[end - 1].trim() === '') end--
  return lines.slice(start, end)
}

/** Whether `query`'s words are all in the function's name, signature, file or documentation. */
export function matchesFunction(
  entry: { qualifiedName: string; signature: string; doc: string },
  path: string,
  query: string | readonly string[]
): boolean {
  const words = typeof query === 'string' ? searchTerms(query) : query
  if (words.length === 0) return true
  const haystack = `${entry.qualifiedName}\n${entry.signature}\n${entry.doc}\n${path}`.toLowerCase()
  return words.every((word) => haystack.includes(word))
}

/** Show a little of each matching line, even when the hit is buried in a parameter or example. */
export function functionPreview(doc: string, terms: readonly string[]): string {
  if (!doc) return ''
  const hits = terms.length ? termRanges(doc, terms, true) : []
  if (!hits.length) return parseDoc(doc).summary.split('\n')[0]

  const snippets: [number, number][] = []
  for (const [from, to] of hits) {
    let start = Math.max(from - 24, doc.lastIndexOf('\n', from) + 1)
    const newline = doc.indexOf('\n', to)
    let end = Math.min(to + 32, newline < 0 ? doc.length : newline)
    // Keep surrogate pairs together at the edges of the excerpt.
    if (/[\uDC00-\uDFFF]/.test(doc.charAt(start))) start--
    if (/[\uDC00-\uDFFF]/.test(doc.charAt(end))) end++
    const previous = snippets.at(-1)
    if (previous && previous[1] >= start) previous[1] = Math.max(previous[1], end)
    else snippets.push([start, end])
  }
  const start = snippets[0][0]
  const end = snippets[snippets.length - 1][1]
  const before = start > 0 && doc[start - 1] !== '\n' ? '…' : ''
  const after = end < doc.length && doc[end] !== '\n' ? '…' : ''
  return before + snippets.map(([from, to]) => doc.slice(from, to).trim()).join(' … ') + after
}
