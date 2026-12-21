import type { ExerciseFacts, LINK_EVENTS, RUN_EVENTS } from '../../../shared/exercises'
import { exerciseBaseName } from '../../../shared/exercises'
import { createChannel } from '../events'

/**
 * What was done that exercises may ask for: the shortcuts pressed, the
 * commands carried out, the files opened and other events since the folder
 * was opened. Kept apart from the store so that any part of the app can
 * tell it something without bringing in the rest.
 */

interface Done {
  id: string
  file: string | null
}

let keys: Done[] = []
let commands: Done[] = []
let opened: string[] = []
let events: string[] = []
/** The name of the file in front, for checks that name one. */
let front: string | null = null

/** Published when anything the checks read may have changed. */
export const factChanges = createChannel<void>()

let pending = false
/** Tells the exercises once, after the current task, however many facts came in. */
export function changed(): void {
  if (pending) return
  pending = true
  queueMicrotask(() => {
    pending = false
    factChanges.publish()
  })
}

function push(list: Done[], id: string, file = front): void {
  if (list.some((done) => done.id === id && done.file === file)) return
  list.push({ id, file })
  changed()
}

/** A shortcut of `shared/shortcuts.ts` was pressed. */
export function recordKey(id: string): void {
  push(keys, id)
}

/** A command of the menus was carried out. */
export function recordCommand(id: string, path?: string): void {
  push(commands, id, path === undefined ? front : exerciseBaseName(path))
}

/** Something else that an exercise may ask for happened, such as a link preview shown. */
export function recordEvent(name: string): void {
  if (events.includes(name)) return
  events.push(name)
  changed()
}

export function recordLink(action: (typeof LINK_EVENTS)[number], target: string): void {
  recordEvent(`${action} ${exerciseBaseName(target)}`)
}

export function recordRun(action: (typeof RUN_EVENTS)[number], path: string): void {
  recordEvent(`${action} ${exerciseBaseName(path)}`)
}

/** The file in front changed; opening a file counts as such. */
export function setFrontFile(path: string | null): void {
  front = path === null ? null : exerciseBaseName(path)
  if (front !== null && !opened.includes(front)) {
    opened.push(front)
    changed()
  }
}

/** Forgets what was done, as when another folder opens. */
export function resetRecorded(): void {
  keys = []
  commands = []
  opened = []
  events = []
  changed()
}

/** What was done since the folder was opened. */
export function recorded(): Pick<ExerciseFacts, 'keys' | 'commands' | 'opened' | 'events'> {
  return { keys, commands, opened, events }
}
