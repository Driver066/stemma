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

/** Arguments for a replacement function: a match, or the selection for a visual snippet. */
export type SnippetCall =
  | { kind: 'match'; groups: string[]; index: number; input: string }
  | { kind: 'visual'; selection: string }

/** What `import` found in a file. */
export interface ImportedSnippets {
  source: string
  /** Null when the file had no variables, so that the current ones stay. */
  variables: string | null
  /** The file read, for the user's information. */
  file: string
}
