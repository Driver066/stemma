import { pathAfterMove } from './paths'

/**
 * The to-do list of the side bar: tasks in groups, kept by the main process
 * for every window, like the timers, and written to a file in the app's
 * folder. The inbox is a group that is always there and comes first; what
 * is jotted down from anywhere with the quick-capture key lands in it.
 * The rules here are pure, so that the page and the tests share them.
 */

/** The id of the inbox, the group that cannot be renamed or removed. */
export const INBOX = 'inbox'

export interface TaskGroup {
  id: string
  /** The name shown; the inbox's is the translated word, so it is kept empty. */
  name: string
}

/** Stored in the local to-do list, never in the document or PDF. */
export type TaskSource = { root: string; path: string } & (
  | { page: number }
  | { line: number; column: number; length: number; anchor: string }
)

export function isTaskPath(path: string): boolean {
  return !/^[a-z]:|[\\\0]/iu.test(path) && path.split('/').every((part) => !!part && part !== '.' && part !== '..')
}

function readSource(value: unknown): TaskSource | undefined {
  if (!value || typeof value !== 'object') return
  const { root, path, page, line, column, length, anchor } = value as Record<string, unknown>
  if (typeof root !== 'string' || !root || root.includes('\0') || typeof path !== 'string' || !isTaskPath(path)) return
  const integer = (n: unknown, min: number): n is number => Number.isSafeInteger(n) && (n as number) >= min
  if (/\.pdf$/i.test(path)) return integer(page, 1) ? { root, path, page } : undefined
  if (integer(line, 1) && integer(column, 0) && integer(length, 0) && typeof anchor === 'string' && /^\d+\.-?\d+$/.test(anchor)) {
    return { root, path, line, column, length, anchor }
  }
}

export interface Task {
  id: string
  text: string
  /** The group it is in. */
  group: string
  done: boolean
  /** When it was ticked off, for the order of what is done. */
  doneAt: number | null
  created: number
  /** The day it is due, as YYYY-MM-DD in local time, or none. */
  due: string | null
  source?: TaskSource
  /** A newly linked sandbox task lives only until the sandbox closes or the user detaches it. */
  practice?: true
}

export interface TaskState {
  /** The groups in order, the inbox first. */
  groups: TaskGroup[]
  /** The tasks in order: within a group, the order they are shown in. */
  tasks: Task[]
}

export type TaskAction =
  /** Adds a task, before another or at the end of its group; the id comes from the page. */
  | { type: 'add'; id: string; text: string; group?: string; due?: string | null; before?: string | null; source?: TaskSource }
  | { type: 'source'; id: string; source: TaskSource | null }
  | { type: 'edit'; id: string; text: string }
  | { type: 'done'; id: string; done: boolean }
  | { type: 'due'; id: string; due: string | null }
  | { type: 'remove'; id: string }
  /** Puts a task into a group, before another task or at the end. */
  | { type: 'move'; id: string; group: string; before: string | null }
  /** Removes the tasks done in a group. */
  | { type: 'clear-done'; group: string }
  | { type: 'group-add'; id: string; name: string }
  | { type: 'group-rename'; id: string; name: string }
  /** Removes a group: the tasks still to do go to the inbox, those done go. */
  | { type: 'group-remove'; id: string }
  /** Puts a group before another, or at the end; the inbox stays first. */
  | { type: 'group-move'; id: string; before: string | null }

/** The longest text of a task or name of a group. */
export const MAX_TEXT = 500
/** The most tasks kept; past it, the oldest done go first. */
export const MAX_TASKS = 3000
/** The most tasks done kept; older ones go. */
export const MAX_DONE = 500
export const MAX_GROUPS = 100

export function defaultTaskState(): TaskState {
  return { groups: [{ id: INBOX, name: '' }], tasks: [] }
}

