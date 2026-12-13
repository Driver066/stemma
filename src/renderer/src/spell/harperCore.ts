import { Dialect, SuggestionKind } from 'harper.js'
import type { Lint, Linter } from 'harper.js'
import type { HarperLint } from '../../../shared/spell/prose'
import type { HarperConfig } from './protocol'

/**
 * Setting up Harper and checking texts with it: what its worker does,
 * apart from the worker, so that tests can run it as it is.
 */

const DIALECTS: Record<HarperConfig['dialect'], Dialect> = {
  american: Dialect.American,
  british: Dialect.British,
  canadian: Dialect.Canadian,
  australian: Dialect.Australian,
  indian: Dialect.Indian
}

/** The texts of one request are checked as one, which is faster, apart by this. */
const SEPARATOR = '\n\n'

const defaults = new WeakMap<Linter, Record<string, boolean | null>>()

/** Sets Harper up: its kind of English, the words it knows besides its own, and the rules it leaves out. */
export async function configureHarper(harper: Linter, config: HarperConfig): Promise<void> {
  await harper.setDialect(DIALECTS[config.dialect])
  await harper.clearWords()
  if (config.words.length > 0) await harper.importWords(config.words)
  let rules = defaults.get(harper)
  if (!rules) {
    rules = await harper.getDefaultLintConfig()
    defaults.set(harper, rules)
  }
  const chosen = { ...rules }
  for (const rule of config.rulesOff) if (rule in chosen) chosen[rule] = false
  await harper.setLintConfig(chosen)
}

/** A finding with each suggestion as the whole text to put in place of what is marked. */
function plainLint(lint: Lint, rule: string, offset: number): HarperLint {
  const span = lint.span()
  const problem = lint.get_problem_text()
  const found: HarperLint = {
    start: span.start - offset,
    end: span.end - offset,
    kind: lint.lint_kind(),
    rule,
    message: lint.message(),
    suggestions: lint.suggestions().map((suggestion) => {
      const text = suggestion.get_replacement_text()
      const kind = suggestion.kind()
      suggestion.free()
      return kind === SuggestionKind.Remove ? '' : kind === SuggestionKind.InsertAfter ? problem + text : text
    })
  }
  span.free()
  return found
}

/** Harper's findings in each text, with offsets into that text. */
export async function checkTexts(harper: Linter, texts: readonly string[]): Promise<HarperLint[][]> {
  const starts: number[] = []
  let at = 0
  for (const text of texts) {
    starts.push(at)
    at += text.length + SEPARATOR.length
  }
  const results: HarperLint[][] = texts.map(() => [])
  const organized = await harper.organizedLints(texts.join(SEPARATOR), { language: 'plaintext' })
  for (const [rule, lints] of Object.entries(organized)) {
    for (const lint of lints) {
      const span = lint.span()
      const { start, end } = span
      span.free()
      // The text the finding starts in; one that runs on into the next is not of either.
      let index = starts.length - 1
      while (index > 0 && starts[index] > start) index--
      if (end <= starts[index] + texts[index].length) results[index].push(plainLint(lint, rule, starts[index]))
      lint.free()
    }
  }
  return results
}
