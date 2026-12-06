import { writtenSignificance } from '../formulas/significance'

/**
 * An ICE table: an equilibrium, what is put in, and its constant, worked
 * out to what is there at equilibrium. Written in a ```ice block:
 *
 *     HA(aq) <=> H+(aq) + A-(aq)
 *     I: 0.10, 0, 0
 *     Ka = 1.8e-5
 *
 * The first line is the reaction, written as in `\ce{}`. The `I:` line has
 * a starting amount for each species, in its order; pure solids and
 * liquids, marked (s) or (l), are left out of the constant and need none,
 * as does water. The constant is K, Kc, Kp, Ka, Kb, Ksp or Kw, written as
 * `1.8e-5` or `1.8 \times 10^{-5}`.
 */

export interface IceSpecies {
  /** As written, without its count. */
  formula: string
  /** Its count in the reaction: negative for reactants. */
  count: number
  /** What is put in; null for a pure solid or liquid, left out of K. */
  initial: number | null
  /** The amount put in as written, for its significant figures. */
  initialText?: string
}

export type IceProblem =
  | { kind: 'no-reaction' }
  | { kind: 'no-initial' }
  | { kind: 'initial-count'; expected: number; found: number }
  | { kind: 'no-constant' }
  | { kind: 'bad-value'; text: string }
  | { kind: 'no-solution' }

export interface IceTable {
  /** The reaction as written, for `\ce{}`. */
  reaction: string
  species: IceSpecies[]
  /** The name of the constant as written, as `Ka`. */
  constantName: string
  constant: number
  /** The change: each species changes by its count times x. */
  x: number
  /** What is there at equilibrium; null for those left out. */
  equilibrium: (number | null)[]
  /** pH, when H⁺ or H₃O⁺ or OH⁻ is in the table. */
  pH: number | null
  pOH: number | null
  /** How large x is next to the smallest amount it is taken from, when that is small: the 5 % rule. */
  fraction: number | null
  /** The significant figures of what was given, the fewest: what the results keep. */
  figures: number
}

export type IceResult = { kind: 'table'; table: IceTable } | { kind: 'problem'; problem: IceProblem; line: number }

const INITIAL = /^\s*(?:I|initial|init|初始|起始)\s*[:：]\s*(.*)$/i
const CONSTANT = /^\s*(K(?:_?\{?(?:a|b|c|p|sp|w|eq|f|d)\}?)?|K_?\{?\w+\}?)\s*=\s*(.+)$/

/** Reads a number as written in a note: `0.10`, `1.8e-5`, `1.8 \times 10^{-5}`, `1.8×10^-5`. */
export function readAmount(text: string): number | null {
  const cleaned = text
    .trim()
    .replace(/\$/g, '')
    .replace(/\\,|\s+/g, '')
    .replace(/\\times|\\cdot|×|·|\*/g, 'x')
  const scientific = /^([+-]?\d*\.?\d+)x10\^\{?([+-−]?\d+)\}?$/.exec(cleaned)
  if (scientific) return Number(scientific[1]) * 10 ** Number(scientific[2].replace('−', '-'))
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(cleaned)) return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

/** The significant figures of an amount as written: those of `1.8` in `1.8e-5`. */
export function amountFigures(text: string): number {
  const mantissa = text
    .trim()
    .replace(/\$/g, '')
    .replace(/\\,|\s+/g, '')
    .split(/e|\\times|\\cdot|×|·|\*/i)[0]
  return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(mantissa) ? writtenSignificance(mantissa).figures : Infinity
}

interface Term {
  formula: string
  count: number
}

/**
 * The terms of a reaction, `HA(aq) + H2O(l) <=> H3O+(aq) + A-(aq)`: what
 * is on each side of its arrow, with its count. Formulas are taken as
 * written, so `HA` and `A-` do.
 */
