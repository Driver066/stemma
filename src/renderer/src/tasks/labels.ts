import { INBOX, daysFrom } from '../../../shared/tasks'
import type { TaskGroup, TaskState } from '../../../shared/tasks'
import type { MessageKey } from '../../../shared/i18n'
import { t } from '../i18n'

/** The colors of the groups, by their place: the inbox takes the accent, the others the theme's icon colors in turn. */
export const GROUP_COLORS = [
  'var(--accent)',
  'var(--icon-orange)',
  'var(--icon-green)',
  'var(--icon-purple)',
  'var(--icon-pink)',
  'var(--icon-teal)',
  'var(--icon-yellow)',
  'var(--icon-red)',
  'var(--icon-blue)'
]

/** A group's color, by its place in the list. */
export function groupColor(state: TaskState, group: TaskGroup): string {
  const at = Math.max(0, state.groups.findIndex((each) => each.id === group.id))
  return GROUP_COLORS[at % GROUP_COLORS.length]
}

export function groupName(group: TaskGroup): string {
  return group.id === INBOX ? t('tasks.inbox') : group.name
}

/** How a day due reads beside a task: today, tomorrow, a weekday within the week, or the date. */
export function dueLabel(due: string, today: string): string {
  const days = daysFrom(today, due)
  if (days === 0) return t('tasks.due.today')
  if (days === 1) return t('tasks.due.tomorrow')
  if (days === -1) return t('tasks.due.yesterday')
  const [year, month, date] = due.split('-').map(Number)
  if (days > 1 && days < 7) return t(`timer.garden.weekday${new Date(year, month - 1, date).getDay()}` as MessageKey)
  const sameYear = due.slice(0, 4) === today.slice(0, 4)
  return t(sameYear ? 'tasks.due.date' : 'tasks.due.dateYear', { year: String(year), month: String(month), day: String(date) })
}
