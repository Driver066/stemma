import type { EditorState } from '@codemirror/state'
import { openCommands, openEnvironments } from './context'

/**
 * Snippets: short triggers that expand into longer text while typing, such
 * as `sr` into `^{2}`. They are written in the format of the Obsidian plugin
 * LaTeX Suite, so that snippets written for it work here.
 */

/**
 * Where the cursor is, as far as snippets care.
 *
 * - `text`: ordinary writing.
 * - `inline`: math inside a line, `$ ... $`.
 * - `block`: math shown on its own, `$$ ... $$`.
 * - `mathText`: inside math, but in the words of a command such as `\text{}`.
 * - `code`: a code block or inline code.
 */
export type SnippetMode = 'text' | 'inline' | 'block' | 'mathText' | 'code'

/** What a replacement function is told besides the match. */
export interface ReplacementContext {
  /** The state before the character that completed the trigger is inserted. */
  state: EditorState
  /** Where the cursor is in that state. */
  pos: number
  /** The text of the trigger as matched, which ends with the typed character. */
  matched: string
}

/**
 * The text to insert, or a function that works it out from the match (its
 * groups start at index 1). A function returns false to leave this snippet
 * out and let another one match.
 */
export type Replacement =
  | string
  | ((match: readonly string[], context: ReplacementContext) => string | false)

/** A snippet as it is written down. */
export interface SnippetDefinition {
  /** The typed text that sets the snippet off, or a pattern for it. */
  trigger: string | RegExp
  /**
   * The replacement. `[[0]]`, `[[1]]`, ... stand for the groups of a pattern
   * trigger. See template.ts for stops and `${VISUAL}`.
   */
  replacement: Replacement
  /**
   * One letter per option:
   *
   * - `t` text, `m` math, `n` math inside a line, `M` math on its own,
   *   `T` words inside math, `c` code: where the snippet works. With none of
   *   them it works in text and math.
   * - `A`: expands as soon as the trigger is typed. Without it, Tab expands.
   * - `r`: the trigger is a regular expression.
   * - `w`: only where the trigger stands as a word of its own.
   * - `v`: wraps the selection when the trigger, one character, is typed.
   */
  options: string
  /** Snippets with a higher priority are tried first. 0 if left out. */
  priority?: number
  description?: string
  /**
   * For a pattern trigger, a text that sets it off, such as `xhat` for
   * `([a-zA-Z])hat`. The snippet list in the settings shows it; a pattern
   * without one is not listed.
   */
  example?: string
  /** Commands, such as `ce` for `\ce{}`, inside whose braces the snippet does not expand. */
  excludedMacros?: readonly string[]
  /** Environments, such as `pmatrix`, inside which the snippet does not expand. */
  excludedEnvironments?: readonly string[]
  /** Commands inside whose braces alone the snippet expands. */
  includedMacros?: readonly string[]
}

/** A snippet made ready for matching. */
export interface Snippet {
  /** Matches the trigger at the end of the text before the cursor. */
  pattern: RegExp
  /** The trigger itself if it is plain text, which is quicker to test. */
  literal: string | null
  replacement: Replacement
  modes: ReadonlySet<SnippetMode>
  auto: boolean
  wordBoundary: boolean
  visual: boolean
  priority: number
  excludedMacros: readonly string[]
  excludedEnvironments: readonly string[]
  includedMacros: readonly string[]
}

