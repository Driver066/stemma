/**
 * The formula library: formulas that can be looked up by name and put into
 * a note, with their symbols ready to be replaced.
 *
 * Formulas come from two places. The packs that come with the app are YAML
 * files in the `formulas` folder of the repository, one per subject. The
 * user's own formulas are callouts in their notes:
 *
 *     > [!formula] Newton's second law
 *     > aliases: F=ma
 *     > $$\vec{F} = m\vec{a}$$
 *     > - $m$: mass [kg]
 */

/** Text in each interface language. A text given once serves every language. */
export interface Localized {
  en: string
  zh: string
}

export interface FormulaForm {
  /** The formula, as LaTeX math without dollars. */
  latex: string
  /** What sets this way of writing it apart, such as "component form". */
  label?: Localized
}

export interface FormulaSymbol {
  /** The symbol as it is written in the forms, such as `m` or `\vec{a}`. */
  latex: string
  meaning: Localized
  /**
   * The SI unit, written with `*`, `/` and `^`, such as `kg*m/s^2` or `J`.
   * `1` for a quantity with no unit. Left out when it does not apply.
   */
  unit?: string
  /** For a constant, its value in the unit given. */
  value?: number
}

export type FormulaSource =
  /** A pack that comes with the app. */
  | { kind: 'builtin'; pack: string }
  /** A callout in a note of the open folder. `line` counts from 1. */
  | { kind: 'note'; path: string; line: number }

/**
 * Kinds of entry that state something in words and math, rather than give
 * a formula to fill in: a theorem with its conditions, or a definition.
 * They go into a note as a callout of that kind.
 */
export const STATEMENT_KINDS = ['theorem', 'lemma', 'proposition', 'corollary', 'definition'] as const
export type StatementKind = (typeof STATEMENT_KINDS)[number]

export interface Formula {
  /** Unique within the library. */
  id: string
  name: Localized
  /** Other names to find it by, in any language. */
  aliases: string[]
  /**
   * The first is the one put into a note by default. Never empty for a
   * formula; a theorem or definition may have none, only its statement.
   */
  forms: FormulaForm[]
  /** For a theorem or a definition: which, and what it says, as Markdown with `$math$`. */
  kind?: StatementKind
  statement?: Localized
  symbols: FormulaSymbol[]
  /** When it holds, or anything else worth knowing. */
  note?: Localized
  source: FormulaSource
}

export interface FormulaPack {
  id: string
  name: Localized
  formulas: Formula[]
}

/** Text written the same in every language. */
export function same(text: string): Localized {
  return { en: text, zh: text }
}

/** The text for an interface language tag such as "zh-CN". */
export function pick(text: Localized, locale: string): string {
  return locale.toLowerCase().startsWith('zh') ? text.zh : text.en
}

/**
 * How vectors are written: with an arrow, `\vec{a}`, or in bold,
 * `\mathbf{a}`. Formulas are stored with arrows.
 */
export const VECTOR_NOTATIONS = ['arrow', 'bold'] as const
export type VectorNotation = (typeof VECTOR_NOTATIONS)[number]