/** The text of a task as kept: one line, without spaces around it, not too long. */
export function cleanText(text: string): string {
  return text.replace(/\s+/gu, ' ').trim().slice(0, MAX_TEXT)
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/u

/** Whether `value` is a day written as YYYY-MM-DD that exists. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = DAY.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

/** The local day of a time, as YYYY-MM-DD. */
export function dayOf(time: number | Date): string {
  const date = typeof time === 'number' ? new Date(time) : time
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The day `days` after `day` (before, when negative). */
export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number)
  return dayOf(new Date(year, month - 1, date + days))
}

/** How many days `day` is after `today`: 0 for today, negative for a day gone by. */
export function daysFrom(today: string, day: string): number {
  const [y1, m1, d1] = today.split('-').map(Number)
  const [y2, m2, d2] = day.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

/** The tasks of a group still to do, in order. */
export function openTasks(state: TaskState, group: string): Task[] {
  return state.tasks.filter((task) => task.group === group && !task.done)
}

/** The tasks of a group done, the latest first. */
export function doneTasks(state: TaskState, group: string): Task[] {
  return state.tasks.filter((task) => task.group === group && task.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
}

/** Includes a completed task only if it is still being shown during the check-off animation. */
export function isDue(task: Task, today: string, settling = false): task is Task & { due: string } {
  return (!task.done || settling) && task.due !== null && task.due <= today
}

/** How many tasks still to do are due today or were due before. */
export function dueCount(state: TaskState, today: string): number {
  return state.tasks.filter((task) => isDue(task, today)).length
}

/** Display and changes share the same scope, including bulk actions on a group. */
export function visibleTask(task: Task, root?: string | null): boolean {
  return !task.practice || (!!root && task.source?.root === root)
}

/**
 * Carries out an action. An action about a task or group that is not there
 * (gone in another window meanwhile) changes nothing.
 */
export function applyTaskAction(state: TaskState, action: TaskAction, now: number, sandboxRoot?: string | null): TaskState {
  const find = (id: string): number => state.tasks.findIndex((task) => task.id === id && visibleTask(task, sandboxRoot))
  const hasGroup = (id: string): boolean => state.groups.some((group) => group.id === id)
  const withTask = (id: string, change: (task: Task) => Task | null): TaskState => {
    const index = find(id)
    if (index === -1) return state
    const next = change(state.tasks[index])
    if (next === null) return state
    const tasks = [...state.tasks]
    tasks[index] = next
    return { ...state, tasks }
  }
  switch (action.type) {
    case 'add': {
      const text = cleanText(action.text)
      if (text === '' || action.id === '' || state.tasks.some((task) => task.id === action.id)) return state
      const group = action.group !== undefined && hasGroup(action.group) ? action.group : INBOX
      const task: Task = { id: action.id, text, group, done: false, doneAt: null, created: now, due: isDay(action.due) ? action.due : null }
      if (action.source) task.source = action.source
      if (sandboxRoot && action.source) task.practice = true
      return trim({ ...state, tasks: placed(state.tasks, task, action.before ?? null) })
    }
    case 'source':
      return trim(withTask(action.id, (task) => ({ ...task, source: action.source ?? undefined, practice: undefined })))
    case 'edit': {
      const text = cleanText(action.text)
      if (text === '') return state
      return withTask(action.id, (task) => (task.text === text ? null : { ...task, text }))
    }
    case 'done':
      return trim(
        withTask(action.id, (task) => (task.done === action.done ? null : { ...task, done: action.done, doneAt: action.done ? now : null }))
      )
    case 'due':
      return withTask(action.id, (task) => {
        const due = isDay(action.due) ? action.due : null
        return task.due === due ? null : { ...task, due }
      })
    case 'remove':
      if (find(action.id) === -1) return state
      return { ...state, tasks: state.tasks.filter((task) => task.id !== action.id) }
    case 'move': {
      const index = find(action.id)
      if (index === -1 || !hasGroup(action.group) || action.before === action.id) return state
      const task = { ...state.tasks[index], group: action.group }
      const rest = state.tasks.filter((other) => other.id !== action.id)
      return { ...state, tasks: placed(rest, task, action.before) }
    }
    case 'clear-done':
      return { ...state, tasks: state.tasks.filter((task) => !(task.group === action.group && task.done && visibleTask(task, sandboxRoot))) }
    case 'group-add': {
      const name = cleanText(action.name)
      if (name === '' || action.id === '' || hasGroup(action.id) || state.groups.length >= MAX_GROUPS) return state
      return { ...state, groups: [...state.groups, { id: action.id, name }] }
    }
    case 'group-rename': {
      const name = cleanText(action.name)
      if (name === '' || action.id === INBOX) return state
      const groups = state.groups.map((group) => (group.id === action.id ? { ...group, name } : group))
      return { ...state, groups }
    }
    case 'group-remove': {
      if (action.id === INBOX || !hasGroup(action.id)) return state
      const groups = state.groups.filter((group) => group.id !== action.id)
      const tasks = state.tasks.flatMap((task) => {
        if (task.group !== action.id) return [task]
        // A shared group can disappear while another sandbox is using it.
        return task.done && visibleTask(task, sandboxRoot) ? [] : [{ ...task, group: INBOX }]
      })
      return { groups, tasks }
    }
    case 'group-move': {
      const group = state.groups.find((each) => each.id === action.id)
      if (!group || group.id === INBOX || action.before === action.id) return state
      const rest = state.groups.filter((each) => each.id !== action.id)
      let at = action.before === null ? rest.length : rest.findIndex((each) => each.id === action.before)
      if (at === -1) at = rest.length
      // Nothing goes before the inbox.
      at = Math.max(1, at)
      return { ...state, groups: [...rest.slice(0, at), group, ...rest.slice(at)] }
    }
  }
}

/** `tasks` with `task` put before the task `before`, or after the last of its group. */
function placed(tasks: Task[], task: Task, before: string | null): Task[] {
  let at = before === null ? -1 : tasks.findIndex((other) => other.id === before)
  if (at === -1) {
    // After the last task of the group, or at the end when it has none.
    let last = -1
    tasks.forEach((other, index) => {
      if (other.group === task.group) last = index
    })
    at = last === -1 ? tasks.length : last + 1
  }
  return [...tasks.slice(0, at), task, ...tasks.slice(at)]
}

/** Drops the oldest tasks done past the limits. */
function trim(state: TaskState): TaskState {
  // A sandbox exercise must never evict a personal task.
  const kept = state.tasks.filter((task) => !task.practice)
  const done = kept.filter((task) => task.done)
  const over = Math.max(done.length - MAX_DONE, kept.length - MAX_TASKS)
  if (over <= 0) return state
  const dropped = new Set(
    done
      .sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0))
      .slice(0, over)
      .map((task) => task.id)
  )
  return { ...state, tasks: state.tasks.filter((task) => !dropped.has(task.id)) }
}

