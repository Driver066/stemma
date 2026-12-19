/** File names in the editor omit the fixed PDF extension. */
export function fileStem(value: string): string {
  return value.trim().replace(/(?:\.pdf)+$/i, '').trim()
}

export function nameKey(stem: string): string {
  return stem.normalize('NFC').toLowerCase()
}

/** Keep the same rules on every platform so the files can be moved between them. */
export function nameError(stem: string): 'empty' | 'invalid' | 'long' | null {
  if (!stem) return 'empty'
  if (/[<>:"/\\|?*\x00-\x1f]|\.$/.test(stem) || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(stem)) return 'invalid'
  return new TextEncoder().encode(stem + '.pdf').length > 255 ? 'long' : null
}

export function numberedStem(stem: string, number: number): string {
  const suffix = ' (' + number + ')'
  const chars = Array.from(stem)
  while (chars.length && nameError(chars.join('') + suffix) === 'long') chars.pop()
  return chars.join('') + suffix
}

/** Exact page identities survive reordering groups and incomplete edits to a range.
 * The same range can also occur more than once. */
export function splitRows(parts: number[][], pages: readonly { id: string }[]) {
  const counts = new Map<string, number>()
  return parts.map(part => {
    const group = part.map(n => pages[n - 1].id).join(',')
    const occurrence = counts.get(group) ?? 0
    counts.set(group, occurrence + 1)
    const range = part.length === 1 ? String(part[0]) : part[0] + '-' + part[part.length - 1]
    return { id: group + ':' + occurrence, range, part }
  })
}

export function checkNames(values: string[]) {
  const stems = values.map(fileStem)
  const counts = new Map<string, number>()
  for (const stem of stems) counts.set(nameKey(stem), (counts.get(nameKey(stem)) ?? 0) + 1)
  return stems.map(stem => nameError(stem) ?? (counts.get(nameKey(stem))! > 1 ? 'duplicate' : null))
}

/** Keep the first copy, and reserve names explicitly requested later in the list. */
export function numberDuplicates(values: string[]): string[] {
  const used = new Set(values.map(value => nameKey(fileStem(value))))
  const next = new Map<string, number>()
  return values.map(value => {
    const stem = fileStem(value)
    const key = nameKey(stem)
    const number = next.get(key)
    if (!number || nameError(stem)) {
      next.set(key, 2)
      return value
    }
    let n = number
    let result = numberedStem(stem, n)
    while (used.has(nameKey(result))) result = numberedStem(stem, ++n)
    next.set(key, n + 1)
    used.add(nameKey(result))
    return result
  })
}

export const RULES = ['original', 'prefixPages', 'prefixNumber', 'numberSuffix', 'numberOnly', 'pagesOnly'] as const
export interface NamingRule {
  kind: typeof RULES[number]
  text: string
  start: number
  digits: number
  separator: string
}

export const defaultRule: NamingRule = { kind: 'original', text: '', start: 1, digits: 2, separator: ' ' }

export function ruleName(rule: NamingRule, original: string, range: string, index: number): string {
  const number = String(rule.start + index).padStart(rule.digits, '0')
  const text = rule.text.trim()
  const join = (a: string, b: string) => [a, b].filter(Boolean).join(rule.separator)
  switch (rule.kind) {
    case 'original': return join(original, range)
    case 'prefixPages': return join(text, range)
    case 'prefixNumber': return join(text, number)
    case 'numberSuffix': return join(number, text)
    case 'numberOnly': return number
    case 'pagesOnly': return range
  }
}

/** Ignore spreadsheet trailing newlines. Empty rows in the middle leave their file alone. */
export function pastedNames(text: string): string[] {
  const lines = text.split(/\r\n?|\n/).map(fileStem)
  while (lines.length && !lines[lines.length - 1]) lines.pop()
  return lines
}
