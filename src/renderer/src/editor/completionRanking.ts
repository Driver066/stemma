import { closeCompletion, CompletionContext, completionStatus, insertCompletionText, pickedCompletion, selectedCompletion, startCompletion } from '@codemirror/autocomplete'
import type { Completion, CompletionResult, CompletionSource } from '@codemirror/autocomplete'
import { Prec } from '@codemirror/state'
import type { EditorState, Extension } from '@codemirror/state'
import { keymap, ViewPlugin } from '@codemirror/view'
import type { EditorView, ViewUpdate } from '@codemirror/view'

/**
 * How suggestions are matched and ordered, after VS Code's
 * (src/vs/editor/contrib/suggest): a name is found by the starts of its
 * words, so `ke` finds `kinetic_energy` and `lsp` finds `linspace`; the
 * suggestion picked last time after the same letters comes first; names
 * written near the cursor come before others that match as well. And
 * Enter takes the suggestion that is shown even while a newer list is
 * still being worked out, instead of starting a new line.
 */

// ------------------------------------------------------------- Matching

export interface WordMatch {
  /** Higher is better. */
  score: number
  /** The matched parts of the label, as `from, to` pairs. */
  ranges: number[]
}

const isUpper = (char: string): boolean => char !== char.toLowerCase() && char === char.toUpperCase()
const isWordChar = (char: string): boolean => /[\p{L}\p{N}]/u.test(char)

/** Whether a word starts at `index` of `label`: its first letter, one after `_` or `.`, or a capital after a small letter. */
function wordStartAt(label: string, index: number): boolean {
  if (index === 0) return true
  const char = label[index]
  const before = label[index - 1]
  if (!isWordChar(char)) return false
  if (!isWordChar(before)) return true
  return isUpper(char) && !isUpper(before)
}

function rangesOf(positions: number[]): number[] {
  const ranges: number[] = []
  for (const position of positions) {
    if (ranges.length && ranges[ranges.length - 1] === position) ranges[ranges.length - 1] = position + 1
    else ranges.push(position, position + 1)
  }
  return ranges
}

/**
 * Matches the words of `label` by their starts: each letter typed either
 * follows the last one matched or begins a word of the label. Finds
 * `kinetic_energy` from `ke` or `kinEn`, `area_of_circle` from `aoc`.
 */
function byWords(pattern: string, label: string): number[] | null {
  const lower = label.toLowerCase()
  const wanted = pattern.toLowerCase()
  // Depth-first, so that `ke` in `kinetic_energy` can pass over the `e` of `kinetic`.
  // Places already found to lead nowhere are not searched again, which keeps a long name with many words quick.
  const positions: number[] = []
  const failed = new Set<number>()
  const search = (p: number, from: number, contiguous: boolean): boolean => {
    if (p === wanted.length) return true
    const key = (p * (lower.length + 1) + from) * 2 + (contiguous ? 1 : 0)
    if (failed.has(key)) return false
    for (let i = from; i < lower.length; i++) {
      const adjacent = contiguous && i === from
      if (lower[i] !== wanted[p] || !(adjacent || wordStartAt(label, i))) continue
      positions.push(i)
      if (search(p + 1, i + 1, true)) return true
      positions.pop()
    }
    failed.add(key)
    return false
  }
  if (!wordStartAt(label, 0) || lower[0] !== wanted[0]) return null
  positions.push(0)
  return search(1, 1, true) ? positions : null
}

/**
 * Scores how well what was typed matches a label: a prefix of the same
 * case best, then one in another case, then by the starts of words, then,
 * for three letters or more that begin the label in the same case, the
 * letters in order with gaps, so that `\veps` finds `\varepsilon` while
 * `pri` does not find `PermissionError`.
 */