export function reactionTerms(text: string): { left: Term[]; right: Term[] } | null {
  const arrow = /\s(?:<=>|<->|<-->|⇌|->|→|=)\s/.exec(` ${text} `)
  if (!arrow) return null
  const padded = ` ${text} `
  const side = (part: string): Term[] | null => {
    const terms: Term[] = []
    for (const raw of part.split(/\s\+\s/)) {
      const term = raw.trim()
      if (term === '') return null
      const match = /^(\d+\/\d+|\d*\.?\d+)?\s*(\S.*)$/.exec(term)
      if (!match) return null
      const [top, bottom] = (match[1] ?? '1').split('/')
      const count = Number(top) / Number(bottom ?? 1)
      if (!(count > 0)) return null
      terms.push({ formula: match[2].trim(), count })
    }
    return terms
  }
  const left = side(padded.slice(0, arrow.index))
  const right = side(padded.slice(arrow.index + arrow[0].length))
  return left && right ? { left, right } : null
}

/** Whether a species is a pure solid or liquid, or water as the solvent, which an equilibrium constant leaves out. */
function leftOut(formula: string): boolean {
  return /\((?:s|l|cr)\)\}?$/.test(formula) || formula === 'H2O'
}

/** The body of a species without its state, to tell H⁺ from H₃O⁺. */
function bare(formula: string): string {
  return formula.replace(/_?\{?\((?:aq|s|l|g|cr)\)\}?$/, '').replace(/[{}^]/g, '')
}

