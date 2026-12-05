/**
 * Snippets of the user's own, written as for the Obsidian plugin LaTeX
 * Suite: a JavaScript array of objects such as
 * `{trigger: "mk", replacement: "$$0$", options: "tA"}`. The main process
 * reads the array, keeps any replacement functions to call them later, and
 * hands the page the rest as plain data.
 */

/** A snippet as the page receives it. */
export interface SnippetData {
  /** Plain text, or a regular expression as its source and flags. */
  trigger: string | { source: string; flags: string }
  /** Plain text, or the number of a replacement function kept by the main process. */
  replacement: string | { fn: number }
  options: string
  priority?: number
  description?: string
  /** Flags for a trigger written as text with the `r` option, such as `i`. */
  flags?: string
  /** Commands, such as `ce` for `\ce{}`, inside whose braces the snippet does not expand. */
  excludedMacros?: string[]
  /** Environments, such as `pmatrix`, inside which the snippet does not expand. */
  excludedEnvironments?: string[]
  /** Commands inside whose braces alone the snippet expands. */
  includedMacros?: string[]
}

/** Something wrong with the snippets, put into words by the page. */
export type SnippetProblem =
  /** The text is not valid JavaScript, or failed while being read. */
  | { kind: 'syntax'; line: number | null; detail: string }
  /** The text is valid but is not a list of snippets. */
  | { kind: 'notArray' }
  /** Reading the text took too long, for example an endless loop. */
  | { kind: 'timeout' }
  /** One snippet lacks something or has the wrong kind of value. */
  | { kind: 'entry'; index: number; field: 'entry' | 'trigger' | 'replacement' | 'options' }
  /** The snippet variables are not a JSON object of text. */
  | { kind: 'variables'; detail: string }

export interface UserSnippets {
  /** The snippets as written. Empty when there are none. */
  source: string
  /** The snippet variables as written: JSON such as `{"${GREEK}": "alpha|beta"}`. */
  variables: string
  snippets: SnippetData[]
  /** The variables by name, without `${` and `}`. */
  variableMap: Record<string, string>
  problems: SnippetProblem[]
}

/**
 * The trigger as a replacement function sees it in `this.trigger`, as in
 * LaTeX Suite: a pattern, with the snippet variables filled in, or text.
 */
export type CallTrigger = string | { source: string; flags: string }

/** Arguments for a replacement function: a match, or the selection for a visual snippet. */
export type SnippetCall =
  | {
      kind: 'match'
      groups: string[]
      /** The named groups of the match, as in `match.groups`. */
      named?: Record<string, string | undefined>
      index: number
      input: string
      trigger?: CallTrigger
    }
  | { kind: 'visual'; selection: string; trigger?: CallTrigger }

/** Stemma's settings that LaTeX Suite has switches for, with the name of each in its data.json. */
export const SUITE_SWITCHES = {
  mathSnippets: 'snippetsEnabled',
  autoFraction: 'autofractionEnabled',
  autoEnlargeBrackets: 'autoEnlargeBrackets',
  tabout: 'taboutEnabled',
  matrixShortcuts: 'matrixShortcutsEnabled',
  removeSnippetWhitespace: 'removeSnippetWhitespace'
} as const

export type SuiteSwitches = Partial<Record<keyof typeof SUITE_SWITCHES, boolean>>

/** What `import` found in a file. */
export interface ImportedSnippets {
  source: string
  /** Null when the file had no variables, so that the current ones stay. */
  variables: string | null
  /** LaTeX Suite's switches, from its data.json; null for a snippets file. */
  switches: SuiteSwitches | null
  /** The file read, for the user's information. */
  file: string
}