export function matchWord(typed: string, label: string): WordMatch | null {
  // A LaTeX command is matched after its backslash.
  let offset = 0
  if (typed.startsWith('\\') && label.startsWith('\\')) {
    typed = typed.slice(1)
    label = label.slice(1)
    offset = 1
  }
  const shift = (ranges: number[]): number[] => ranges.map((at) => at + offset)
  if (typed === '') return { score: 0, ranges: [] }
  if (label.startsWith(typed)) return { score: label === typed ? 420 : 400, ranges: shift([0, typed.length]) }
  if (label.toLowerCase().startsWith(typed.toLowerCase())) return { score: label.length === typed.length ? 370 : 350, ranges: shift([0, typed.length]) }
  const words = byWords(typed, label)
  if (words) {
    let jumps = 0
    for (let i = 1; i < words.length; i++) if (words[i] !== words[i - 1] + 1) jumps++
    return { score: 300 - jumps * 5, ranges: shift(rangesOf(words)) }
  }
  if (typed.length < 3 || label[0] !== typed[0]) return null
  const lower = label.toLowerCase()
  const positions = [0]
  for (let i = 1, at = 1; i < typed.length; i++, at++) {
    at = lower.indexOf(typed[i].toLowerCase(), at)
    if (at < 0) return null
    positions.push(at)
  }
  const gaps = positions[positions.length - 1] - positions.length + 1
  return { score: 100 - Math.min(gaps, 50), ranges: shift(rangesOf(positions)) }
}

// --------------------------------------------------------------- Memory

const MEMORY_KEY = 'stemma.completionMemory'
const MEMORY_SIZE = 200

/** What was picked after which letters, as `scope/letters` → label, the latest last. */
let memory: Map<string, string> | null = null

function loadMemory(): Map<string, string> {
  if (memory) return memory
  memory = new Map()
  try {
    const saved = JSON.parse(localStorage.getItem(MEMORY_KEY) ?? '[]') as unknown
    if (Array.isArray(saved)) {
      for (const entry of saved) {
        if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string') memory.set(entry[0], entry[1])
      }
    }
  } catch {
    // A memory that cannot be read starts empty.
  }
  return memory
}

/** Remembers that `label` was picked after `typed`, in this kind of text. */
export function rememberPick(scope: string, typed: string, label: string): void {
  if (!typed) return
  const remembered = loadMemory()
  const key = `${scope}/${typed}`
  remembered.delete(key)
  remembered.set(key, label)
  while (remembered.size > MEMORY_SIZE) remembered.delete(remembered.keys().next().value as string)
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify([...remembered]))
  } catch {
    // Not kept past this run.
  }
}

/** The label picked last after the longest part of `typed` that something was picked after. */
export function recalledPick(scope: string, typed: string): string | null {
  if (!typed) return null
  const remembered = loadMemory()
  for (let length = typed.length; length > 0; length--) {
    const label = remembered.get(`${scope}/${typed.slice(0, length)}`)
    if (label !== undefined) return label
  }
  return null
}

/** Forgets what was picked; for tests. */
export function forgetPicks(): void {
  memory = new Map()
  try {
    localStorage.removeItem(MEMORY_KEY)
  } catch {
    // Nothing kept.
  }
}

// ------------------------------------------------------------- Locality

/** How many lines either side of the cursor count as near. */
const NEAR_LINES = 40

/** The names written near `pos`, but not the one being typed there. */
function namesNear(state: EditorState, pos: number, typedFrom: number): Set<string> {
  const line = state.doc.lineAt(pos)
  const first = state.doc.line(Math.max(1, line.number - NEAR_LINES))
  const last = state.doc.line(Math.min(state.doc.lines, line.number + NEAR_LINES))
  const text = state.sliceDoc(first.from, typedFrom) + ' ' + state.sliceDoc(pos, last.to)
  return new Set(text.match(/\\?[\p{L}_$][\p{L}\p{N}_$]*/gu) ?? [])
}

// -------------------------------------------------------------- Ranking

/** Which kind of text a suggestion was for, so that what is remembered of it stays with that kind. */
const scopes = new WeakMap<Completion, string>()
/** Where the text that a suggestion replaces began when it was last listed. */
const starts = new WeakMap<Completion, number>()

/** The plain name of a suggestion, as matched and remembered. */
const nameOf = (option: Completion): string => option.label

function compareNames(a: Completion, b: Completion): number {
  const left = (a as { sortText?: string }).sortText ?? a.label
  const right = (b as { sortText?: string }).sortText ?? b.label
  return left < right ? -1 : left > right ? 1 : 0
}

/**
 * The options of `result` that match what is typed from `from` to `pos`,
 * best first, with the one picked last after those letters on top.
 */
