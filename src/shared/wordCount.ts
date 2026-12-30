import { scanFootnotes } from './footnotes'
import { replaceCodeSpans } from './links'

/**
 * Counting the words of a note, as the status bar shows them. A word is a
 * run of letters or digits in scripts written with spaces, or one character
 * of Chinese, Japanese or Korean, which are written without them. Front
 * matter and `%%comments%%` are not counted.
 */

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
// A run beginning in Latin letters or digits must stop before the next CJK character.
const TOKEN = new RegExp(CJK.source + String.raw`|[\p{L}\p{N}](?:(?!${CJK.source})[\p{L}\p{N}\p{M}'’_-])*`, 'gu')

export interface Count {
  words: number
  /** Characters other than white space. */
  characters: number
}

/** The text that is counted: without front matter and comments. */
export function countedText(text: string): string {
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '')
  // A literal comment example in a fenced block must not become a blank
  // line ending a footnote, or pair up with a later comment in prose.
  return body.includes('%%') ? withCodeHidden(body, (prose) => prose.replace(/%%[\s\S]*?%%/g, '')) : body
}

export function countWords(text: string): Count {
  let words = 0
  for (const match of text.matchAll(TOKEN)) if (match[0] !== '') words++
  let characters = 0
  for (const char of text) if (!/\s/.test(char)) characters++
  return { words, characters }
}

export function isCjk(char: string): boolean {
  return CJK.test(char)
}

// ---------------------------------------------------------------------------
// What is left out, and the goal a note sets itself
// ---------------------------------------------------------------------------

/** Shared by the settings checkboxes and a note's front matter. */
export const WORD_COUNT_SKIPS = ['math', 'code', 'quotes', 'references', 'footnotes'] as const
export type Skip = (typeof WORD_COUNT_SKIPS)[number]

/** Headings of the list of sources an essay ends with, which a word limit does not count. */
const REFERENCES = /^(?:references?|works cited|bibliography|sources|citations|参考文献|引用文献|参考资料)\s*$/i

export function isReferencesHeading(text: string): boolean {
  return REFERENCES.test(text.replace(/[*_]/g, '').trim())
}

/**
 * Text with its code blocks left out: indented ones, and fenced ones with
 * their fences. A fenced block closes
 * at a fence of the same character at least as long, as in CommonMark, and
 * one never closed runs to the end.
 */
function withoutCodeBlocks(text: string): string {
  const lines = text.split('\n')
  const code = codeLines(lines)
  return lines.filter((_, i) => !code[i]).join('\n')
}

/** Text changed by `change` with its code blocks and spans out of its reach, and put back after. */
function withCodeHidden(text: string, change: (text: string) => string): string {
  const kept: string[] = []
  const hide = (code: string): string => {
    kept.push(code)
    return `\u0000${kept.length - 1}\u0000`
  }
  const lines = text.split('\n')
  const code = codeLines(lines)
  const blocks = lines.map((line, i) => (code[i] ? hide(line) : line)).join('\n')
  const hidden = replaceCodeSpans(blocks, hide)
  return change(hidden).replace(/\u0000(\d+)\u0000/g, (_, index: string) => kept[Number(index)])
}