function asString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

/** Follow a move made in Stemma without touching namesakes in other windows. */
export function moveTaskSources(state: TaskState, root: string, from: string, to: string): TaskState {
  let changed = false
  const tasks = state.tasks.map((task) => {
    const source = task.source
    const path = source?.root === root && pathAfterMove(source.path, from, to)
    if (!source || !path) return task
    changed = true
    return { ...task, source: { ...source, path } }
  })
  return changed ? { ...state, tasks } : state
}

/** Checks an action sent from a page. */
export function asTaskAction(value: unknown): TaskAction {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const id = asString(input.id)
  const before = input.before === null || input.before === undefined ? null : asString(input.before)
  if (id !== null) {
    switch (input.type) {
      case 'add': {
        const text = asString(input.text)
        if (text === null) break
        const group = asString(input.group) ?? undefined
        const due = isDay(input.due) ? input.due : null
        const source = readSource(input.source)
        if (input.source != null && !source) break
        return { type: 'add', id, text, group, due, before, source }
      }
      case 'source': {
        const source = readSource(input.source)
        if (source || input.source === null) return { type: 'source', id, source: source ?? null }
        break
      }
      case 'edit':
      case 'group-add':
      case 'group-rename': {
        const text = asString(input.type === 'edit' ? input.text : input.name)
        if (text === null) break
        return input.type === 'edit' ? { type: 'edit', id, text } : { type: input.type, id, name: text }
      }
      case 'done':
        if (typeof input.done === 'boolean') return { type: 'done', id, done: input.done }
        break
      case 'due':
        return { type: 'due', id, due: isDay(input.due) ? input.due : null }
      case 'remove':
      case 'group-remove':
        return { type: input.type, id }
      case 'move': {
        const group = asString(input.group)
        if (group !== null) return { type: 'move', id, group, before }
        break
      }
      case 'group-move':
        return { type: 'group-move', id, before }
    }
  }
  if (input.type === 'clear-done') {
    const group = asString(input.group)
    if (group !== null) return { type: 'clear-done', group }
  }
  throw new TypeError('Unknown task action')
}

