import { match as pinyinMatch } from 'pinyin-pro'

/**
 * The search of the command palette: it finds commands of the menus, pages
 * of the settings and sections of the manual by what is typed, best first.
 *
 * The query is split at spaces and every part has to match, in the name of
 * the entry or, counting for less, in the menus above it ("符号 化简" finds
 * Simplify under Symbolic Math). A part matches a name that it equals, that
 * starts with it, that has a word starting with it, or that contains it;
 * Chinese names also match the first letters of their pinyin, or the whole
 * syllables ("scjg" or "suanchu" find 算出结果); and English names match
 * letters that come in order ("wkout" finds Work Out Result).
 */

export type CommandKind = 'command' | 'setting' | 'manual'

export interface CommandEntry {
  /** Stays the same while the menus are built again, so that it can be kept as used lately. */
  id: string
  kind: CommandKind
  label: string
  /** The menus or pages above it, outermost first. */
  path: string[]
  /** Its keys as the platform writes them, such as ⇧⌘E, if it has some. */
  shortcut?: string | null
  /** Alternative search terms that do not change the visible menu name. */
  alias?: string
}

export interface RankedCommand {
  entry: CommandEntry
  score: number
  /** The places in the label that matched, to mark them. */
  marks: number[]
}

/**
 * An action such as Plot Math appears in Edit and again in Markdown.
 * Keep its highest-ranked match, so either menu path can find it and
 * recent entries still win. A name alone cannot identify an action.
 */
