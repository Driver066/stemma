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
  visible: boolean
}

export function addMessage(previous: Message[], id: number, kind: Kind, text: string): Message[] {
  const same = previous.find((item) => item.kind === kind && item.text === text && (item.visible || item === previous[0]))
  const latest = { id: same?.id ?? id, text, kind, count: (same?.count ?? 0) + 1, visible: kind !== 'inline' }
  const items = [latest, ...previous.filter((item) => item !== same)]
  // Never bump an unresolved failure out of the stack for a transient message.
  const visible = items.filter((item) => item.visible)
  const keep = [...visible.filter((item) => item.kind === 'alert'), ...visible.filter((item) => item.kind !== 'alert')].slice(0, 3)
  const history = items.filter((item) => !keep.includes(item)).slice(0, 30 - keep.length)
  return items.filter((item) => history.includes(item) || keep.includes(item))
    .map((item) => item.visible && !keep.includes(item) ? { ...item, visible: false } : item)
}
