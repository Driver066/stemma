import { createChannel } from './events'

/** Feedback, reminders, and failures that need explicit dismissal, respectively. */
export const toasts = createChannel<string>()
export const notices = createChannel<string>()
export const alerts = createChannel<string>()
export const inlineMessages = createChannel<string>()
export const resetNotifications = createChannel<void>()
export const computing = createChannel<number>()
export const showSaveIssue = createChannel<string>()

export type Kind = 'toast' | 'notice' | 'alert' | 'inline'
export interface Message {
  id: number
  text: string
  kind: Kind
  count: number
  time: number
}

export interface NotificationState {
  cards: Message[]
  history: Message[]
}

export const emptyNotifications: NotificationState = { cards: [], history: [] }

function same(a: Message, b: Message): boolean {
  return a.kind === b.kind && a.text === b.text
}

/** Newest first. Keep the newest timestamp and id when two rows become neighbors. */
function adjacentRows(items: Message[]): Message[] {
  const rows: Message[] = []
  for (const item of items) {
    const last = rows.at(-1)
    if (last && same(last, item)) rows[rows.length - 1] = { ...last, count: last.count + item.count }
    else rows.push(item)
  }
  return rows
}

/** Each delivery contributes exactly one to history, independently of its card's lifetime. */
export function addMessage(state: NotificationState, event: Omit<Message, 'count'>, reading: boolean): NotificationState {
  const next = { ...event, count: 1 }
  let cards = state.cards
  if (event.kind === 'alert' || (!reading && event.kind !== 'inline')) {
    const match = cards.find((card) => same(card, next))
    const card = match ? { ...next, count: match.count + 1 } : next
    cards = [card, ...cards.filter((item) => item !== match)]
    // Preserve pending alerts before transient cards, in arrival order.
    const overflow = cards.findLast((item) => item.kind !== 'alert') ?? cards.at(-1)
    if (cards.length > 3) cards = cards.filter((item) => item !== overflow)
  }
  const history = adjacentRows([next, ...state.history])
  if (history.length > 30) {
    const index = history.findLastIndex((row) => !cards.some((card) => card.id === row.id))
    history.splice(index, 1)
  }
  return { cards, history }
}

export function removeMessage(state: NotificationState, id: number): NotificationState {
  return {
    cards: state.cards.filter((item) => item.id !== id),
    history: adjacentRows(state.history.filter((item) => item.id !== id))
  }
}

export function clearHistory(state: NotificationState): NotificationState {
  const cards = state.cards.filter((card) => card.kind === 'alert')
  return { cards, history: state.history.filter((row) => cards.some((card) => card.id === row.id)) }
}