function distinctCommands(matches: RankedCommand[]): RankedCommand[] {
  const seen = new Set<string>()
  return matches.filter(({ entry }) => {
    if (entry.kind !== 'command' || !entry.shortcut) return true
    const key = entry.label + '\0' + entry.shortcut
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Entries of other kinds than commands count for a little less, so that a command comes first among equals. */
const KIND_PENALTY: Record<CommandKind, number> = { command: 0, setting: 6, manual: 12 }

/** How much a part found only in the menus above counts, against the same found in the name. */
const PATH_WEIGHT = 0.55

/**
 * The entries that match `query`, best first. `recent` holds the ids of
 * entries used lately, the latest first: among entries that match about
 * as well they come first, and with nothing typed they are listed first.
 */
export function rankCommands(entries: readonly CommandEntry[], query: string, recent: readonly string[] = []): RankedCommand[] {
  const recency = new Map(recent.map((id, index) => [id, index]))
  const boost = (id: string): number => {
    const at = recency.get(id)
    return at === undefined ? 0 : Math.max(1, 10 - at)
  }
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const order = new Map(entries.map((entry, index) => [entry, index]))

  if (terms.length === 0) {
    // The ones used lately, then commands in the order of the menus.
    const used = recent.map((id) => entries.find((entry) => entry.id === id)).filter((entry): entry is CommandEntry => !!entry)
    const usedIds = new Set(used.map((entry) => entry.id))
    const rest = entries.filter((entry) => entry.kind === 'command' && !usedIds.has(entry.id))
    return distinctCommands([...used, ...rest].map((entry) => ({ entry, score: 0, marks: [] })))
  }

  const whole = terms.join(' ')
  const ranked: RankedCommand[] = []
  for (const entry of entries) {
    const label = entry.label.toLowerCase()
    const path = entry.path.join(' › ').toLowerCase()
    let score = 0
    const marks = new Set<number>()
    let matched = true
    for (const term of terms) {
      const inLabel = scoreText(label, term)
      const inPath = scoreText(path, term)
      const alias = entry.alias && scoreText(entry.alias.toLowerCase(), term)
      const fromPath = inPath ? inPath.score * PATH_WEIGHT : 0
      if (inLabel && inLabel.score >= fromPath) {
        score += inLabel.score
        for (const mark of inLabel.marks) marks.add(mark)
      } else if (alias) {
        score += alias.score
      } else if (inPath) {
        score += fromPath
      } else {
        matched = false
        break
      }
    }
    if (!matched) continue
    score /= terms.length
    // Words typed with spaces between them, found together in the name.
    if (terms.length > 1 && label.includes(whole)) score += 10
    score += boost(entry.id) - KIND_PENALTY[entry.kind]
    ranked.push({ entry, score, marks: [...marks].sort((a, b) => a - b) })
  }
  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      a.entry.label.length - b.entry.label.length ||
      (order.get(a.entry) ?? 0) - (order.get(b.entry) ?? 0)
  )
  return distinctCommands(ranked)
}

interface TextMatch {
  score: number
  marks: number[]
}

const CJK = /[㐀-鿿豈-﫿]/
const LETTERS = /^[a-z]+$/

/** How well `term` matches `text`, both in lower case, or null if it does not. */
export function scoreText(text: string, term: string): TextMatch | null {
  if (text === term) return { score: 100, marks: range(0, term.length) }
  if (text.startsWith(term)) return { score: 90, marks: range(0, term.length) }
  const at = wordStart(text, term)
  if (at !== -1) return { score: 80, marks: range(at, at + term.length) }
  const inside = text.indexOf(term)
  if (inside !== -1) return { score: 70 - Math.min(inside, 10), marks: range(inside, inside + term.length) }

  // Pinyin of the Chinese in the name: the first letters, or whole syllables.
  if (LETTERS.test(term) && CJK.test(text)) {
    const found = pinyinIn(text, term)
    if (found) return found
  }

  // Letters in order, from the start of words, for English.
  if (term.length >= 2 && !CJK.test(term)) {
    const spread = inOrder(text, term)
    if (spread) return spread
  }
  return null
}

/** Where `term` starts a word of `text`, other than at its start, or -1. */
function wordStart(text: string, term: string): number {
  let from = text.indexOf(term, 1)
  while (from !== -1) {
    const before = text[from - 1]
    // After a space or a sign, or where Chinese meets Latin letters.
    if (!/[\p{L}\p{N}]/u.test(before) || (CJK.test(before) !== CJK.test(text[from]))) return from
    from = text.indexOf(term, from + 1)
  }
  return -1
}

function pinyinIn(text: string, term: string): TextMatch | null {
  let marks: number[] | null = null
  try {
    marks = pinyinMatch(text, term)
  } catch {
    return null
  }
  if (!marks || marks.length === 0) return null
  // What is typed has to cover every letter it matched: 'sz' for 设置, not a stray letter.
  const first = marks[0]
  const together = marks.every((mark, index) => index === 0 || mark === marks[index - 1] + 1)
  // Syllables scattered over the name match nearly anything, as 'hutu' would 核对推导.
  if (!together) return null
  if (first === 0) return { score: marks.length === [...text].length ? 88 : 78, marks }
  return { score: atWordStart(text, first) ? 68 : 60, marks }
}

function atWordStart(text: string, at: number): boolean {
  if (at === 0) return true
  const before = text[at - 1]
  return !/[\p{L}\p{N}]/u.test(before) || CJK.test(before) !== CJK.test(text[at])
}

/**
 * The letters of `term` in `text` in the same order, the first at the start
 * of a word, or null. Fewer gaps and more letters at starts of words score more.
 */
function inOrder(text: string, term: string): TextMatch | null {
  const marks: number[] = []
  let from = 0
  let starts = 0
  for (const char of term) {
    if (char === ' ') continue
    // A letter at the start of a word is taken before the same letter inside one.
    let at = -1
    for (let index = text.indexOf(char, from); index !== -1; index = text.indexOf(char, index + 1)) {
      if (at === -1) at = index
      if (atWordStart(text, index) && (marks.length === 0 || index !== marks[marks.length - 1] + 1)) {
        at = index
        break
      }
      // A letter right after the last one keeps them together.
      if (marks.length > 0 && index === marks[marks.length - 1] + 1) {
        at = index
        break
      }
    }
    if (at === -1) return null
    if (atWordStart(text, at)) starts++
    marks.push(at)
    from = at + 1
  }
  if (marks.length === 0 || !atWordStart(text, marks[0])) return null
  const gaps = marks[marks.length - 1] - marks[0] + 1 - marks.length
  return { score: Math.max(20, 50 + starts * 3 - Math.min(gaps, 20)), marks }
}

function range(from: number, to: number): number[] {
  const marks: number[] = []
  for (let index = from; index < to; index++) marks.push(index)
  return marks
}

/** Whether `term`, in lower case, is the pinyin of some Chinese in `text`: its first letters, or whole syllables, together. */
export function matchesPinyin(text: string, term: string): boolean {
  return LETTERS.test(term) && CJK.test(text) && pinyinIn(text.toLowerCase(), term) !== null
}

/** What the command palette finds: chosen by the first character typed. */
export type PaletteMode = 'commands' | 'tags' | 'line'

/**
 * The mode the first character of `query` picks, as in VS Code: `>` or
 * nothing for commands, `#` for tags, `:` for a line of the file in front;
 * and the rest of the query. The full-width forms that a Chinese input
 * method types (`》` `＞` `＃` `：`) count the same.
 */
export function paletteMode(query: string): { mode: PaletteMode; rest: string } {
  const first = query.charAt(0)
  if (first === '>' || first === '＞' || first === '》') return { mode: 'commands', rest: query.slice(1) }
  if (first === '#' || first === '＃') return { mode: 'tags', rest: query.slice(1) }
  if (first === ':' || first === '：') return { mode: 'line', rest: query.slice(1) }
  return { mode: 'commands', rest: query }
}
