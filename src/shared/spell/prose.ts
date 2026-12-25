import { STEM_WORDS } from './words'

/**
 * The English spelling and grammar check, apart from the checker itself:
 * which text it reads and what of its findings are kept. Harper, the
 * checker, runs on the user's computer and reads plain text; this decides
 * what plain text it is given, and keeps only findings that are likely to
 * be right.
 *
 * Only English is checked. Chinese, Japanese and Korean, and any letters
 * that are not Latin, are blanked out before Harper sees the text, and a
 * mixed paragraph is split at complete English sentences. Shorter
 * fragments are checked for spelling alone. Math, code and links are
 * blanked out too, math and code with a stand-in word so that the
 * sentence around them still reads as one.
 */

/** How much of a piece is checked: its spelling and grammar, or its spelling alone. */
export type PieceMode = 'prose' | 'words'

/** A stretch of a document to check, such as a paragraph or a comment. */
export interface ProsePiece {
  /** Where `text` starts in the document. */
  from: number
  /**
   * The text as the checker reads it: as long as the document's text
   * there, offset for offset, with what is not checked blanked out.
   */
  text: string
  mode: PieceMode
  /** Names in the file, cell or code block this comment belongs to. */
  known?: ReadonlySet<string>
  /** Whether it had Chinese, Japanese or Korean in it, blanked out. */
  cjk: boolean
  /** Where stand-ins for math and code are in `text`. */
  standIns: [number, number][]
  /**
   * Where `text` differs from what is written, as stand-ins and blanked
   * marks, links and Chinese: grammar found next to one is not trusted,
   * since the checker did not read the text as it is.
   */
  seams: [number, number][]
}

/** A part of a piece's text that is not checked. */
export interface Mask {
  /** Offsets in the piece's text. */
  from: number
  to: number
  /** Whether a stand-in word takes its place, as for math, code and links, rather than nothing, as for marks. */
  standIn?: boolean
}

/** A finding of Harper's in one text, as its worker sends it. */
export interface HarperLint {
  /** UTF-16 offsets in the text. */
  start: number
  end: number
  /** Harper's kind of finding, such as "Spelling" or "Agreement". */
  kind: string
  /** The rule that found it, such as "SpellCheck", to turn that rule off. */
  rule: string
  message: string
  suggestions: string[]
}

/** What a finding is about: spelling and typos, grammar, or style. */
export type SpellKind = 'spelling' | 'grammar' | 'style'

export interface SpellFinding {
  /** Offsets in the document. */
  from: number
  to: number
  kind: SpellKind
  category: string
  nextWord?: string
  rule: string
  message: string
  suggestions: string[]
  /** The text it marks, as written. */
  text: string
}

/** What is checked and what is not, from the settings. */
export interface SpellOptions {
  spelling: boolean
  grammar: boolean
  /** The user's own words, which are never misspelled. */
  words: ReadonlySet<string>
  /** Rules the user turned off. */
  rulesOff: ReadonlySet<string>
}

/**
 * Rules of Harper's that are left out unless the user wants them, from
 * trying the check on the app's own manual and sandbox: the serial comma
 * and "Ctrl" for "Control" are taste; list items and table cells often
 * start small; "file name" is as good as "filename"; and in coursework
 * "i" is a number, "plugin" a noun, "hydrogens" countable, "Ph" phenyl and
 * "atm" a unit, which these rules get wrong.
 */
export const RULES_OFF_BY_DEFAULT: readonly string[] = [
  'OxfordComma',
  'ExpandControl',
  'SentenceCapitalization',
  'CompoundNouns',
  'CapitalizePersonalPronouns',
  'PhrasalVerbAsCompoundNoun',
  'PronounInflectionBe',
  'MassNouns',
  'OrthographicConsistency',
  'MergeWords',
  'DisjointPrefixes',
  'WrongNegative'
]

/** The word put in place of math and code, so that "Let $x$ be" reads "Let x be". */
export const STAND_IN = 'x'

// Han, kana, Hangul, Bopomofo, and the punctuation and full-width forms that go with them.
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}　-〿＀-￯⺀-⿟㇀-㇯]/u
const CJK_ALL = new RegExp(CJK.source, 'gu')
// Letters of any other script than Latin, as Greek in "α particles": not English.
const OTHER_LETTER = /[\p{L}\p{M}]/u
const LATIN = /[\p{Script=Latin}\p{M}]/u

/** Whether the text has any Chinese, Japanese or Korean in it. */
export function hasCjk(text: string): boolean {
  return CJK.test(text)
}