function rank(
  options: readonly Completion[],
  state: EditorState,
  from: number,
  pos: number,
  scope: string,
  near: Set<string>
): { options: Completion[]; matches: Map<Completion, number[]> } {
  const typed = state.sliceDoc(from, pos)
  const matches = new Map<Completion, number[]>()
  const scored: { option: Completion; score: number }[] = []
  for (const option of options) {
    const match = matchWord(typed, nameOf(option))
    if (!match) continue
    scopes.set(option, scope)
    starts.set(option, from)
    const shown = option.displayLabel
    matches.set(option, shown === undefined || shown === option.label ? match.ranges : (matchWord(typed, shown)?.ranges ?? []))
    // Names written nearby win over names that match as well; a boost moves a name within its kind of match.
    const score = match.score + (option.boost ?? 0) * 10 + (near.has(option.label) ? 3 : 0)
    scored.push({ option, score })
  }
  scored.sort((a, b) => b.score - a.score || compareNames(a.option, b.option))
  const ranked = scored.map((entry) => entry.option)
  const recalled = recalledPick(scope, typed)
  if (recalled !== null) {
    const at = ranked.findIndex((option) => nameOf(option) === recalled)
    if (at > 0) ranked.unshift(...ranked.splice(at, 1))
  }
  return { options: ranked, matches }
}

function ensureAnchored(pattern: RegExp): RegExp {
  return new RegExp(`^(?:${pattern.source})$`, pattern.flags)
}

/** Whether `text` is still something that `result` was found for. */
function stillValid(result: CompletionResult, text: string, from: number, to: number, state: EditorState): boolean {
  const validFor = result.validFor
  if (!validFor) return /^[\w$]*$/.test(text)
  if (typeof validFor === 'function') return validFor(text, from, to, state)
  return ensureAnchored(validFor).test(text)
}

/** The lists a language server gave, as opposed to the editor's own, which stand in while a server is slow. */
export const serverResults = new WeakSet<CompletionResult>()

/** How long typing pauses before an incomplete list is asked for again. */
const REFRESH_MS = 150

/**
 * The suggestions of `source`, matched and ordered as described above
 * instead of by the editor's own matching. Typing on filters the list
 * that was found, without asking the source again, until what is typed
 * is no longer a name; a list that was empty is asked again at the next
 * letter.
 *
 * A list a language server says is incomplete (one with no `validFor`) is
 * filtered too while more letters are typed, so that it never greys out
 * under the cursor, and is asked for again when typing pauses: the new list
 * replaces it if it has anything else to show. Deleting back past the
 * letters it was asked for asks again at once.
 */
export function rankedSource(source: CompletionSource, scope: string | ((context: CompletionContext) => string)): CompletionSource {
  /** A newer list, found while typing paused, for the editor to show at the place it was asked for. */
  let fresh: { view: EditorView; from: number; typed: string; result: CompletionResult } | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  return async (context) => {
    let inner: CompletionResult | null
    const word = context.state.sliceDoc(fresh?.from ?? context.pos, context.pos)
    if (fresh && fresh.view === context.view && fresh.typed === word) {
      inner = fresh.result
      fresh = null
    } else {
      fresh = null
      inner = await source(context)
    }
    if (!inner || inner.filter === false) return inner
    const found = inner
    const kind = typeof scope === 'string' ? scope : scope(context)
    const near = namesNear(context.state, context.pos, found.from)
    const incomplete = !found.validFor
    const asked = context.state.sliceDoc(found.from, context.pos)
    const view = context.view

    const refresh = (from: number): void => {
      clearTimeout(timer)
      if (!view) return
      timer = setTimeout(() => {
        const state = view.state
        const head = state.selection.main.head
        const typed = state.sliceDoc(from, head)
        if (completionStatus(state) !== 'active' || head < from || !/^[\w$]*$/.test(typed) || !focused(view)) return
        void Promise.resolve(source(new CompletionContext(state, head, false, view))).then((result) => {
          // Only the server's own answer replaces its list: the editor's own suggestions stand in when it is slow.
          if (!result || !serverResults.has(result) || result.from !== from || view.state.doc !== state.doc) return
          const now = rank(found.options, state, from, head, kind, near).options.map((option) => option.label)
          const next = rank(result.options, state, from, head, kind, near).options.map((option) => option.label)
          if (now.length === next.length && now.every((label, i) => label === next[i])) return
          fresh = { view, from, typed, result }
          startCompletion(view)
        })
      }, REFRESH_MS)
    }

    const build = (state: EditorState, from: number, pos: number): CompletionResult => {
      const { options, matches } = rank(found.options, state, from, pos, kind, near)
      return {
        ...found,
        from,
        to: pos,
        options,
        filter: false,
        validFor: undefined,
        getMatch: (option) => matches.get(option) ?? [],
        update: (_current, nextFrom, _nextTo, next) => {
          if (found.options.length === 0) return null
          const typed = next.state.sliceDoc(nextFrom, next.pos)
          if (next.pos < nextFrom || !stillValid(found, typed, nextFrom, next.pos, next.state)) return null
          if (incomplete) {
            // Fewer letters than the list was asked for may match names it left out.
            if (!typed.startsWith(asked)) return null
            if (typed !== asked) refresh(nextFrom)
          }
          return build(next.state, nextFrom, next.pos)
        }
      }
    }
    return build(context.state, found.from, context.pos)
  }
}

