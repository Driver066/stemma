/** Every page uses the same drawing coordinates, independent of either display. */
export const INK_WIDTH = 1200
export const INK_HEIGHT = 850
export const MAX_INK_PAGES = 32

export type InkPoint = [number, number, number]
export interface InkStroke {
  id: string
  color: string
  width: number
  dashed?: boolean
  points: InkPoint[]
}

type PageEdit =
  | { type: 'draw'; stroke: InkStroke }
  | { type: 'erase'; ids: string[] }
  | { type: 'clear' }
  | { type: 'undo' }
  | { type: 'redo' }

/** Selecting the first index beyond the last page appends one blank page. */
export type InkAction = PageEdit | { type: 'page'; page: number }

export type IpadPhase = 'pairing' | 'waiting' | 'online' | 'offline' | 'closed' | 'full'

/** Only the opening desktop window receives these events. */
export interface IpadStatus {
  phase: IpadPhase
  url: string
  address: string
  peer?: string
  page: number
  pages: InkStroke[][]
  strokes: InkStroke[]
  preview: InkStroke | null
  pending: number
}

/** Keep short bursts of edits together without queuing a large transfer ahead of live ink. */
export const MAX_INK_BATCH = 16

/** A transient preview never changes the board or advances the acknowledgement. */
export interface IpadRequest {
  key: string
  token?: string
  seq?: number
  action?: InkAction
  /** Consecutive edits after action, beginning with seq + 1. */
  more?: InkAction[]
  preview?: InkStroke | null
  pending: number
  resume?: boolean
  finish?: boolean
}

export interface IpadResponse {
  phase: IpadPhase
  ack: number
  history?: InkBook
  finish?: boolean
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value)
}

function between(value: unknown, low: number, high: number): boolean {
  return typeof value === 'number' && value >= low && value <= high
}

/** Accept only ink. Never deserialize a remote Excalidraw scene, link, image or path. */
export function isInkStroke(value: unknown): value is InkStroke {
  if (!value || typeof value !== 'object') return false
  const { id, color, width, dashed, points } = value as Partial<InkStroke>
  if (Object.keys(value).length !== (dashed === undefined ? 4 : 5) ||
      (dashed !== undefined && typeof dashed !== 'boolean')) return false
  return isId(id) && typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
    && between(width, 1, 16) && Array.isArray(points) && points.length > 0 && points.length <= 8000
    && points.every((p) => Array.isArray(p) && p.length === 3 &&
      between(p[0], 0, INK_WIDTH) && between(p[1], 0, INK_HEIGHT) && between(p[2], 0, 1))
}

export function isInkAction(value: unknown): value is InkAction {
  if (!value || typeof value !== 'object') return false
  const action = value as InkAction
  const size = Object.keys(value).length
  switch (action.type) {
    case 'draw': return size === 2 && isInkStroke(action.stroke)
    case 'erase': return size === 2 && Array.isArray(action.ids) && action.ids.length > 0 && action.ids.length <= 2000 && action.ids.every(isId)
    case 'page': return size === 2 && Number.isInteger(action.page) && action.page >= 0 && action.page < MAX_INK_PAGES
    case 'clear':
    case 'undo':
    case 'redo': return size === 1
    default: return false
  }
}

/** Store each stroke only once in the changes, including its original stacking order. */
interface InkChange {
  added: InkStroke[]
  removed: InkStroke[]
  positions: number[]
}

export interface InkHistory {
  strokes: InkStroke[]
  undo: InkChange[]
  redo: InkChange[]
}

export function emptyInk(): InkHistory {
  return { strokes: [], undo: [], redo: [] }
}

/** Used on both sides so optimistic drawing and replay after a lost reply agree. */
export function applyInk(history: InkHistory, action: PageEdit): InkHistory {
  const { strokes, undo, redo } = history
  let change: InkChange | undefined
  if (action.type === 'draw') {
    if (strokes.some((line) => line.id === action.stroke.id)) return history
    change = { added: [action.stroke], removed: [], positions: [] }
  } else if (action.type === 'clear') {
    if (!strokes.length) return history
    change = { added: [], removed: strokes, positions: strokes.map((_, i) => i) }
  } else if (action.type === 'erase') {
    const ids = new Set(action.ids)
    const positions: number[] = []
    strokes.forEach((line, i) => { if (ids.has(line.id)) positions.push(i) })
    if (!positions.length) return history
    change = { added: [], removed: positions.map((i) => strokes[i]), positions }
  } else {
    const stack = action.type === 'undo' ? undo : redo
    change = stack[stack.length - 1]
    if (!change) return history
  }
  const backwards = action.type === 'undo'
  const remove = new Set((backwards ? change.added : change.removed).map((s) => s.id))
  const next = strokes.filter((s) => !remove.has(s.id))
  if (backwards) {
    for (const [i, stroke] of change.removed.entries()) next.splice(change.positions[i], 0, stroke)
    return { strokes: next, undo: undo.slice(0, -1), redo: [...redo, change] }
  }
  next.push(...change.added)
  return { strokes: next, undo: [...undo.slice(-49), change], redo: action.type === 'redo' ? redo.slice(0, -1) : [] }
}

/** Navigation is sequenced with edits, but never becomes an undo step. */
export interface InkBook {
  page: number
  pages: InkHistory[]
}

export function emptyBook(): InkBook {
  return { page: 0, pages: [emptyInk()] }
}

export function applyBook(book: InkBook, action: InkAction): InkBook {
  const { page, pages } = book
  if (action.type === 'page') {
    const index = action.page
    if (!Number.isInteger(index) || index < 0 || index > pages.length || index >= MAX_INK_PAGES || index === page) return book
    return { page: index, pages: index === pages.length ? [...pages, emptyInk()] : pages }
  }
  const sheet = applyInk(pages[page], action)
  if (sheet === pages[page]) return book
  const next = pages.slice()
  next[page] = sheet
  return { page, pages: next }
}

export function inkView({ page, pages }: InkBook) {
  return { page, pages: pages.map(sheet => sheet.strokes), strokes: pages[page].strokes }
}

/** A batch can edit several pages before a single desktop notification. */
export type IpadUpdate = Omit<IpadStatus, 'strokes' | 'pages'> & {
  changes?: { page: number; strokes: InkStroke[]; order: string[] }[]
}

/** No point data on previews or when flipping between existing pages. */
export function ipadUpdate({ pages, strokes: _, ...status }: IpadStatus, sent: InkStroke[][]): IpadUpdate {
  const update: IpadUpdate = status
  pages.forEach((strokes, page) => {
    if (strokes === sent[page]) return
    const previous = new Set(sent[page]?.map(line => line.id))
    const added = strokes.filter(line => !previous.has(line.id))
    update.changes ??= []
    update.changes.push({ page, strokes: added, order: strokes.map(line => line.id) })
  })
  return update
}