/** Turns anything, such as a file written by another version or by hand, into a valid list. */
export function normalizeTaskState(raw: unknown): TaskState {
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const groups: TaskGroup[] = [{ id: INBOX, name: '' }]
  const groupIds = new Set([INBOX])
  if (Array.isArray(input.groups)) {
    for (const item of input.groups) {
      if (typeof item !== 'object' || item === null) continue
      const { id, name } = item as Record<string, unknown>
      if (typeof id !== 'string' || id === '' || groupIds.has(id) || typeof name !== 'string') continue
      const clean = cleanText(name)
      if (clean === '' || groups.length >= MAX_GROUPS) continue
      groupIds.add(id)
      groups.push({ id, name: clean })
    }
  }
  const tasks: Task[] = []
  const taskIds = new Set<string>()
  if (Array.isArray(input.tasks)) {
    for (const item of input.tasks) {
      if (typeof item !== 'object' || item === null) continue
      const raw = item as Record<string, unknown>
      if (typeof raw.id !== 'string' || raw.id === '' || taskIds.has(raw.id) || typeof raw.text !== 'string') continue
      const text = cleanText(raw.text)
      if (text === '') continue
      const done = raw.done === true
      const number = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)
      taskIds.add(raw.id)
      tasks.push({
        id: raw.id,
        text,
        group: typeof raw.group === 'string' && groupIds.has(raw.group) ? raw.group : INBOX,
        done,
        doneAt: done ? (number(raw.doneAt) ?? 0) : null,
        created: number(raw.created) ?? 0,
        due: isDay(raw.due) ? raw.due : null,
        source: readSource(raw.source)
      })
    }
  }
  return trim({ groups, tasks })
}

const WEEKDAYS: Record<string, number> = {
  sun: 0, sunday: 0, '周日': 0, '周天': 0, '星期日': 0, '星期天': 0,
  mon: 1, monday: 1, '周一': 1, '星期一': 1,
  tue: 2, tues: 2, tuesday: 2, '周二': 2, '星期二': 2,
  wed: 3, wednesday: 3, '周三': 3, '星期三': 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4, '周四': 4, '星期四': 4,
  fri: 5, friday: 5, '周五': 5, '星期五': 5,
  sat: 6, saturday: 6, '周六': 6, '星期六': 6
}

const RELATIVE: Record<string, number> = {
  today: 0, '今天': 0, tod: 0,
  tomorrow: 1, tmr: 1, tom: 1, '明天': 1,
  '后天': 2
}

/**
 * The day an `@` word names, from `today`: today, tomorrow, a weekday (the
 * next one, a week on when it is today), a month and day such as 12/20
 * (this year, or next when it has gone by), or a whole date.
 */