// ------------------------------------------------- Picking and Enter

/** The start of the name being typed before `pos`, as a suggestion would replace it. */
function nameStart(state: EditorState, pos: number, label: string): number {
  const line = state.doc.lineAt(pos)
  const before = line.text.slice(0, pos - line.from)
  const name = (label.startsWith('\\') ? /\\[A-Za-z]*$/ : /[\w$]*$/).exec(before)
  return pos - (name?.[0].length ?? 0)
}

/** The suggestion last highlighted in each editor, kept while a newer list is worked out. */
export const shownCompletion = ViewPlugin.fromClass(
  class {
    current: Completion | null = null

    update({ state }: ViewUpdate): void {
      const selected = selectedCompletion(state)
      if (selected || completionStatus(state) !== 'pending') this.current = selected
    }
  }
)

/**
 * Takes the suggestion that is shown when the list is being worked out
 * again, as after a letter typed while a language server answers: the
 * editor greys the list out then, and Enter would start a new line.
 */
function acceptShown(view: EditorView): boolean {
  if (completionStatus(view.state) !== 'pending' || view.state.selection.ranges.length > 1) return false
  const completion = view.plugin(shownCompletion)?.current
  // Only a suggestion ranked here, whose start is known: a link's, as `[[Folder/No`, replaces more than a name.
  const from = completion ? starts.get(completion) : undefined
  if (!completion || from === undefined) return false
  const pos = view.state.selection.main.head
  if (from > pos) return false
  const typed = view.state.sliceDoc(from, pos)
  if (!typed || /\s/.test(typed) || !matchWord(typed, completion.label)) return false
  const apply = completion.apply ?? completion.label
  if (typeof apply === 'string') {
    view.dispatch({ ...insertCompletionText(view.state, apply, from, pos), annotations: pickedCompletion.of(completion) })
  } else {
    apply(view, completion, from, pos)
  }
  return true
}

/** Whether the editor holds the focus within its window; a window in the background still counts. */
function focused(view: EditorView): boolean {
  return view.root.activeElement === view.contentDOM
}

/** Remembers what each pick was typed after and closes a list that opens in an editor left meanwhile. */
const tracker = ViewPlugin.fromClass(
  class {
    constructor(readonly view: EditorView) {}
    update(update: ViewUpdate): void {
      for (const tr of update.transactions) {
        const picked = tr.annotation(pickedCompletion)
        if (!picked) continue
        const scope = scopes.get(picked)
        if (scope === undefined) continue
        const pos = tr.startState.selection.main.head
        const from = Math.min(pos, starts.get(picked) ?? nameStart(tr.startState, pos, picked.label))
        rememberPick(scope, tr.startState.sliceDoc(from, pos), nameOf(picked))
      }
      // A list that arrives after the editor was left (Shift+Enter ran the cell and moved on)
      // would stay open over the next cell; blur only closes one already shown.
      if (completionStatus(update.state) === 'active' && completionStatus(update.startState) !== 'active' && !focused(update.view)) {
        const view = update.view
        setTimeout(() => {
          if (!focused(view)) closeCompletion(view)
        })
      }
    }
  }
)

/**
 * Memory of picks and Enter on a list being worked out; with `tab`, Tab
 * does as Enter.
 */
export function rankingSupport(tab = false): Extension {
  const keys = [{ key: 'Enter', run: acceptShown }]
  if (tab) keys.push({ key: 'Tab', run: acceptShown })
  return [tracker, shownCompletion, Prec.highest(keymap.of(keys))]
}
