import { EditorSelection, EditorState, StateEffect, StateField } from '@codemirror/state'
import type { ChangeDesc, Range, Transaction, TransactionSpec } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import type { Expansion } from './template'

/**
 * The stops of the snippets that were expanded and not yet walked through.
 * Tab goes to the next stop and Shift+Tab to the previous one. A snippet
 * expanded at a stop of another one puts its own stops before the rest of
 * the outer one's, so that Tab first finishes the inner snippet.
 */

interface StopRange {
  from: number
  to: number
}

/** The stops with one number: they are visited, and edited, together. */
interface StopGroup {
  ranges: readonly StopRange[]
  /** Started out holding text, which is selected so that typing replaces it. */
  placeholder: boolean
  /** The final, empty stop after a formula inserted from the library. */
  formulaEnd?: boolean
}

interface Tabstops {
  groups: readonly StopGroup[]
  /** The group the cursor is at. */
  index: number
}

const startStops = StateEffect.define<readonly StopGroup[]>()
const moveToStop = StateEffect.define<number>()
const endStops = StateEffect.define<null>()

/**
 * The stops that the transactions started inside `offset..offset + length`,
 * moved back by `offset`: for an editor that shows that part of the text,
 * such as a table cell being edited (tableCells.ts).
 */
export function startedStops(transactions: readonly Transaction[], offset: number, length: number): StateEffect<unknown>[] {
  const effects: StateEffect<unknown>[] = []
  for (const transaction of transactions) {
    for (const effect of transaction.effects) {
      if (!effect.is(startStops)) continue
      const groups = effect.value
        .map((group) => ({
          ...group,
          ranges: group.ranges
            .filter(({ from, to }) => from >= offset && to <= offset + length)
            .map(({ from, to }) => ({ from: from - offset, to: to - offset }))
        }))
        .filter((group) => group.ranges.length > 0)
      if (groups.length > 0) effects.push(startStops.of(groups))
    }
  }
  return effects
}

function mapGroups(groups: readonly StopGroup[], changes: ChangeDesc): StopGroup[] {
  return groups.map((group) => ({
    ...group,
    // Once its text is edited, a placeholder is ordinary text.
    placeholder:
      group.placeholder && !group.ranges.some(({ from, to }) => changes.touchesRange(from, to)),
    // Text typed at either end of a stop becomes part of it.
    ranges: group.ranges.map(({ from, to }) => ({
      from: changes.mapPos(from, -1),
      to: changes.mapPos(to, 1)
    }))
  }))
}

class StopWidget extends WidgetType {
  toDOM(): HTMLElement {
    const node = document.createElement('span')
    node.className = 'cm-snippet-stop'
    node.setAttribute('aria-hidden', 'true')
    return node
  }

  eq(): boolean {
    return true
  }
}

const stopWidget = Decoration.widget({ widget: new StopWidget(), side: 1 })
const stopMark = Decoration.mark({ class: 'cm-snippet-placeholder' })

/** Marks the stops that Tab has yet to reach. */
function decorate(value: Tabstops | null): DecorationSet {
  if (!value) return Decoration.none
  const decorations: Range<Decoration>[] = []
  for (const group of value.groups.slice(value.index + 1)) {
    for (const { from, to } of group.ranges) {
      decorations.push(from === to ? stopWidget.range(from) : stopMark.range(from, to))
    }
  }
  return Decoration.set(decorations, true)
}

export const tabstopField = StateField.define<Tabstops | null>({
  create: () => null,
  update(value, transaction) {
    // Undo and redo move text around under the stops; what the stops then
    // point at is no longer the snippet they came from.
    if (transaction.isUserEvent('undo') || transaction.isUserEvent('redo')) return null
    if (value && transaction.docChanged) {
      value = { ...value, groups: mapGroups(value.groups, transaction.changes) }
    }
    let moved = false
    for (const effect of transaction.effects) {
      if (effect.is(startStops)) {
        const at = value ? value.index + 1 : 0
        const groups = value ? [...value.groups] : []
        groups.splice(at, 0, ...effect.value)
        value = { groups, index: at }
        moved = true
      } else if (effect.is(moveToStop)) {
        if (value) value = { ...value, index: effect.value }
        moved = true
      } else if (effect.is(endStops)) {
        value = null
      }
    }
    // The stops are given up once the cursor leaves the snippet.
    if (value && transaction.selection && !moved) {
      const ranges = value.groups.flatMap((group) => group.ranges)
      const from = Math.min(...ranges.map((range) => range.from))
      const to = Math.max(...ranges.map((range) => range.to))
      const { head } = transaction.newSelection.main
      if (head < from || head > to) value = null
    }
    return value
  },
  provide: (field) => [
    EditorView.decorations.from(field, decorate),
    EditorState.transactionFilter.of((transaction) => leaveMirrors(transaction, field))
  ]
})

/** Whether the cursors are those of the stop they are at, one at each of its copies. */
function onMirrors(state: EditorState, value: Tabstops | null): boolean {
  const group = value?.groups[value.index]
  const { ranges } = state.selection
  if (!group || group.ranges.length < 2 || ranges.length !== group.ranges.length) return false
  return ranges.every((range) =>
    group.ranges.some(({ from, to }) => range.from >= from && range.to <= to)
  )
}