/** For each line, whether it belongs to a code block, its fences included. */
function codeLines(lines: readonly string[]): boolean[] {
  const code: boolean[] = []
  // An open fence, and how many quotes it is in: leaving them ends it, as Markdown has it.
  let open: { char: string; length: number; quotes: number } | null = null
  const quotesOf = (line: string): number => /^(?:[ \t]*>)*/.exec(line)![0].split('>').length - 1
  // For an indented code block: whether the line before was blank, or code of one, and where the text of the
  // list item going on starts, if one is: its lines are indented too, and its code four columns further in.
  let afterBlank = true
  let indented = false
  let content: number | null = null
  const width = (space: string): number => [...space].reduce((at, char) => (char === '\t' ? at + 4 - (at % 4) : at + 1), 0)
  for (const line of lines) {
    // A fence in a quote or callout is one too: > ```.
    const fence = /^(?:[ \t]*>)*[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?(`{3,}|~{3,})(.*)$/.exec(line)
    if (open !== null && quotesOf(line) < open.quotes) open = null
    if (open === null) {
      const blank = line.trim() === ''
      const indent = width(/^[ \t]*/.exec(line)![0])
      const deep = indent >= (content ?? 0) + 4
      if (!blank && !(deep && (afterBlank || indented))) {
        const item = /^([ \t]*(?:[-*+]|\d+[.)]))([ \t]+)\S/.exec(line)
        // An item's text starts after its marker and the spaces after it, or one space after the marker when there are five or more.
        if (item && (content === null || indent < content + 4)) {
          const gap = width(item[1] + item[2]) - width(item[1])
          content = width(item[1]) + (gap >= 5 ? 1 : gap)
        }
        // Text less indented than the item's, after a blank line, ends the list; without one it goes on with the item, unless it starts a block.
        else if (!item && content !== null && indent < content && (afterBlank || /^[ \t]*(?:#|>|\|)/.test(line))) content = null
      }
      if (deep && !blank && (afterBlank || indented)) {
        indented = true
        afterBlank = false
        code.push(true)
        continue
      }
      if (!blank) indented = false
      afterBlank = blank
      // A backtick fence's info string has no backtick.
      if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
        open = { char: fence[1][0], length: fence[1].length, quotes: quotesOf(line) }
        code.push(true)
      } else code.push(false)
      continue
    }
    code.push(true)
    if (fence && fence[1][0] === open.char && fence[1].length >= open.length && fence[2].trim() === '') open = null
  }
  return code
}

/**
 * The heading a line begins, if any: `## References`, or a Setext one, a
 * line of text over a line of = (level 1) or - (level 2).
 */
function headingAt(lines: readonly string[], i: number): { level: number; text: string } | null {
  const atx = /^[ ]{0,3}(#{1,6})[ \t]+(.*?)[ \t#]*$/.exec(lines[i])
  if (atx) return { level: atx[1].length, text: atx[2] }
  const under = /^[ ]{0,3}(=+|-+)[ \t]*$/.exec(lines[i + 1] ?? '')
  const text = lines[i].trim()
  // Not under a list item, a quote, a table row or a fence, which a line of - does not make a heading.
  if (under && text !== '' && !/^(?:[-*+>|]|\d+[.)]\s|`{3}|~{3})/.test(text) && !text.includes('|')) return { level: under[1][0] === '=' ? 1 : 2, text }
  return null
}

/** Use the same math boundaries for exclusions and literal footnote examples. */
function replaceMath(text: string, replace: (match: string, offset: number) => string): string {
  // Consume escapes in pairs, so an even number of backslashes still
  // permits a formula to open. Escaped closing delimiters stay inside it.
  const formula = (match: string, math: string | undefined, offset: number) => math ? replace(math, offset) : match
  return text
    .replace(/\\\\|(\\\[(?:\\[\s\S]|[^\\])*?\\\])/g, formula)
    .replace(/\\\\|(\\\((?:\\[\s\S]|[^\\])*?\\\))/g, formula)
    .replace(/\\[\\$]|(\$\$(?:\\[\s\S]|[^\\])*?\$\$|\$(?!\$)(?=\S)(?:\\.|[^$\n\\])+?(?<=\S)\$(?!\d))|\$\$/g, formula)
}

function withoutLiterals(counted: string, skip: readonly Skip[]): string {
  if (skip.includes('code')) {
    counted = replaceCodeSpans(withoutCodeBlocks(counted), () => ' ')
  }
  if (skip.includes('math')) {
    // A $ in code, counted or not, is no math: `$x$`, or $$ in a fenced example.
    counted = withCodeHidden(counted, (text) => replaceMath(text, () => ' '))
  }
  return counted
}

/** Quotes and references need the context of the whole note. */
function withoutSections(counted: string, skip: readonly Skip[]): string {
  if (!skip.includes('quotes') && !skip.includes('references')) return counted
  const lines = counted.split('\n')
  if (skip.includes('quotes')) {
    // A run of quoted lines is a quote, unless its first line makes it a callout.
    let inQuote: 'quote' | 'callout' | null = null
    // Whether the last quoted line left a paragraph open, which a line without > may go on with.
    let paragraph = false
    // A > in a code block is code, whether or not code is counted.
    const code = codeLines(lines)
    const startsBlock = (text: string): boolean => /^[ \t]*(?:#|[-*+][ \t]|\d+[.)][ \t]|`{3}|~{3}|\||(?:[-*_][ \t]*){3,}$)/.test(text)
    for (let i = 0; i < lines.length; i++) {
      const quoted = /^[ \t]*>/.test(lines[i])
      // Code in a callout or quote counts as code, and does not end the callout or quote around it.
      if (code[i] && quoted) {
        paragraph = false
        continue
      }
      // A line of text right after a quoted paragraph goes on with it, as Markdown has it, unless it starts a block of its own.
      const lazy = !quoted && !code[i] && inQuote !== null && paragraph && lines[i].trim() !== '' && !startsBlock(lines[i])
      if (lazy) {
        if (inQuote === 'quote') lines[i] = ''
        continue
      }
      if (!quoted || code[i]) {
        inQuote = null
        paragraph = false
        continue
      }
      if (inQuote === null) inQuote = /^[ \t]*>[ \t]*\[![\w-]+\]/.test(lines[i]) ? 'callout' : 'quote'
      // After a heading, a fence or a blank quoted line no paragraph is open.
      const inner = lines[i].replace(/^(?:[ \t]*>)+/, '')
      paragraph = inner.trim() !== '' && !/^[ \t]*(?:#|`{3}|~{3}|(?:[-*_][ \t]*){3,}$)/.test(inner)
      if (inQuote === 'quote') lines[i] = ''
    }
  }
  if (skip.includes('references')) {
    // From a heading such as References to the next heading as high or higher.
    // A heading in a code block, as a Markdown example, is code, whether or not code is counted.
    const code = codeLines(lines)
    let level: number | null = null
    for (let i = 0; i < lines.length; i++) {
      const heading = code[i] ? null : headingAt(lines, i)
      if (heading && level !== null && heading.level <= level) level = null
      if (heading && level === null && isReferencesHeading(heading.text)) level = heading.level
      if (level !== null) lines[i] = ''
    }
  }
  return lines.join('\n')
}

/** Count a definition where it is written, however often it is referenced. */
function sections(text: string, skip: readonly Skip[]): { body: string; footnotes: string } {
  const counted = countedText(text)
  const hasNotes = counted.includes('^[') || counted.includes('[^')
  const filterSections = skip.includes('quotes') || skip.includes('references')
  if (!hasNotes && !filterSections) return { body: withoutLiterals(counted, skip), footnotes: '' }

  // Keep formulas and code in place until the boundaries of the notes are known.
  // Removing them first could turn a continuation line into a blank one.
  const lines = counted.split('\n')
  const code = codeLines(lines)
  const blank = (s: string): string => s.replace(/[^\n]/g, ' ')
  const outsideBlocks = lines.map((line, i) => code[i] ? blank(line) : line).join('\n')
  const outsideCode = replaceCodeSpans(outsideBlocks, blank)
  const marks: { from: number; to: number; depth: number }[] = []
  const masked = replaceMath(outsideCode, (math, from) => {
    if (skip.includes('math')) marks.push({ from, to: from + math.length, depth: 0 })
    return blank(math)
  }).replace(/\\\\|\\\^(?=\[)|\\\[(?=\^)/g, blank)
  // A comparison inside display math is not a quote, and a heading inside a
  // multiline literal cannot start or end the bibliography. Keep block fences
  // visible to the section scanner so it can follow quoted code and callouts.
  // Blank excluded lines in every view, keeping all offsets and newlines.
  let source = counted
  let prose = masked
  let included = skip.includes('code') ? outsideCode : counted
  if (filterSections) {
    const structure = masked.split('\n').map((line, i) => {
      const original = lines[i]
      if (code[i] || original === line) return original
      // An inline literal can be the only content of a quoted paragraph.
      // Preserve its presence, without exposing syntax inside the literal.
      return original.replace(/\S/g, (ch, at) => line[at] === ' ' ? '\ufffc' : ch)
    }).join('\n')
    const kept = withoutSections(structure, skip).split('\n')
    const omit = (text: string) => text.split('\n').map((line, i) => kept[i] === '' ? blank(line) : line).join('\n')
    source = omit(counted)
    prose = omit(masked)
    included = skip.includes('code') ? omit(outsideCode) : source
  }
  const { definitions, found } = hasNotes ? scanFootnotes(source, prose) : { definitions: [], found: [] }

  // Walk only the delimiters. A reference inside a footnote also contributes
  // no words, and a nested note stays part of the footnote count.
  for (const note of definitions) {
    marks.push({ from: note.from, to: note.textFrom, depth: 1 }, { from: note.to, to: note.to, depth: -1 })
  }
  for (const note of found) {
    if (note.label !== undefined) marks.push({ from: note.from, to: note.to, depth: 0 })
    else marks.push({ from: note.from, to: note.from + 2, depth: 1 }, { from: note.to - 1, to: note.to, depth: -1 })
  }
  const body: string[] = []
  const footnotes: string[] = []
  let at = 0
  let depth = 0
  for (const mark of marks.sort((a, b) => a.from - b.from)) {
    if (mark.from > at) (depth ? footnotes : body).push(included.slice(at, mark.from))
    at = Math.max(at, mark.to)
    depth += mark.depth
  }
  body.push(included.slice(at))
  return { body: body.join(' '), footnotes: footnotes.join(' ') }
}

/** Text for the total. The labels of footnotes never contribute to the count. */
export function countedTextWithout(text: string, skip: readonly Skip[]): string {
  const { body, footnotes } = sections(text, skip)
  return skip.includes('footnotes') || !footnotes ? body : body + '\n' + footnotes
}

/** The status bar shows both subtotals even when the goal excludes footnotes. */
export function countNote(text: string, skip: readonly Skip[]) {
  const parts = sections(text, skip)
  const body = countWords(parts.body)
  const notes = countWords(parts.footnotes)
  const exclude = skip.includes('footnotes')
  return {
    words: body.words + (exclude ? 0 : notes.words),
    characters: body.characters + (exclude ? 0 : notes.characters),
    bodyWords: body.words,
    footnoteWords: notes.words
  }
}

/** A goal a note sets in its front matter: words at least, words at most, pages. */
export interface Goal {
  /** Words to reach, as `word-goal: 1500`. */
  words?: number
  /** Words not to go over, as `word-limit: 2000`. */
  limit?: number
  /** Pages to reach, as `page-goal: 5`, estimated from the words. */
  pages?: number
  /** Words a page holds, for the estimate: 275, double spaced, unless `words-per-page` says. */
  wordsPerPage: number
  /** What the count leaves out, if the note says, in place of the settings. */
  skip?: Skip[]
}

/** Words to a page of a double-spaced essay in a 12-point font, as US courses ask for. */
export const WORDS_PER_PAGE = 275

const KEYS: Record<string, keyof Omit<Goal, 'wordsPerPage' | 'skip'> | 'wordsPerPage' | 'skip'> = {
  'word-goal': 'words',
  'words-goal': 'words',
  'target-words': 'words',
  'word-target': 'words',
  'word-count-goal': 'words',
  目标字数: 'words',
  字数目标: 'words',
  'word-limit': 'limit',
  'max-words': 'limit',
  字数上限: 'limit',
  'page-goal': 'pages',
  'pages-goal': 'pages',
  'target-pages': 'pages',
  目标页数: 'pages',
  页数目标: 'pages',
  'words-per-page': 'wordsPerPage',
  每页字数: 'wordsPerPage',
  'word-count-skip': 'skip',
  字数不计: 'skip'
}

/** A key as written, `wordGoal`, `word_goal`, `Word Goal`, in the form of the table: word-goal. */
function keyOf(written: string): string {
  return written
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/[_\s]+/g, '-')
    .toLowerCase()
}

const SKIP_NAMES: Record<string, Skip> = {
  math: 'math', 公式: 'math', code: 'code', 代码: 'code', quotes: 'quotes', quote: 'quotes', 引用: 'quotes', 引用块: 'quotes',
  references: 'references', reference: 'references', bibliography: 'references', 参考文献: 'references',
  footnotes: 'footnotes', footnote: 'footnotes', 脚注: 'footnotes'
}

/**
 * The goal the front matter of a note sets, as
 *
 *     ---
 *     word-goal: 1500
 *     word-limit: 2000
 *     ---
 *
 * `word-goal: 1000-1200` sets both. Null when it sets none; a note that
 * only says what to leave out, `word-count-skip: [math]`, has a goal with
 * nothing to reach (see hasTarget).
 */
export function goalOf(text: string): Goal | null {
  const front = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (!front) return null
  const goal: Goal = { wordsPerPage: WORDS_PER_PAGE }
  let found = false
  const lines = front[1].split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const pair = /^([^:#]+):\s*(.*?)\s*$/.exec(line)
    if (!pair) continue
    const key = KEYS[keyOf(pair[1])]
    if (!key) continue
    // A YAML comment, `word-goal: 1500 # the goal`, is not part of the value.
    const value = pair[2]
      .replace(/(?:^|\s+)#.*$/, '')
      .trim()
      .replace(/^["']|["']$/g, '').replace(/[,，](?=\d{3}\b)/g, '')
    if (key === 'skip') {
      // [math, code], ["math", "code"], or a list on the lines below: - math
      const items = value === '' ? [] : value.replace(/^\[|\]$/g, '').split(/[,，、\s]+/)
      while (value === '' && i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) items.push(lines[++i].replace(/^\s*-\s+/, '').replace(/\s+#.*$/, ''))
      const names = items.map((name) => SKIP_NAMES[name.trim().replace(/^["']|["']$/g, '').toLowerCase()]).filter(Boolean)
      goal.skip = WORD_COUNT_SKIPS.filter((skip) => names.includes(skip))
      continue
    }
    const range = /^(\d+(?:\.\d+)?)\s*(?:-|–|~|to)\s*(\d+(?:\.\d+)?)$/.exec(value)
    if (range && key === 'words') {
      goal.words = Number(range[1])
      goal.limit = Number(range[2])
      found = true
      continue
    }
    const number = Number(value)
    if (!/^\d+(?:\.\d+)?$/.test(value) || !(number > 0)) continue
    if (key === 'wordsPerPage') goal.wordsPerPage = number
    else {
      goal[key] = number
      found = true
    }
  }
  return found || goal.skip !== undefined ? goal : null
}

/** Whether a goal has a number of words or pages to reach or keep under. */
export function hasTarget(goal: Goal): boolean {
  return goal.words !== undefined || goal.limit !== undefined || goal.pages !== undefined
}

/** Where a count is, against a goal: under it, reached, or over the limit. */
export function goalState(words: number, goal: Goal): 'under' | 'reached' | 'over' {
  if (goal.limit !== undefined && words > goal.limit) return 'over'
  const pages = words / goal.wordsPerPage
  if ((goal.words !== undefined && words < goal.words) || (goal.pages !== undefined && pages < goal.pages)) return 'under'
  return 'reached'
}
