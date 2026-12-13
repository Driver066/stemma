/**
 * Finding text in a file and replacing it, line by line, as the search box
 * does across the folder: plain text or a regular expression, with or
 * without regard to case, and optionally only whole words.
 */

export interface TextSearchOptions {
  /** Upper and lower case count as different. */
  caseSensitive?: boolean
  /** Only matches that are not part of a longer word. */
  wholeWord?: boolean
  /** The query is a regular expression, as JavaScript writes one. */
  regex?: boolean
}

/** The longest query searched for; a longer one is cut to this length, when searching and replacing alike. */
export const MAX_QUERY_LENGTH = 200

/** The most matches of one file that the search box lists for replacing, and so the most that one replacement looks at. */
export const MAX_REPLACEMENTS_PER_FILE = 500

/** A stretch of a text that matches, and what replaces it. */
export interface FoundText {
  /** Where it is in the text, counted from 0. */
  from: number
  to: number
  /** Line number, counted from 1, and where in the line it starts, counted from 0. */
  line: number
  column: number
  /** The text that matches. */
  text: string
  /** What it turns into, when a replacement was given. */
  replacement?: string
}

/**
 * The pattern that finds `query`, or null when there is nothing to find or
 * the regular expression is not valid. It matches within one line only.
 */
export function searchPattern(query: string, options: TextSearchOptions = {}): RegExp | null {
  query = query.slice(0, MAX_QUERY_LENGTH)
  if (query === '') return null
  let source = options.regex ? query : query.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  if (options.wholeWord) source = `(?<![A-Za-z0-9_])(?:${source})(?![A-Za-z0-9_])`
  try {
    return new RegExp(source, options.caseSensitive ? 'g' : 'gi')
  } catch {
    return null
  }
}

/** Why a query cannot be searched for, or null if it can: an invalid regular expression. */
export function patternProblem(query: string, options: TextSearchOptions): string | null {
  if (!options.regex || query === '') return null
  try {
    new RegExp(query.slice(0, MAX_QUERY_LENGTH))
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/**
 * What one match turns into: the replacement as written, or with a regular
 * expression, with `$1`, `$<name>`, `$&` and `$$` filled in as JavaScript's
 * `replace` fills them in.
 */
export function replacementFor(match: RegExpExecArray, replace: string, regex: boolean): string {
  if (!regex) return replace
  return replace.replace(/\$(\$|&|`|'|<([^>]*)>|(\d{1,2}))/g, (whole, kind: string, name: string | undefined, digits: string | undefined) => {
    if (kind === '$') return '$'
    if (kind === '&') return match[0]
    if (kind === '`') return match.input.slice(0, match.index)
    if (kind === "'") return match.input.slice(match.index + match[0].length)
    // Without named groups in the pattern, `$<name>` stays as written.
    if (name !== undefined) return match.groups ? (match.groups[name] ?? '') : whole
    if (digits !== undefined) {
      // `$12` is group 12 if there is one, or else group 1 followed by "2".
      const groups = match.length - 1
      const two = Number(digits)
      if (digits.length === 2 && two >= 1 && two <= groups) return match[two] ?? ''
      const one = Number(digits[0])
      if (one >= 1 && one <= groups) return (match[one] ?? '') + digits.slice(1)
    }
    return whole
  })
}

/**
 * Every stretch of `text` that `pattern` matches, line by line, up to
 * `limit` of them. Each gets its replacement when `replace` is given.
 */
export function findInText(
  text: string,
  pattern: RegExp,
  /** `firstPerLine` keeps only the first match of each line. */
  options: { replace?: string; regex?: boolean; limit?: number; firstPerLine?: boolean } = {}
): FoundText[] {
  const found: FoundText[] = []
  const limit = options.limit ?? Infinity
  const breaks = /\r\n|\r|\n/g
  let start = 0
  let number = 1
  while (start <= text.length && found.length < limit) {
    breaks.lastIndex = start
    const lineBreak = breaks.exec(text)
    const end = lineBreak ? lineBreak.index : text.length
    const line = text.slice(start, end)
    pattern.lastIndex = 0
    for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
      if (match[0] === '') {
        // An empty match finds nothing to replace; step past it.
        pattern.lastIndex++
        continue
      }
      found.push({
        from: start + match.index,
        to: start + match.index + match[0].length,
        line: number,
        column: match.index,
        text: match[0],
        ...(options.replace !== undefined ? { replacement: replacementFor(match, options.replace, options.regex ?? false) } : {})
      })
      if (found.length >= limit || options.firstPerLine) break
    }
    if (!lineBreak) break
    start = lineBreak.index + lineBreak[0].length
    number++
  }
  return found
}

/** The text with each of the stretches replaced, which must be in order and not overlap. */
export function applyReplacements(text: string, stretches: readonly { from: number; to: number; replacement: string }[]): string {
  let result = ''
  let last = 0
  for (const stretch of stretches) {
    result += text.slice(last, stretch.from) + stretch.replacement
    last = stretch.to
  }
  return result + text.slice(last)
}