/**
 * A stop written in more than one place, as the name of an environment in
 * `\begin{}` and `\end{}`, puts a cursor at each. Moving away from it with
 * the arrows, End or the mouse leaves one cursor, where the main one goes.
 */
function leaveMirrors(
  transaction: Transaction,
  field: StateField<Tabstops | null>
): TransactionSpec | readonly TransactionSpec[] {
  const selection = transaction.selection
  if (!selection || transaction.docChanged || selection.ranges.length < 2) return transaction
  if (transaction.isUserEvent('select.snippet')) return transaction
  const value = transaction.startState.field(field, false) ?? null
  if (!onMirrors(transaction.startState, value)) return transaction
  const group = value!.groups[value!.index]
  const { head } = selection.main
  if (group.ranges.some(({ from, to }) => head >= from && head <= to)) return transaction
  return [transaction, { selection: EditorSelection.create([selection.main]), sequential: true }]
}

/**
 * Enter at a stop written in more than one place: on to the next stop, as
 * Tab, since a line break in an environment's name is never meant; with no
 * stop left, one cursor stays where the main one is. Null elsewhere.
 */
export function leaveMirroredStop(state: EditorState): TransactionSpec | null {
  const value = state.field(tabstopField, false) ?? null
  if (!onMirrors(state, value)) return null
  return moveStop(state, 1) ?? { selection: EditorSelection.create([state.selection.main]) }
}

export const tabstopTheme = EditorView.baseTheme({
  '.cm-snippet-stop': {
    display: 'inline-block',
    width: '0',
    height: '1em',
    verticalAlign: 'text-bottom',
    borderLeft: '1px solid var(--accent)',
    marginRight: '-1px',
    opacity: '0.5'
  },
  '.cm-snippet-placeholder': {
    borderRadius: '2px',
    backgroundColor: 'color-mix(in srgb, var(--accent) 16%, transparent)'
  }
})

function groupsOf(expansion: Expansion, offset: number): StopGroup[] {
  const numbers = [...new Set(expansion.stops.map((stop) => stop.number))].sort((a, b) => a - b)
  return numbers.map((number) => {
    const stops = expansion.stops.filter((stop) => stop.number === number)
    return {
      ranges: stops.map((stop) => ({ from: offset + stop.from, to: offset + stop.to })),
      placeholder: stops.some((stop) => stop.to > stop.from)
    }
  })
}

function select(group: StopGroup, whole: boolean): EditorSelection {
  return EditorSelection.create(
    group.ranges.map(({ from, to }) =>
      whole ? EditorSelection.range(from, to) : EditorSelection.cursor(to)
    )
  )
}

/**
 * Replaces `from..to` with an expansion and puts the cursor at its first
 * stop, or at its end if it has none.
 */
export function insertExpansion(
  state: EditorState,
  from: number,
  to: number,
  expansion: Expansion,
  kind: 'snippet' | 'formula' = 'snippet'
): TransactionSpec {
  const groups = groupsOf(expansion, from)
  if (kind === 'formula' && groups.length) groups[groups.length - 1].formulaEnd = true
  const active = state.field(tabstopField, false) ?? null
  const effects: StateEffect<unknown>[] = []
  // A single stop needs no remembering, unless other stops are waiting
  // behind it or it holds text that typing is to replace.
  if (groups.length > 1 || (groups.length === 1 && (active || groups[0].placeholder))) {
    effects.push(startStops.of(groups))
  }
  return {
    changes: { from, to, insert: expansion.text },
    selection:
      groups.length > 0
        ? select(groups[0], groups[0].placeholder)
        : EditorSelection.cursor(from + expansion.text.length),
    effects,
    scrollIntoView: true,
    userEvent: 'input.snippet'
  }
}

/** Whether the selection is the untouched text of the stop the cursor is at. */
export function atPlaceholder(state: EditorState): boolean {
  const value = state.field(tabstopField, false)
  const group = value?.groups[value.index]
  if (!group?.placeholder) return false
  const { main } = state.selection
  return group.ranges.some((range) => range.from === main.from && range.to === main.to)
}

/**
 * Move one stop, or skip to the end of the inserted formula on Escape.
 * An outer snippet can still have stops after that formula.
 */
export function moveStop(state: EditorState, step: 1 | -1 | 'formulaEnd'): TransactionSpec | null {
  const value = state.field(tabstopField, false)
  if (!value) return null
  const index = step === 'formulaEnd'
    ? value.groups.findIndex((group, i) => i > value.index && group.formulaEnd)
    : value.index + step
  const group = value.groups[index]
  if (!group) return null
  const last = index === value.groups.length - 1
  // Going back selects what was typed there, as it would a placeholder.
  const whole = step === -1 || group.placeholder
  return {
    selection: select(group, whole),
    // The last stop is kept only while its text waits to be replaced.
    effects: last && !group.placeholder ? endStops.of(null) : moveToStop.of(index),
    scrollIntoView: true,
    userEvent: 'select.snippet'
  }
}

/** Forgets the stops, if there are any. */
export function dropStops(state: EditorState): TransactionSpec | null {
  return state.field(tabstopField, false) ? { effects: endStops.of(null) } : null
}