/** Names that stand for a list of alternatives in a pattern, as `${GREEK}`. */
export const SNIPPET_VARIABLES: Record<string, string> = {
  GREEK:
    'alpha|beta|gamma|Gamma|delta|Delta|epsilon|varepsilon|zeta|eta|theta|vartheta|Theta|iota|' +
    'kappa|lambda|Lambda|mu|nu|xi|omicron|pi|rho|varrho|sigma|Sigma|tau|upsilon|Upsilon|phi|' +
    'varphi|Phi|chi|psi|omega|Omega',
  SYMBOL:
    'parallel|perp|partial|nabla|hbar|ell|infty|oplus|ominus|otimes|oslash|square|star|dagger|' +
    'vee|wedge|subseteq|subset|supseteq|supset|emptyset|exists|nexists|forall|implies|' +
    'impliedby|iff|setminus|neg|lor|land|bigcup|bigcap|cdot|times|simeq|approx',
  MORE_SYMBOLS:
    'leq|geq|neq|gg|ll|equiv|sim|propto|rightarrow|leftarrow|Rightarrow|Leftarrow|' +
    'leftrightarrow|to|mapsto|cap|cup|in|sum|prod|exp|ln|log|det|dots|vdots|ddots|pm|mp|int|' +
    'iint|iiint|oint',
  ACCENT: 'hat|bar|dot|ddot|tilde|vec|underline|overline|mathbf|mathrm|boldsymbol'
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function modesOf(options: string): Set<SnippetMode> {
  const modes = new Set<SnippetMode>()
  if (options.includes('t')) modes.add('text')
  if (options.includes('m') || options.includes('n')) modes.add('inline')
  if (options.includes('m') || options.includes('M')) modes.add('block')
  if (options.includes('T')) modes.add('mathText')
  if (options.includes('c')) modes.add('code')
  if (modes.size === 0) for (const mode of ['text', 'inline', 'block'] as const) modes.add(mode)
  return modes
}

/**
 * Makes snippets ready for matching, in the order in which they are tried:
 * by priority, then the longer trigger first, so that `ddot` wins over `dot`.
 * A definition with a broken pattern is left out.
 */
export function compileSnippets(
  definitions: readonly SnippetDefinition[],
  variables: Record<string, string> = SNIPPET_VARIABLES
): Snippet[] {
  const compiled: { snippet: Snippet; length: number; order: number }[] = []
  definitions.forEach((definition, order) => {
    const { trigger, options } = definition
    const isPattern = trigger instanceof RegExp || options.includes('r')
    let source = trigger instanceof RegExp ? trigger.source : trigger
    if (isPattern) {
      source = source.replace(/\$\{(\w+)\}/g, (whole, name: string) => variables[name] ?? whole)
    }
    let pattern: RegExp
    try {
      pattern = new RegExp(
        `(?:${isPattern ? source : escapeRegExp(source)})$`,
        trigger instanceof RegExp ? trigger.flags.replace(/[gy]/g, '') : ''
      )
    } catch {
      return
    }
    compiled.push({
      snippet: {
        pattern,
        literal: isPattern ? null : source,
        replacement: definition.replacement,
        modes: modesOf(options),
        auto: options.includes('A'),
        wordBoundary: options.includes('w'),
        // As in LaTeX Suite, a replacement that wraps the selection makes the
        // snippet one that only runs on a selection, `v` or not.
        visual:
          options.includes('v') ||
          (typeof definition.replacement === 'string' && definition.replacement.includes('${VISUAL}')),
        priority: definition.priority ?? 0,
        excludedMacros: definition.excludedMacros ?? [],
        excludedEnvironments: definition.excludedEnvironments ?? [],
        includedMacros: definition.includedMacros ?? []
      },
      length: source.length,
      order
    })
  })
  compiled.sort(
    (a, b) => b.snippet.priority - a.snippet.priority || b.length - a.length || a.order - b.order
  )
  return compiled.map((entry) => entry.snippet)
}

/** The characters next to which a trigger counts as a word of its own. */
const WORD_DELIMITER = /[\s.,+\-:;!?\\/{}[\]()=~$]/

function isDelimiter(char: string): boolean {
  return char === '' || WORD_DELIMITER.test(char)
}

export interface Found {
  /** How much of the text before the cursor the snippet replaces. */
  length: number
  /** The replacement, with the groups of the trigger filled in. */
  template: string
}

export interface Query {
  /** The text before the cursor, ending with the character being typed, if any. */
  before: string
  /** The character after the cursor, or '' at the end of the line. */
  after: string
  mode: SnippetMode
  /** True while typing, false when Tab asks for an expansion. */
  auto: boolean
  context: Omit<ReplacementContext, 'matched'>
  /**
   * The formula from its start up to the cursor, to tell which commands and
   * environments the cursor is inside. Outside math there is none.
   */
  scope?: string
}

/** The commands and environments that the end of `scope` is inside, worked out once asked. */
function enclosing(scope: string): () => { macros: string[]; environments: string[] } {
  let found: { macros: string[]; environments: string[] } | null = null
  return () => (found ??= { macros: openCommands(scope), environments: openEnvironments(scope) })
}

/** Whether the snippet's lists of commands and environments let it expand here. */
function allowedIn(snippet: Snippet, inside: () => { macros: string[]; environments: string[] }): boolean {
  const { excludedMacros, excludedEnvironments, includedMacros } = snippet
  if (excludedMacros.length === 0 && excludedEnvironments.length === 0 && includedMacros.length === 0) return true
  const { macros, environments } = inside()
  if (excludedMacros.some((name) => macros.includes(name))) return false
  if (excludedEnvironments.some((name) => environments.includes(name))) return false
  return includedMacros.length === 0 || includedMacros.some((name) => macros.includes(name))
}

/** The first snippet that the text before the cursor sets off. */
export function findSnippet(snippets: readonly Snippet[], query: Query): Found | null {
  const { before, after, mode } = query
  const inside = enclosing(query.scope ?? '')
  for (const snippet of snippets) {
    if (snippet.visual || snippet.auto !== query.auto || !snippet.modes.has(mode)) continue
    if (snippet.literal !== null && !before.endsWith(snippet.literal)) continue
    const match = snippet.pattern.exec(before)
    if (!match) continue
    if (
      snippet.wordBoundary &&
      !(isDelimiter(before.charAt(match.index - 1)) && isDelimiter(after))
    ) {
      continue
    }
    if (!allowedIn(snippet, inside)) continue
    const template = fill(snippet.replacement, match, { ...query.context, matched: match[0] })
    if (template === false) continue
    return { length: match[0].length, template }
  }
  return null
}

/** The snippet that wraps the selection when `typed` is typed over it. */
export function findVisualSnippet(
  snippets: readonly Snippet[],
  typed: string,
  mode: SnippetMode,
  context: Omit<ReplacementContext, 'matched'>,
  scope = ''
): string | null {
  const inside = enclosing(scope)
  for (const snippet of snippets) {
    if (!snippet.visual || snippet.literal !== typed || !snippet.modes.has(mode)) continue
    if (!allowedIn(snippet, inside)) continue
    const template = fill(snippet.replacement, [typed], { ...context, matched: typed })
    if (template !== false) return template
  }
  return null
}

function fill(
  replacement: Replacement,
  match: readonly string[],
  context: ReplacementContext
): string | false {
  if (typeof replacement === 'function') return replacement(match, context)
  return replacement.replace(/\[\[(\d+)\]\]/g, (_, group: string) => match[Number(group) + 1] ?? '')
}
