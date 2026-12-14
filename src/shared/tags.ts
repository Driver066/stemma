/**
 * The tags of a note, as Obsidian reads them: `#topic` or `#topic/sub` in
 * the text, after a space or at the start of a line, and the `tags` of
 * the front matter. A number alone, as in "#1", is no tag, and neither is
 * a `#` in code or math. For the command palette's `#`, which lists the
 * tags of the folder and where each is used.
 */

export interface TagPlace {
  /** The tag as written, without its `#`. */
  tag: string
  /** Line number, counted from 1, and where `#` starts in it, counted from 0. */
  line: number
  column: number
  /** How long it is in the line: `#` and the tag, or the tag alone in the front matter. */
  length: number
}

/** What a tag is made of; the same as editor/obsidianSyntax.ts. */
const TAG = /(^|\s)#([\p{L}\p{N}\p{M}_/-]+)/gu

/** Whether `tag` is one: a number alone is not. */
export function isTag(tag: string): boolean {
  return tag !== '' && !/^[\d/]+$/.test(tag)
}

/** Where math that opens with the dollars at `from` closes, as the editor reads it (editor/mathSyntax.ts), or -1. */
function mathEnd(line: string, from: number): number {
  const width = line[from + 1] === '$' ? 2 : 1
  const start = from + width
  // `$ 5` opens no math: a single dollar has to touch what follows it.
  if (start >= line.length || (width === 1 && /\s/.test(line[start]))) return -1
  for (let at = start; at < line.length; at++) {
    if (line[at] === '\\') {
      at++
      continue
    }
    if (line[at] !== '$') continue
    if (at === start) return -1
    if (width === 2) {
      if (line[at + 1] !== '$') continue
    } else if (/\d/.test(line[at + 1] ?? '')) {
      // `$5 and $10`: a dollar before a digit is a price, not the end.
      continue
    }
    return at + width
  }
  return -1
}

/** The line with code and math between backticks and dollars blanked out. */
function blankInline(line: string): string {
  let out = ''
  let at = 0
  while (at < line.length) {
    const char = line[at]
    let end = -1
    if (char === '\\') {
      out += line.slice(at, at + 2)
      at += 2
      continue
    }
    if (char === '`') {
      const run = /^`+/.exec(line.slice(at))![0]
      const close = line.indexOf(run, at + run.length)
      // A longer run of backticks does not close a shorter one.
      let found = close
      while (found !== -1 && line[found + run.length] === '`') {
        let past = found
        while (line[past] === '`') past++
        found = line.indexOf(run, past)
      }
      if (found !== -1) end = found + run.length
      else {
        out += run
        at += run.length
        continue
      }
    } else if (char === '$') {
      end = mathEnd(line, at)
    }
    if (end === -1) {
      out += char
      at++
    } else {
      out += ' '.repeat(end - at)
      at = end
    }
  }
  return out
}

/** A value of front matter without a comment after it: a `#` after a space, outside quotes. */
function withoutComment(text: string): string {
  let quote: string | null = null
  for (let at = 0; at < text.length; at++) {
    const char = text[at]
    if (quote !== null) {
      if (char === quote) quote = null
    } else if (char === '"' || char === "'") quote = char
    else if (char === '#' && (at === 0 || /\s/.test(text[at - 1]))) return text.slice(0, at)
  }
  return text
}

/** The tags in a piece of front matter, such as `[a, b]` or `a, b`, with where they start in it. */
function listedTags(text: string): { tag: string; column: number }[] {
  const found: { tag: string; column: number }[] = []
  for (const match of withoutComment(text).matchAll(/[^\s,[\]"'#]+/g)) {
    if (isTag(match[0])) found.push({ tag: match[0], column: match.index })
  }
  return found
}

export function tagsIn(text: string): TagPlace[] {
  const places: TagPlace[] = []
  const lines = text.split(/\r?\n/)
  let at = 0
  // The front matter: only its tags count.
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((line, index) => index > 0 && /^(---|\.\.\.)\s*$/.test(line))
    if (end > 0) {
      // After `tags:` with nothing on its line, the tags are listed on the lines below, as `- a`.
      let inList = false
      for (let index = 1; index < end; index++) {
        const line = lines[index]
        // Blank lines and comments do not end a list.
        if (inList && /^\s*(#.*)?$/.test(line)) continue
        const item: RegExpExecArray | null = inList ? /^(\s*-\s+)(.*)$/.exec(line) : null
        const key: RegExpExecArray | null = item ? null : /^(\s*tags?\s*:)(.*)$/i.exec(line)
        inList = item !== null || (key !== null && key[2].trim() === '')
        const [offset, listed] = item ? [item[1].length, item[2]] : key ? [key[1].length, key[2]] : [0, '']
        for (const found of listedTags(listed)) {
          places.push({ tag: found.tag, line: index + 1, column: offset + found.column, length: found.tag.length })
        }
      }
      at = end + 1
    }
  }
  let fence: string | null = null
  let math = false
  for (let index = at; index < lines.length; index++) {
    const line = lines[index]
    const trimmed = line.trim()
    // Quote marks before a fence or math, in a quote or a callout, are not part of it.
    const unquoted = trimmed.replace(/^(?:>\s*)+/, '')
    if (fence !== null) {
      if (unquoted.startsWith(fence)) fence = null
      continue
    }
    // A fence can also open a list item, as in "- ```python".
    const opens = /^\s*(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+)?(`{3,}|~{3,})/.exec(line)
    if (opens && !math) {
      fence = opens[1]
      continue
    }
    if (math) {
      if (trimmed.endsWith('$$')) math = false
      continue
    }
    // Dollars closed on the same line, as in `$$x^2$$ is the formula`, are math inside the line.
    if (unquoted.startsWith('$$') && !unquoted.slice(2).includes('$$')) {
      math = true
      continue
    }
    for (const match of blankInline(line).matchAll(TAG)) {
      const tag = match[2]
      if (!isTag(tag)) continue
      places.push({ tag, line: index + 1, column: match.index + match[1].length, length: tag.length + 1 })
    }
  }
  return places
}
