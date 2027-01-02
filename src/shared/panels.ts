import { DRAFT_ORDER } from './drafts'
import type { DraftId } from './drafts'

/**
 * The panels of the two side bars. The left bar holds the panels that find
 * the way around the folder (files, outline, links); the knowledge and
 * calculation resources (formulas, constants, chemistry, functions, the
 * variables of the problem at the cursor), the problems the checks found,
 * the timers, the to-do list, a web page, programming samples, study cards, the tablet board, and the scratchpad's drafts sit on the right. Each panel can be dragged to
 * another place, to the other bar, or hidden; the arrangement is kept in
 * the settings as a PanelLayout.
 */

/** The panels that were the left sidebar's views; their ids are the View menu's `show-<id>`. */
export type ViewPanelId =
  | 'files'
  | 'outline'
  | 'links'
  | 'formulas'
  | 'constants'
  | 'chemistry'
  | 'functions'
  | 'variables'
  | 'problems'
  | 'timer'
  | 'tasks'
  | 'web'
  | 'samples'
  | 'cards'
  | 'tablet'

export type DraftPanelId = `draft-${DraftId}`

export type PanelId = ViewPanelId | DraftPanelId

export type Side = 'left' | 'right'

/** The view panels in the View menu's order, which gives each its key. */
export const VIEW_PANELS: readonly ViewPanelId[] = ['files', 'outline', 'links', 'formulas', 'constants', 'chemistry', 'functions', 'variables', 'problems', 'timer', 'tasks', 'web', 'samples', 'cards', 'tablet']

/** The panels that find the way: they belong on the left. */
export const NAVIGATION_PANELS: readonly ViewPanelId[] = ['files', 'outline', 'links']

export function draftPanel(id: DraftId): DraftPanelId {
  return `draft-${id}`
}

/** The draft a panel holds, or null for a view panel. */
export function draftOf(panel: PanelId): DraftId | null {
  return panel.startsWith('draft-') ? (panel.slice('draft-'.length) as DraftId) : null
}

/** Every panel, in the order of the default arrangement. */
export const ALL_PANELS: readonly PanelId[] = [...VIEW_PANELS, ...DRAFT_ORDER.map(draftPanel)]

export function isPanelId(value: unknown): value is PanelId {
  return typeof value === 'string' && (ALL_PANELS as readonly string[]).includes(value)
}

/** What kind of panel it is: the bars draw a thin line where the kind changes. */
export function panelKind(panel: PanelId): 'navigation' | 'resource' | 'draft' {
  if (draftOf(panel) !== null) return 'draft'
  return (NAVIGATION_PANELS as readonly string[]).includes(panel) ? 'navigation' : 'resource'
}

export interface PanelLayout {
  /** The panels of the left bar, in order. */
  left: PanelId[]
  /** The panels of the right bar, in order. */
  right: PanelId[]
  /** Panels left out of their bar. They keep their place for when they come back. */
  hidden: PanelId[]
}

export const DEFAULT_PANEL_LAYOUT: PanelLayout = {
  left: [...NAVIGATION_PANELS],
  right: ALL_PANELS.filter((panel) => panelKind(panel) !== 'navigation'),
  hidden: []
}

/** The side a panel is on in the default arrangement. */
function defaultSide(panel: PanelId): Side {
  return DEFAULT_PANEL_LAYOUT.left.includes(panel) ? 'left' : 'right'
}

/**
 * Turns anything, such as settings written by hand or by another version,
 * into a valid arrangement: unknown and repeated panels are dropped, and a
 * panel that is missing (a new one) goes on its default side after the
 * last panel of its kind there, or at the end if it has none, so that a
 * new resource does not land among the drafts.
 */
export function normalizePanelLayout(raw: unknown): PanelLayout {
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const seen = new Set<PanelId>()
  const list = (value: unknown): PanelId[] => {
    if (!Array.isArray(value)) return []
    const result: PanelId[] = []
    for (const item of value) {
      if (isPanelId(item) && !seen.has(item)) {
        seen.add(item)
        result.push(item)
      }
    }
    return result
  }
  if (!Array.isArray(input.left) && !Array.isArray(input.right)) return clone(DEFAULT_PANEL_LAYOUT)
  const layout: PanelLayout = { left: list(input.left), right: list(input.right), hidden: [] }
  for (const panel of ALL_PANELS) {
    if (seen.has(panel)) continue
    const list = layout[defaultSide(panel)]
    const kind = panelKind(panel)
    let last = -1
    list.forEach((other, index) => {
      if (panelKind(other) === kind) last = index
    })
    list.splice(last === -1 ? list.length : last + 1, 0, panel)
  }
  const hidden = Array.isArray(input.hidden) ? input.hidden.filter(isPanelId) : []
  layout.hidden = ALL_PANELS.filter((panel) => hidden.includes(panel))
  return layout
}

function clone(layout: PanelLayout): PanelLayout {
  return { left: [...layout.left], right: [...layout.right], hidden: [...layout.hidden] }
}

export function sideOf(layout: PanelLayout, panel: PanelId): Side {
  return layout.left.includes(panel) ? 'left' : 'right'
}

export function isHidden(layout: PanelLayout, panel: PanelId): boolean {
  return layout.hidden.includes(panel)
}

/** The panels a bar shows, in order. */
export function shownPanels(layout: PanelLayout, side: Side): PanelId[] {
  return layout[side].filter((panel) => !layout.hidden.includes(panel))
}

/**
 * Puts a panel on `side` before the panel at `index` of that side's list
 * (counting hidden ones), or at its end. A hidden panel that is moved shows again.
 */
export function movePanel(layout: PanelLayout, panel: PanelId, side: Side, index?: number): PanelLayout {
  // The index counts the list as it was, with the panel still in it.
  const anchor = index === undefined ? undefined : layout[side][index]
  if (anchor === panel) return setPanelHidden(layout, panel, false)
  const next = clone(layout)
  next.left = next.left.filter((other) => other !== panel)
  next.right = next.right.filter((other) => other !== panel)
  const list = next[side]
  list.splice(anchor === undefined ? list.length : list.indexOf(anchor), 0, panel)
  next.hidden = next.hidden.filter((other) => other !== panel)
  return next
}

export function setPanelHidden(layout: PanelLayout, panel: PanelId, hidden: boolean): PanelLayout {
  const next = clone(layout)
  next.hidden = hidden
    ? ALL_PANELS.filter((other) => other === panel || layout.hidden.includes(other))
    : layout.hidden.filter((other) => other !== panel)
  return next
}

export function sameLayout(a: PanelLayout, b: PanelLayout): boolean {
  const same = (x: PanelId[], y: PanelId[]): boolean => x.length === y.length && x.every((item, index) => item === y[index])
  return same(a.left, b.left) && same(a.right, b.right) && same(a.hidden, b.hidden)
}
