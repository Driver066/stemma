import type { Formula, FormulaForm, FormulaSymbol, StatementKind } from './model'
import { same, STATEMENT_KINDS } from './model'

/**
 * Reads the user's own formulas from their notes. A formula is a callout of
 * the type `formula`, which Obsidian shows like any other callout:
 *
 *     > [!formula] Newton's second law
 *     > aliases: F=ma, 牛二
 *     > $$\vec{F} = m\vec{a}$$
 *     > - $m$: mass [kg]
 *     > - $\vec{a}$: acceleration [m/s^2]
 *     > Holds in an inertial frame.
 *
 * The title is the name. Each formula shown on its own, between `$$`, is a
 * way of writing it; if there is none, the math in the lines that are not
 * symbols is used. A list item that starts with math names a symbol, and a
 * unit may follow in square brackets. Any other line is a note.
 *
 * Theorems and definitions in notes, as `> [!theorem] Cauchy–Schwarz`,
 * are found too: the callout's text is what they state.
 */

const START = new RegExp(String.raw`^((?:\s*>)+)\s*\[!(formula|${STATEMENT_KINDS.join('|')})\][+-]?\s*(.*)$`, 'i')
/** A title that only says what kind of statement it is, as `Theorem 2`. */
const BARE_TITLE = /^(?:theorem|lemma|proposition|corollary|definition|定理|引理|命题|推论|定义)?\s*[\d.]*\s*[:：]?$/i
const NAME_LENGTH = 60
const START_ANYWHERE = new RegExp(String.raw`\[!(?:formula|${STATEMENT_KINDS.join('|')})\]`, 'i')
const ALIASES = /^(?:aliases|alias|别名)\s*[:：]\s*(.*)$/i
const SYMBOL = /^[-*+]\s+\$([^$]+)\$\s*(?:[:：\-–—=]\s*)?(.*)$/
const UNIT = /\s*\[([^\]]+)\]\s*$/

function depthOf(prefix: string): number {
  return (prefix.match(/>/g) ?? []).length
}

/** The line's text inside `depth` levels of `>`, or null if it is not that deep. */
function inside(line: string, depth: number): string | null {
  let rest = line
  for (let level = 0; level < depth; level++) {
    const match = /^\s*>\s?/.exec(rest)
    if (!match) return null
    rest = rest.slice(match[0].length)
  }
  return rest
}

function symbolOf(math: string, rest: string): FormulaSymbol {
  const unit = UNIT.exec(rest)
  const meaning = (unit ? rest.slice(0, unit.index) : rest).trim()
  const symbol: FormulaSymbol = { latex: math.trim(), meaning: same(meaning) }
  if (unit) symbol.unit = unit[1].trim()
  return symbol
}

function parseCallout(title: string, body: string[], path: string, line: number): Formula | null {
  const aliases: string[] = []
  const symbols: FormulaSymbol[] = []
  const display: FormulaForm[] = []
  const inline: FormulaForm[] = []
  const notes: string[] = []

  for (let index = 0; index < body.length; index++) {
    const text = body[index].trim()
    if (text === '') continue
    const aliasLine = ALIASES.exec(text)
    if (aliasLine) {
      aliases.push(...aliasLine[1].split(/[,，、;；]/).map((alias) => alias.trim()).filter(Boolean))
      continue
    }
    const symbol = SYMBOL.exec(text)
    if (symbol) {
      symbols.push(symbolOf(symbol[1], symbol[2]))
      continue
    }
    if (text.startsWith('$$')) {
      // Math on its own, on one line or spread over several.
      let source = text.slice(2)
      let end = source.indexOf('$$')
      while (end === -1 && index + 1 < body.length) {
        index++
        source += `\n${body[index]}`
        end = source.indexOf('$$')
      }
      const latex = (end === -1 ? source : source.slice(0, end)).trim()
      if (latex) display.push({ latex })
      continue
    }
    const math = [...text.matchAll(/(?<!\$)\$([^$]+)\$(?!\$)/g)].map((match) => match[1].trim())
    inline.push(...math.filter(Boolean).map((latex) => ({ latex })))
    notes.push(text)
  }

  const forms = display.length > 0 ? display : inline
  if (forms.length === 0) return null
  const name = title.trim() || forms[0].latex
  const formula: Formula = {
    id: `note:${path}:${line}`,
    name: same(name),
    aliases,
    forms,
    symbols,
    source: { kind: 'note', path, line }
  }
  if (notes.length > 0 && display.length > 0) formula.note = same(notes.join('\n'))
  return formula
}

/** A theorem or a definition in a note: its text is the statement, its display math the forms. */
function parseStatement(kind: StatementKind, title: string, body: string[], path: string, line: number): Formula | null {
  const aliases: string[] = []
  const lines: string[] = []
  for (const raw of body) {
    const aliasLine = ALIASES.exec(raw.trim())
    if (aliasLine) aliases.push(...aliasLine[1].split(/[,，、;；]/).map((alias) => alias.trim()).filter(Boolean))
    else lines.push(raw.trimEnd())
  }
  const statement = lines.join('\n').trim()
  if (!statement) return null
  const forms = [...statement.matchAll(/\$\$([\s\S]+?)\$\$/g)].map((match) => ({ latex: match[1].trim() })).filter((form) => form.latex)
  let name = title.trim()
  if (BARE_TITLE.test(name)) {
    // `Theorem 2` says little: the start of what it states says more.
    const first = statement
      .replace(/\$\$[\s\S]*?\$\$/g, ' ')
      .replace(/\$([^$]+)\$/g, '$1')
      .replace(/[*_`]/g, '')
      .split('\n')
      .map((part) => part.trim())
      .find(Boolean)
    const start = first && first.length > NAME_LENGTH ? `${first.slice(0, NAME_LENGTH)}…` : first
    name = [name, start].filter(Boolean).join(': ') || kind
  }
  return {
    id: `note:${path}:${line}`,
    name: same(name),
    aliases,
    forms,
    symbols: [],
    kind,
    statement: same(statement),
    source: { kind: 'note', path, line }
  }
}

/** The formulas, theorems and definitions in the text of a note at `path`. */
export function formulasInNote(path: string, text: string): Formula[] {
  if (!START_ANYWHERE.test(text)) return []
  const lines = text.split(/\r\n|\r|\n/)
  const formulas: Formula[] = []
  let insideCode = false
  for (let index = 0; index < lines.length; index++) {
    // Callouts shown as an example inside a code block are not formulas.
    if (/^\s*(```|~~~)/.test(lines[index])) insideCode = !insideCode
    if (insideCode) continue
    const start = START.exec(lines[index])
    if (!start) continue
    const depth = depthOf(start[1])
    const body: string[] = []
    let next = index + 1
    for (; next < lines.length; next++) {
      const content = inside(lines[next], depth)
      if (content === null) break
      body.push(content)
    }
    const kind = start[2].toLowerCase()
    const formula =
      kind === 'formula'
        ? parseCallout(start[3], body, path, index + 1)
        : parseStatement(kind as StatementKind, start[3], body, path, index + 1)
    if (formula) formulas.push(formula)
    index = next - 1
  }
  return formulas
}