export function readIce(source: string): IceResult {
  const lines = source.split('\n')
  let reactionLine = -1
  let reaction: ReturnType<typeof reactionTerms> = null
  let initialText: string | null = null
  let initialLine = -1
  let constantName = ''
  let constantText: string | null = null
  let constantLine = -1
  for (const [index, raw] of lines.entries()) {
    const line = raw.replace(/(^|\s)#.*$/, '').trim()
    if (line === '') continue
    const initial = INITIAL.exec(line)
    const constant = CONSTANT.exec(line)
    if (initial) {
      initialText = initial[1]
      initialLine = index
    } else if (constant && !/<|->/.test(line)) {
      constantName = constant[1].replace(/[_{}]/g, '')
      constantText = constant[2]
      constantLine = index
    } else if (!reaction) {
      reaction = reactionTerms(line.replace(/^\\ce\{(.*)\}$/, '$1'))
      reactionLine = index
      if (!reaction)
        return {
          kind: 'problem',
          problem: { kind: 'no-reaction' },
          line: index
        }
    }
  }
  if (!reaction) return { kind: 'problem', problem: { kind: 'no-reaction' }, line: 0 }
  if (initialText === null)
    return {
      kind: 'problem',
      problem: { kind: 'no-initial' },
      line: reactionLine
    }
  if (constantText === null)
    return {
      kind: 'problem',
      problem: { kind: 'no-constant' },
      line: reactionLine
    }

  const all = [...reaction.left.map((term) => ({ term, sign: -1 })), ...reaction.right.map((term) => ({ term, sign: 1 }))]
  const kept = all.filter(({ term }) => !leftOut(term.formula))
  const cells = initialText
    .split(/[,，;；]/.test(initialText) ? /[,，;；]/ : /\s+/)
    .map((cell) => cell.trim())
    .filter((cell) => cell !== '')
  // A value for every species, or only for those in the constant.
  const forAll = cells.length === all.length
  if (!forAll && cells.length !== kept.length) {
    return {
      kind: 'problem',
      problem: {
        kind: 'initial-count',
        expected: kept.length,
        found: cells.length
      },
      line: initialLine
    }
  }
  const species: IceSpecies[] = []
  let cell = 0
  for (const { term, sign } of all) {
    const count = sign * term.count
    if (leftOut(term.formula)) {
      if (forAll) cell++
      species.push({ formula: term.formula, count, initial: null })
      continue
    }
    const text = cells[cell++]
    const value = readAmount(text.replace(/^[-–—]$/, '0'))
    if (value === null || value < 0)
      return {
        kind: 'problem',
        problem: { kind: 'bad-value', text },
        line: initialLine
      }
    species.push({
      formula: term.formula,
      count,
      initial: value,
      initialText: text
    })
  }
  const constant = readAmount(constantText)
  if (constant === null || constant <= 0)
    return {
      kind: 'problem',
      problem: { kind: 'bad-value', text: constantText },
      line: constantLine
    }

  const x = solveIce(species, constant)
  if (x === null)
    return {
      kind: 'problem',
      problem: { kind: 'no-solution' },
      line: constantLine
    }
  const equilibrium = species.map((one) => (one.initial === null ? null : Math.max(0, one.initial + one.count * x)))

  const at = (names: string[]): number | null => {
    const index = species.findIndex((one) => names.includes(bare(one.formula)))
    return index < 0 ? null : equilibrium[index]
  }
  const hydrogen = at(['H+', 'H3O+', 'H^+', 'H3O^+'])
  const hydroxide = at(['OH-', 'OH^-'])
  let pH: number | null = null
  let pOH: number | null = null
  if (hydrogen !== null && hydrogen > 0) {
    pH = -Math.log10(hydrogen)
    pOH = 14 - pH
  } else if (hydroxide !== null && hydroxide > 0) {
    pOH = -Math.log10(hydroxide)
    pH = 14 - pOH
  }
  // The 5 % rule: x next to what it is taken from.
  const takenFrom = species
    .filter((one) => one.initial !== null && one.initial > 0 && one.count * Math.sign(x) < 0)
    .map((one) => Math.abs(one.count * x) / (one.initial as number))
  const fraction = takenFrom.length > 0 ? Math.max(...takenFrom) : null
  // Zeros put in are exact; at least two figures are kept, as a table of one would say little.
  const given = [constantText, ...species.filter((one) => one.initial !== null && one.initial > 0).map((one) => one.initialText as string)]
  const figures = Math.max(2, Math.min(...given.map(amountFigures)))

  return {
    kind: 'table',
    table: {
      reaction: lines[reactionLine].trim().replace(/^\\ce\{(.*)\}$/, '$1'),
      species,
      constantName: constantName || 'K',
      constant,
      x,
      equilibrium,
      pH,
      pOH,
      fraction,
      figures: Number.isFinite(figures) ? figures : 3
    }
  }
}

/**
 * The x at which the amounts give the constant: the quotient grows with x,
 * so it is found by halving the range in which every amount stays above
 * zero. Null when there is no such x.
 */
export function solveIce(species: readonly IceSpecies[], constant: number): number | null {
  const kept = species.filter((one) => one.initial !== null) as (IceSpecies & {
    initial: number
  })[]
  if (kept.length === 0) return null
  let low = -Infinity
  let high = Infinity
  for (const one of kept) {
    const bound = -one.initial / one.count
    if (one.count > 0) low = Math.max(low, bound)
    else high = Math.min(high, bound)
  }
  if (!(low < high)) return null
  // ln Q − ln K, which rises with x.
  const f = (x: number): number => kept.reduce((sum, one) => sum + one.count * Math.log(one.initial + one.count * x), 0) - Math.log(constant)
  // An open end, as for a solid that dissolves: widen until the sign changes.
  if (high === Infinity) {
    high = Math.max(1, Math.abs(low) * 2)
    while (f(high) < 0 && high < 1e30) high *= 2
  }
  if (low === -Infinity) {
    low = -Math.max(1, Math.abs(high) * 2)
    while (f(low) > 0 && low > -1e30) low *= 2
  }
  let a = low
  let b = high
  for (let step = 0; step < 400; step++) {
    const mid = (a + b) / 2
    if (mid === a || mid === b) break
    const value = f(mid)
    if (Number.isNaN(value)) return null
    if (value < 0) a = mid
    else b = mid
  }
  const x = (a + b) / 2
  return Number.isFinite(x) ? x : null
}
