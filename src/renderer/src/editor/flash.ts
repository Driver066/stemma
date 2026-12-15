import { Annotation, StateEffect, StateField } from '@codemirror/state'
import type { Extension, Transaction, TransactionSpec } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'

/**
 * The level of motion as the page carries it (motion.ts keeps `data-motion`
 * up to date). Read from the page so the editor's extensions don't pull in
 * the settings, and full where there is no page.
 */
function pageMotion(): string {
  if (typeof document === 'undefined') return 'full'
  return document.documentElement.dataset.motion ?? 'full'
}

/**
 * The small mark of something done in the text: a result just written, or a
 * step of working just put right, lights up for a moment with a tick after
 * it, and goes. It neither moves nor widens the text: the light is a
 * background, and the tick is drawn beside the end without taking room. With
 * motion reduced the light comes and goes without sweeping; with motion off
 * there is no mark at all.
 */

/** Marks a transaction whose insertions are a result, to light them up. */
export const resultWritten = Annotation.define<boolean>()

/** The same transaction, marked as writing a result. */
export function asResult(spec: TransactionSpec): TransactionSpec {
  const own = resultWritten.of(true)
  const annotations = spec.annotations === undefined ? [own] : Array.isArray(spec.annotations) ? [...spec.annotations, own] : [spec.annotations, own]
  return { ...spec, annotations }
}

/** Lights up a range of the text, as a step put right. */
export const flashRange = StateEffect.define<{ from: number; to: number }>({
  map: (value, mapping) => ({ from: mapping.mapPos(value.from, 1), to: mapping.mapPos(value.to, -1) })
})

const clearFlash = StateEffect.define<number>()

/** How long a mark stays, by the level of motion. */
const LASTS_MS = { full: 1100, reduced: 1300 } as const

class TickWidget extends WidgetType {
  eq(): boolean {
    return true
  }

  toDOM(): HTMLElement {
    const tick = document.createElement('span')
    tick.className = 'cm-flash-tick'
    tick.setAttribute('aria-hidden', 'true')
    tick.innerHTML = '<svg viewBox="0 0 14 14" width="14" height="14"><path d="M2.5 7.5l3 3L11.5 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    return tick
  }

  ignoreEvent(): boolean {
    return true
  }
}

let nextId = 1
/** The marks each transaction added, to take away when they have shown. */
const addedBy = new WeakMap<Transaction, number[]>()

function marks(from: number, to: number, id: number): ReturnType<Decoration['range']>[] {
  return [
    Decoration.mark({ class: 'cm-flash', attributes: { 'data-flash': String(id) } }).range(from, to),
    Decoration.widget({ widget: new TickWidget(), side: 1, flash: id }).range(to)
  ]
}

/** The ranges a transaction lights up: what a result inserted, and steps put right. */
function lit(transaction: Transaction): { from: number; to: number }[] {
  const ranges: { from: number; to: number }[] = []
  if (transaction.annotation(resultWritten)) {
    transaction.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => {
      if (toB > fromB) ranges.push({ from: fromB, to: toB })
    })
  }
  for (const effect of transaction.effects) if (effect.is(flashRange)) ranges.push(effect.value)
  return ranges.filter((range) => range.to > range.from && range.to <= transaction.newDoc.length)
}

const flashes = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(set, transaction) {
    let next = set.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(clearFlash)) {
        const id = effect.value
        next = next.update({ filter: (_from, _to, value) => value.spec.flash !== id && value.spec.attributes?.['data-flash'] !== String(id) })
      }
    }
    const ranges = lit(transaction)
    if (ranges.length > 0 && pageMotion() !== 'off') {
      const ids = ranges.map(() => nextId++)
      addedBy.set(transaction, ids)
      next = next.update({ add: ranges.flatMap((range, index) => marks(range.from, range.to, ids[index])), sort: true })
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field)
})

/**
 * Takes each mark away once it has shown, also in an editor whose tab is in
 * the back meanwhile (out of the page, but kept); not after it has closed.
 */
const clearing = ViewPlugin.fromClass(
  class {
    private timers = new Set<ReturnType<typeof setTimeout>>()

    constructor(private readonly view: EditorView) {}

    update(update: ViewUpdate): void {
      for (const transaction of update.transactions) {
        const ids = addedBy.get(transaction)
        const level = pageMotion()
        if (!ids || level === 'off') continue
        const timer = setTimeout(() => {
          this.timers.delete(timer)
          this.view.dispatch({ effects: ids.map((id) => clearFlash.of(id)) })
        }, level === 'reduced' ? LASTS_MS.reduced : LASTS_MS.full)
        this.timers.add(timer)
      }
    }

    destroy(): void {
      for (const timer of this.timers) clearTimeout(timer)
      this.timers.clear()
    }
  }
)

/** The marks of things done, for an editor of notes. */
export function flashMarks(): Extension {
  return [flashes, clearing]
}
