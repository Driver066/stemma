import { parse } from 'yaml'
import type { Formula, FormulaForm, FormulaPack, FormulaSymbol, Localized } from './model'
import { same, STATEMENT_KINDS } from './model'
import type { StatementKind } from './model'

/**
 * Reads a formula pack, a YAML file such as `formulas/mechanics.yaml`:
 *
 *     id: mechanics
 *     name: { en: Mechanics, zh: 力学 }
 *     formulas:
 *       - id: newton-second-law
 *         name: { en: Newton's second law, zh: 牛顿第二定律 }
 *         aliases: [F=ma, 牛二]
 *         latex: \vec{F} = m\vec{a}
 *         symbols:
 *           \vec{F}: net force | 合力 [N]
 *           m: mass | 质量 [kg]
 *           g: gravitational acceleration | 重力加速度 = 9.81 [m/s^2]
 *
 * A formula has `latex` for one way of writing it or `forms` for several,
 * each with a `latex` and an optional `label`. A theorem or a definition
 * has a `kind` and a `statement` in words and `$math$`, and may have
 * forms too. A symbol's text is its
 * meaning in English and Chinese, then for a constant `= value`, then the
 * unit in brackets. Any text can be a plain string, which serves both
 * languages. See formulas/README.md.
 */

export class PackError extends Error {}

type Raw = Record<string, unknown>

function isObject(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, where: string): string {
  if (typeof value === 'number') return String(value)
  if (typeof value !== 'string' || value.trim() === '') throw new PackError(`${where}: expected text`)
  return value.trim()
}

function localized(value: unknown, where: string): Localized {
  if (isObject(value)) {
    const en = text(value.en, `${where}.en`)
    return { en, zh: value.zh === undefined ? en : text(value.zh, `${where}.zh`) }
  }
  return same(text(value, where))
}

function list(value: unknown, where: string): unknown[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new PackError(`${where}: expected a list`)
  return value
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Reads `meaning | 含义 = value [unit]`, where all but the meaning may be left out. */
function symbolFromText(latex: string, raw: unknown, where: string): FormulaSymbol {
  let rest = text(raw, where)
  const symbol: FormulaSymbol = { latex, meaning: same('') }
  const unit = /\s*\[([^\]]+)\]$/.exec(rest)
  if (unit) {
    symbol.unit = unit[1].trim()
    rest = rest.slice(0, unit.index)
  }
  const value = /\s*=\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)$/i.exec(rest)
  if (value) {
    symbol.value = Number(value[1])
    rest = rest.slice(0, value.index)
  }
  const [en, zh] = rest.split('|').map((part) => part.trim())
  if (!en) throw new PackError(`${where}: expected a meaning`)
  symbol.meaning = { en, zh: zh || en }
  return symbol
}

function symbolsOf(raw: unknown, where: string): FormulaSymbol[] {
  if (isObject(raw)) {
    return Object.entries(raw).map(([latex, value]) => symbolFromText(latex, value, `${where}.${latex}`))
  }
  return list(raw, where).map((symbol, i) => symbolOf(symbol, `${where}[${i}]`))
}

function symbolOf(raw: unknown, where: string): FormulaSymbol {
  if (!isObject(raw)) throw new PackError(`${where}: expected a symbol`)
  const meaning = raw.meaning !== undefined ? localized(raw.meaning, `${where}.meaning`) : localized({ en: raw.en, zh: raw.zh }, where)
  const symbol: FormulaSymbol = { latex: text(raw.latex, `${where}.latex`), meaning }
  if (raw.unit !== undefined) symbol.unit = text(raw.unit, `${where}.unit`)
  if (raw.value !== undefined) {
    if (typeof raw.value !== 'number' || !Number.isFinite(raw.value)) {
      throw new PackError(`${where}.value: expected a number`)
    }
    symbol.value = raw.value
  }
  return symbol
}

function formOf(raw: unknown, where: string): FormulaForm {
  if (!isObject(raw)) return { latex: text(raw, where) }
  const form: FormulaForm = { latex: text(raw.latex, `${where}.latex`) }
  if (raw.label !== undefined) form.label = localized(raw.label, `${where}.label`)
  return form
}

function formulaOf(raw: unknown, pack: string, where: string): Formula {
  if (!isObject(raw)) throw new PackError(`${where}: expected a formula`)
  const id = text(raw.id, `${where}.id`)
  if (!ID.test(id)) throw new PackError(`${where}.id: use lower-case words joined by hyphens`)
  const forms =
    raw.forms !== undefined
      ? list(raw.forms, `${where}.forms`).map((form, i) => formOf(form, `${where}.forms[${i}]`))
      : raw.latex !== undefined
        ? [{ latex: text(raw.latex, `${where}.latex`) }]
        : []
  const kind = raw.kind === undefined ? undefined : text(raw.kind, `${where}.kind`)
  if (kind !== undefined && !(STATEMENT_KINDS as readonly string[]).includes(kind)) {
    throw new PackError(`${where}.kind: one of ${STATEMENT_KINDS.join(', ')}`)
  }
  const statement = raw.statement === undefined ? undefined : localized(raw.statement, `${where}.statement`)
  if ((kind === undefined) !== (statement === undefined)) throw new PackError(`${where}: a theorem or definition needs both kind and statement`)
  if (forms.length === 0 && !statement) throw new PackError(`${where}: needs latex or forms`)
  const formula: Formula = {
    id: `${pack}/${id}`,
    name: localized(raw.name, `${where}.name`),
    aliases: list(raw.aliases, `${where}.aliases`).map((alias, i) => text(alias, `${where}.aliases[${i}]`)),
    forms,
    symbols: symbolsOf(raw.symbols, `${where}.symbols`),
    source: { kind: 'builtin', pack }
  }
  if (raw.note !== undefined) formula.note = localized(raw.note, `${where}.note`)
  if (kind && statement) {
    formula.kind = kind as StatementKind
    formula.statement = statement
  }
  return formula
}

/** Reads a pack. Throws a PackError that says where, if something in it is wrong. */
export function parsePack(source: string, fileName = 'pack'): FormulaPack {
  let raw: unknown
  try {
    raw = parse(source)
  } catch (error) {
    throw new PackError(`${fileName}: ${(error as Error).message}`)
  }
  if (!isObject(raw)) throw new PackError(`${fileName}: expected a pack`)
  const id = text(raw.id, `${fileName}: id`)
  if (!ID.test(id)) throw new PackError(`${fileName}: id: use lower-case words joined by hyphens`)
  const formulas = list(raw.formulas, `${fileName}: formulas`).map((formula, i) =>
    formulaOf(formula, id, `${fileName}: formulas[${i}]`)
  )
  const seen = new Set<string>()
  for (const formula of formulas) {
    if (seen.has(formula.id)) throw new PackError(`${fileName}: ${formula.id} is there twice`)
    seen.add(formula.id)
  }
  return { id, name: localized(raw.name, `${fileName}: name`), formulas }
}