export function parseDueWord(word: string, today: string): string | null {
  const lower = word.toLowerCase()
  if (lower in RELATIVE) return addDays(today, RELATIVE[lower])
  if (lower in WEEKDAYS) {
    const [year, month, day] = today.split('-').map(Number)
    const now = new Date(year, month - 1, day).getDay()
    const ahead = (WEEKDAYS[lower] - now + 7) % 7 || 7
    return addDays(today, ahead)
  }
  if (isDay(word)) return word
  const short = /^(\d{1,2})[/.-](\d{1,2})$/u.exec(word) ?? /^(\d{1,2})月(\d{1,2})[日号]?$/u.exec(word)
  if (short) {
    const year = Number(today.slice(0, 4))
    const pad = (value: string): string => value.padStart(2, '0')
    let day = `${year}-${pad(short[1])}-${pad(short[2])}`
    if (!isDay(day)) return null
    if (day < today) day = `${year + 1}-${pad(short[1])}-${pad(short[2])}`
    return isDay(day) ? day : null
  }
  return null
}

/** What a line typed into the to-do list or the quick capture asks for. */
export interface CaptureParts {
  text: string
  group: string | null
  due: string | null
}

/**
 * Reads the words of a typed task that set where it goes and when it is
 * due: `#name` picks the group whose name, without spaces, is that word
 * (or begins with it, if only one does), and `@tomorrow`, `@fri`, `@12/20`
 * set the day. Words that name nothing stay in the text.
 */
export function parseCapture(line: string, groups: readonly TaskGroup[], today: string): CaptureParts {
  let group: string | null = null
  let due: string | null = null
  const kept: string[] = []
  for (const typed of line.trim().split(/\s+/u)) {
    // A Chinese input method may give the full-width ＃ and ＠.
    const word = typed.replace(/^＃/u, '#').replace(/^＠/u, '@')
    if (group === null && word.length > 1 && word.startsWith('#')) {
      const key = word.slice(1).toLowerCase()
      const named = groups.filter((each) => each.id !== INBOX)
      const exact = named.find((each) => squash(each.name) === key)
      const starts = named.filter((each) => squash(each.name).startsWith(key))
      const found = exact ?? (starts.length === 1 ? starts[0] : undefined)
      if (found) {
        group = found.id
        continue
      }
    }
    if (due === null && word.length > 1 && word.startsWith('@')) {
      const day = parseDueWord(word.slice(1), today)
      if (day !== null) {
        due = day
        continue
      }
    }
    kept.push(typed)
  }
  return { text: cleanText(kept.join(' ')), group, due }
}

/** A group's name as `#word` takes it: without its spaces, in any case. */
function squash(name: string): string {
  return name.replace(/\s+/gu, '').toLowerCase()
}

/** The `#word` being typed at the caret: where it is, and what follows the `#` up to the caret. */
export interface GroupWord {
  from: number
  to: number
  query: string
}

/**
 * The `#word` (or `＃word`) that the caret is at the end of, or in, in a
 * line being typed, if any: to offer the groups it may name.
 */
export function groupWordAt(line: string, caret: number): GroupWord | null {
  let from = caret
  while (from > 0 && !/\s/u.test(line[from - 1])) from--
  if (line[from] !== '#' && line[from] !== '＃') return null
  let to = caret
  while (to < line.length && !/\s/u.test(line[to])) to++
  const query = line.slice(from + 1, caret)
  if (/[#＃]/u.test(query)) return null
  return { from, to, query }
}

/** The groups other than the inbox that a `#word` being typed may name: those that begin with it first, then those that have it. */
export function groupsMatching(query: string, groups: readonly TaskGroup[]): TaskGroup[] {
  const key = squash(query)
  const named = groups.filter((group) => group.id !== INBOX)
  const starts = named.filter((group) => squash(group.name).startsWith(key))
  const has = named.filter((group) => !starts.includes(group) && squash(group.name).includes(key))
  return [...starts, ...has]
}

/** The `#word` that names a group, as put in when it is picked from the list: its name without spaces. */
export function groupWord(group: TaskGroup): string {
  return '#' + group.name.replace(/\s+/gu, '')
}