/**
 * Words and the like that are not English prose: names in code such as
 * `n_samples`, `fooBar` and `np.array`, acronyms such as `ODE`, anything
 * with a digit in it, web addresses, e-mail addresses, file paths, LaTeX
 * commands written outside math, and tags.
 */
export function codeLikeMasks(text: string): Mask[] {
  const masks: Mask[] = []
  const add = (from: number, to: number): void => {
    masks.push({ from, to, standIn: true })
  }
  // Web and e-mail addresses first: they hold dots and slashes the rest would split.
  const address = /\b(?:https?:\/\/|www\.|file:\/\/|mailto:)[^\s<>()]*[^\s<>().,;:!?'"]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
  for (const match of text.matchAll(address)) add(match.index, match.index + match[0].length)
  const inAddress = (at: number): boolean => masks.some((mask) => at >= mask.from && at < mask.to)
  const token = /[\\#]?[\p{L}\p{N}_]+(?:(?:['’.\-/:]|::)[\p{L}\p{N}_]+)*/gu
  for (const match of text.matchAll(token)) {
    const word = match[0]
    const from = match.index
    if (inAddress(from)) continue
    // A file's extension, as .tex or .py.
    const extension = text[from - 1] === '.' && (from < 2 || /[\s`'"(]/.test(text[from - 2]))
    if (extension) add(from - 1, from + word.length)
    else if (isCodeLike(word)) add(from, from + word.length)
  }
  return masks
}

function isCodeLike(word: string): boolean {
  if (word.startsWith('\\') || word.startsWith('#')) return true
  if (/[\d_]/.test(word)) return true
  if (word.includes('::')) return true
  // A path, as src/main.ts, or a unit, as m/s; "and/or" and "input/output" are words.
  if (word.includes('/')) {
    const parts = word.split('/')
    return parts.length > 2 || parts.some((part) => part.length <= 1 || part.includes('.'))
  }
  // Dotted names, as np.array or os.path.join; "e.g" and "U.S" are not.
  if (word.includes('.') && word.split('.').every((part) => part.length >= 2)) return true
  for (const part of word.split(/['’.\-]/)) {
    // camelCase and the like: a capital after a small letter, as fooBar, NumPy or KaTeX.
    if (/\p{Ll}\p{Lu}/u.test(part)) return true
    // Acronyms, as ODE or DNA.
    if (part.length >= 2 && /^\p{Lu}+s?$/u.test(part) && /\p{Lu}{2}/u.test(part)) return true
  }
  return false
}

/**
 * The piece for the text `text` at `from` in a document: with `masks`
 * blanked out, then any Chinese and other non-Latin letters, then what
 * looks like code. Line breaks become spaces, so that the lines of one
 * paragraph read as one text.
 */
export function makePiece(text: string, from: number, masks: readonly Mask[], mode: PieceMode): ProsePiece {
  const chars = text.split('')
  const standIns: [number, number][] = []
  const apply = (mask: Mask): void => {
    const start = Math.max(0, mask.from)
    const end = Math.min(chars.length, mask.to)
    if (end <= start) return
    for (let at = start; at < end; at++) chars[at] = ' '
    if (mask.standIn) {
      chars[start] = STAND_IN
      standIns.push([start, start + 1])
    }
  }
  for (const mask of masks) apply(mask)
  let shown = chars.join('')
  let cjk = false
  // Anything not Latin is blanked out, Chinese above all; a piece that had Chinese is checked for spelling alone.
  shown = shown.replace(/[\s\S]/gu, (char) => {
    if (CJK.test(char)) {
      cjk = true
      return ' '.repeat(char.length)
    }
    if (OTHER_LETTER.test(char) && !LATIN.test(char)) return ' '.repeat(char.length)
    return char
  })
  const blanked = shown.split('')
  for (const mask of codeLikeMasks(shown)) {
    for (let at = mask.from; at < mask.to; at++) blanked[at] = ' '
    blanked[mask.from] = STAND_IN
    standIns.push([mask.from, mask.from + 1])
  }
  shown = blanked.join('').replace(/[\n\r\t\f\v]/g, ' ')
  const seams: [number, number][] = []
  for (let at = 0; at < shown.length; at++) {
    if (shown[at] === text[at] || /\s/.test(text[at])) continue
    const last = seams[seams.length - 1]
    if (last && last[1] === at) last[1] = at + 1
    else seams.push([at, at + 1])
  }
  return { from, text: shown, mode: cjk ? 'words' : mode, cjk, standIns: standIns.sort((a, b) => a[0] - b[0]), seams }
}

/**
 * Inside mixed prose, give complete English sentences their own grammar pass.
 * Keep the other words in spelling mode. Offset every part back to the original
 * Markdown, including after astral characters and inline formatting.
 */
export function noteProse(text: string, from: number, masks: Mask[], mode: PieceMode): ProsePiece[] {
  const piece = makePiece(text, from, masks, mode)
  if (!piece.cjk || mode === 'words') return [piece]
  const visible = text.split('')
  for (const mask of masks) visible.fill(' ', mask.from, mask.to)
  const spans: [number, number][] = []
  let start = 0
  const scan = (end: number): void => {
    if (end <= start) return
    const shown = piece.text.slice(start, end)
    let previous = 0
    const consider = (to: number): void => {
      const part = shown.slice(previous, to)
      const english = part.trim()
      if (/^[A-Z]/.test(english) && ((english.match(/[A-Za-z]+/g)?.length ?? 0) >= 3 ||
          /^(I|We|They|You|It|He|She)\s+\w+/.test(english))) {
        const at = start + previous + part.length - part.trimStart().length
        spans.push([at, at + english.length])
      }
      previous = to
    }
    for (const stop of shown.matchAll(/[.!?]+(?=\s|$)/g)) {
      const to = stop.index + stop[0].length
      if (/\b(?:Dr|Prof|Mr|Ms|Mrs|e\.g|i\.e|[A-Z])\.$/.test(shown.slice(Math.max(0, to - 8), to))) continue
      consider(to)
    }
    if (/[。！？]/.test(text[end] ?? '')) consider(shown.length)
  }
  for (const match of visible.join('').matchAll(CJK_ALL)) {
    scan(match.index)
    start = match.index + match[0].length
  }
  scan(text.length)
  if (!spans.length) return [piece]

  const parts: ProsePiece[] = []
  let cursor = 0
  const clipper = (ranges: [number, number][]) => {
    let first = 0
    return (to: number): [number, number][] => {
      const result: [number, number][] = []
      while (first < ranges.length && ranges[first][1] <= cursor) first++
      for (let i = first; i < ranges.length && ranges[i][0] < to; i++) {
        result.push([Math.max(0, ranges[i][0] - cursor), Math.min(to, ranges[i][1]) - cursor])
      }
      return result
    }
  }
  const seams = clipper(piece.seams)
  const standIns = clipper(piece.standIns)
  const append = (to: number, mode: PieceMode): void => {
    if (to <= cursor) return
    parts.push({
      from: from + cursor, text: piece.text.slice(cursor, to), mode, cjk: mode === 'words',
      seams: seams(to), standIns: standIns(to)
    })
    cursor = to
  }
  for (const [a, b] of spans) {
    append(a, 'words')
    append(b, 'prose')
  }
  append(text.length, 'words')
  return parts
}

/** Whether a piece has any words left to check, apart from stand-ins. */
export function hasWords(piece: ProsePiece): boolean {
  let text = piece.text
  for (const [from, to] of piece.standIns) text = text.slice(0, from) + ' '.repeat(to - from) + text.slice(to)
  return /\p{L}/u.test(text)
}

/** Kinds of Harper's that are about spelling, and those that are only style. */
const SPELLING_KINDS = new Set(['Spelling', 'Typo'])
const STYLE_KINDS = new Set(['Style', 'Enhancement', 'Redundancy'])
/**
 * Kinds left out: spacing, which blanking out math and marks upsets, and
 * long sentences, which are not mistakes.
 */
const DROPPED_KINDS = new Set(['Formatting', 'Readability'])
/** In a piece checked for spelling alone, repeated words are still caught, as "the the". */
const WORDS_KINDS = new Set([...SPELLING_KINDS, 'Repetition'])

export function kindOf(lint: Pick<HarperLint, 'kind' | 'rule'>): SpellKind {
  if (SPELLING_KINDS.has(lint.kind) || lint.rule === 'SpellCheck') return 'spelling'
  return STYLE_KINDS.has(lint.kind) ? 'style' : 'grammar'
}

/** Whether a finding is about spelling, so that the spelling switch covers it. */
function isSpelling(lint: HarperLint): boolean {
  return kindOf(lint) === 'spelling' || lint.kind === 'Repetition'
}

/** The word without accents, in small letters, to compare "Schrodinger" with "Schrödinger". */
function plain(word: string): string {
  return word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Whether the word at `at` in the text starts a sentence: nothing but space, or the end of one, before it. */
function startsSentence(text: string, at: number): boolean {
  for (let index = at - 1; index >= 0; index--) {
    const char = text[index]
    if (/\s/.test(char)) continue
    return /[.!?:;"'“‘(\[]/.test(char)
  }
  return true
}

/** Whether a seam is in `from`–`to` or next to it, with only spaces and punctuation between. */
function besideSeam(piece: ProsePiece, from: number, to: number): boolean {
  const between = /[^\p{L}\p{N}]/u
  let start = from
  while (start > 0 && between.test(piece.text[start - 1])) start--
  let end = to
  while (end < piece.text.length && between.test(piece.text[end])) end++
  return piece.seams.some(([a, b]) => a <= end && b >= start)
}

/** The app's words of science and code, in small letters. */
let stemWords: Set<string> | null = null

/** Whether a word is one of the app's words of science and code, in any case. */
function stemWord(word: string): boolean {
  stemWords ??= new Set(STEM_WORDS.map((each) => each.toLowerCase()))
  return stemWords.has(word.toLowerCase())
}

/** Whether a word with "'s" after it is one the check knows, as "scratchpad's". */
function knownPossessive(word: string, options: SpellOptions, piece: ProsePiece): boolean {
  const base = /^(.+)['’]s$/.exec(word)?.[1]
  if (!base) return false
  return stemWord(base) || listed(base, options.words) || listed(base, piece.known)
}

/**
 * Whether what a finding marks is one word the check knows: of science or
 * code, the user's, or a known name. Harper's other rules mark such words
 * too, as "adjoint" to be split into "ad joint", "equalities" as a mass
 * noun or "det" as a slip, and none of that is right for them.
 */
function knownWord(text: string, options: SpellOptions, piece: ProsePiece): boolean {
  const word = text.trim()
  if (!/^[\p{L}\p{M}][\p{L}\p{M}'’]*$/u.test(word)) return false
  return stemWord(word) || listed(word, options.words) || listed(word, piece.known) || knownPossessive(word, options, piece)
}

/** Whether a user's word, or a known name, covers this one: as written, or in small letters. */
function listed(word: string, words: ReadonlySet<string> | undefined): boolean {
  if (!words || words.size === 0) return false
  return words.has(word) || words.has(word.toLowerCase())
}

/**
 * The findings worth showing among Harper's for one piece: in its
 * document's offsets, with what is likely wrong about them left out.
 * `source` is the document's text where the piece is, as written.
 */
export function findingsOf(piece: ProsePiece, source: string, lints: readonly HarperLint[], options: SpellOptions): SpellFinding[] {
  const findings: SpellFinding[] = []
  for (const lint of [...lints].sort((a, b) => a.start - b.start || a.end - b.end)) {
    if (lint.start < 0 || lint.end > piece.text.length || lint.end <= lint.start) continue
    if (DROPPED_KINDS.has(lint.kind) || options.rulesOff.has(lint.rule)) continue
    if (piece.mode === 'words' && !WORDS_KINDS.has(lint.kind) && lint.rule !== 'SpellCheck') continue
    const spelling = isSpelling(lint)
    if (spelling ? !options.spelling : !options.grammar) continue
    const text = source.slice(lint.start, lint.end)
    // Never Chinese, nor anything that was blanked out: what Harper read must be what is written.
    if (hasCjk(text) || piece.text.slice(lint.start, lint.end) !== text) continue
    if (piece.standIns.some(([a, b]) => a < lint.end && b > lint.start)) continue
    if (lint.rule !== 'SpellCheck' && lint.kind !== 'Repetition' && knownWord(text, options, piece)) continue
    const kind = kindOf(lint)
    if (kind === 'spelling') {
      const word = text.trim()
      if (word.length <= 2 || stemWord(word) || listed(word, options.words) || listed(word, piece.known) || knownPossessive(word, options, piece)) continue
      // The end of a word joined to math, as "gon" in "$n$-gon".
      if (piece.text[lint.start - 1] === '-' && piece.seams.some(([, end]) => end === lint.start - 1)) continue
      // A capitalized word in the middle of a sentence is most likely a name, as Sylow or Noether,
      // and so is any among Chinese, as "Cmd" in 按 Cmd 点击: left alone unless Harper knows it
      // with accents, as Schrödinger for Schrodinger.
      if (/^\p{Lu}/u.test(word) && (piece.cjk || !startsSentence(piece.text, lint.start))) {
        const first = lint.suggestions[0]
        if (!first || plain(first) !== plain(word) || first === word) continue
      }
    } else if (besideSeam(piece, lint.start, lint.end)) {
      // "a $n$" reads "a x" to Harper, which would ask for "an"; "the 中文 the" reads "the the".
      continue
    }
    findings.push({
      from: piece.from + lint.start,
      to: piece.from + lint.end,
      kind,
      category: lint.kind,
      nextWord: lint.rule === 'AnA' ? /^\s+([A-Za-z][A-Za-z’'-]*)/.exec(source.slice(lint.end))?.[1] : undefined,
      rule: lint.rule,
      message: lint.message,
      suggestions: lint.suggestions.filter((suggestion, index, all) => suggestion !== text && all.indexOf(suggestion) === index).slice(0, 6),
      text
    })
  }
  return findings
}

/** The longest word the user's dictionary keeps, and how many words. */
const MAX_WORD_LENGTH = 64
const MAX_WORDS = 5000

/** The user's words from the settings: one per entry, trimmed, each once, without spaces. */
export function normalizeWords(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const words: string[] = []
  for (const entry of value) {
    if (typeof entry !== 'string') continue
    const word = entry.trim()
    if (!word || word.length > MAX_WORD_LENGTH || /\s/.test(word) || seen.has(word)) continue
    seen.add(word)
    words.push(word)
    if (words.length >= MAX_WORDS) break
  }
  return words
}

/** The user's words from text with one word per line, as the settings edit it. */
export function wordsFromText(text: string): string[] {
  return normalizeWords(text.split(/\r?\n/))
}

/** The rules turned off, from the settings: names of Harper's rules. */
export function normalizeRules(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((rule): rule is string => typeof rule === 'string' && /^[A-Za-z0-9]{1,80}$/.test(rule)))]
}

/** The text of a comment to check: what is between its marks, with lines that look like code left out. */
export function commentMasks(text: string, language: 'python' | 'cpp' | 'java'): Mask[] {
  const masks: Mask[] = []
  let offset = 0
  for (const line of text.split('\n')) {
    const lead =
      language === 'python'
        ? /^(\s*#+!?)/.exec(line)
        : /^(\s*(?:\/\/+!?|\/\*+!?|\*+(?!\/)))/.exec(line)
    const start = lead?.[0].length ?? 0
    if (start) masks.push({ from: offset, to: offset + start })
    if (language === 'java') {
      for (const item of line.matchAll(/\{@(?:code|link|literal|linkplain)\s+[^}]*\}|@(?:param|throws|exception)\s+\S+|@\w+/g)) {
        masks.push({ from: offset + item.index, to: offset + item.index + item[0].length })
      }
    }
    const end = language !== 'python' ? /\*+\/\s*$/.exec(line) : null
    if (end) masks.push({ from: offset + end.index, to: offset + line.length })
    // Keep the words around an inline example or call. Leave a placeholder
    // for the line test so that "result = mean(x)" still looks like code.
    const inline = /`[^`]+`|\b[A-Za-z_][\w.]*(?:::\w+)*\((?:[^()]|\([^()]*\))*\)/g
    const body = line.slice(start, end?.index).replace(inline, (match, index: number) => {
      const from = offset + start + index
      masks.push({ from, to: from + match.length })
      return 'x'
    })
    if (looksLikeCode(body)) masks.push({ from: offset, to: offset + line.length })
    offset += line.length + 1
  }
  return masks
}

/**
 * Whether a line of a comment is code, as commented-out code or an
 * example: an assignment, a call, a statement's end, braces, an arrow, a
 * doctest's prompt, or a directive.
 */
export function looksLikeCode(line: string): boolean {
  const text = line.trim()
  if (!text) return false
  if (/^(>>>|\.\.\.|\$ |#include|#define|#if|#pragma|@\w)/.test(text)) return true
  if (/[;{}]\s*$|^[{}]/.test(text)) return true
  if (/(^|[^=!<>])=(?!=)/.test(text) && !/\s=\s*$/.test(text) && /\w\s*=\s*\S/.test(text)) return true
  if (/\b[A-Za-z_][\w.]*\([^)]*\)/.test(text)) return true
  if (/->|=>|::|==|!=|<=|>=|\+\+|&&|\|\|/.test(text)) return true
  return false
}

/** The Chinese in a text, as found by the check that keeps it from being marked: for tests and samples. */
export function cjkRuns(text: string): string[] {
  return text.match(new RegExp(`(?:${CJK_ALL.source})+`, 'gu')) ?? []
}
