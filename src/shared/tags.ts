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

/** The line with code and math between backticks and dollars blanked out. */
function blankInline(line: string): string {
  return line.replace(/(`+)[^`]*?\1|\$\$[^$]*\$\$|\$[^$\s][^$]*?\$/g, (match) => ' '.repeat(match.length))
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
    const opens = /^\s*(?:>\s*)*(`{3,}|~{3,})/.exec(line)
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
