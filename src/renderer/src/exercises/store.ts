import { exerciseGroups, findExercises } from '../../../shared/exercises'
import type { ExerciseFacts, ExerciseGroup } from '../../../shared/exercises'
import { SHORTCUTS, keysOf } from '../../../shared/shortcuts'
import type { Key, Shortcut } from '../../../shared/shortcuts'
import { createChannel } from '../events'
import { diskChanges } from '../fileOps'
import { fileListChanges, workspaceFiles } from '../links/fileIndex'
import { documentText } from '../editor/registry'
import { getSettings, subscribeSettings } from '../settings'
import { changed, recordCommand, recordKey, recorded, resetRecorded } from './facts'

/**
 * What the exercises check against, apart from the text of the note: the
 * shortcuts pressed, the commands carried out and the files opened since
 * the folder was opened, the files of the folder, and the settings. And the
 * progress kept between visits: which exercises of which note were done.
 */

export { factChanges, recordCommand, recordEvent, recordKey, setFrontFile } from './facts'

/** Another folder, or none: what was done in the last one no longer counts. */
let scope = ''

/**
 * Says which folder is open, so that notes at the same path in two folders
 * keep their progress apart. Every sandbox is one folder, as it is made
 * afresh each time it opens. Called before the folder's notes show.
 */
export function setProgressScope(workspace: { root: string; sandbox?: boolean } | null): void {
  scope = workspace === null ? '' : workspace.sandbox ? 'sandbox' : workspace.root
}

/** The open folder, as progress names start with it. */
export function progressScope(): string {
  return scope
}

export function resetFacts(): void {
  latestResults.clear()
  generation++
  asked.clear()
  texts.clear()
  reading.clear()
  resetRecorded()
}

// ------------------------------------------------------------ Files

interface LinkedExercises {
  kind: ExerciseGroup
  titles: string[]
}

interface ExerciseFile {
  text: string
  /** Parsed only for notes linked from a progress list. */
  linked?: LinkedExercises | null
}

/** Files read by checks and progress lists, by path. A failed read is cached as null. */
const texts = new Map<string, ExerciseFile | null>()
/** The reads under way, by path: a read whose number is no longer there is out of date, and dropped. */
const reading = new Map<string, number>()
let reads = 0
/** Counts folder changes, so that a read begun in another folder is dropped. */
let generation = 0

/** The files that checks have asked for, whose edits are worth telling them about. */
const asked = new Set<string>()

/** A file open in an editor was edited: checks that read it look again, before it is saved. */
export function fileEdited(path: string): void {
  if (asked.has(path)) changed()
}

function exerciseFile(path: string): ExerciseFile | null | undefined {
  asked.add(path)
  // An open file's text, saved or not, is what the user sees.
  const open = documentText(path)
  if (open !== null) return { text: open }
  if (texts.has(path)) return texts.get(path)
  if (!reading.has(path)) {
    const read = ++reads
    reading.set(path, read)
    const started = generation
    const settle = (text: string | null): void => {
      if (started !== generation || reading.get(path) !== read) return
      reading.delete(path)
      texts.set(path, text === null ? null : { text })
      changed()
    }
    void window.stemma.fs.read(path).then(
      (content) => settle(content.content),
      () => settle(null)
    )
  }
  return undefined
}

/** Count the current exercises without checking answers or writing progress. */
export function linkedExercises(path: string): LinkedExercises | null {
  const file = exerciseFile(path)
  if (!file) return null
  if (file.linked === undefined) {
    const group = exerciseGroups(findExercises(file.text))[0]
    file.linked = group ? { kind: group.kind, titles: group.items.map((item) => item.title) } : null
  }
  return file.linked
}

/** Everything the checks read, as it is now. */
export function currentFacts(): ExerciseFacts {
  return {
    ...recorded(),
    file: (path) => {
      const file = exerciseFile(path)
      return file && file.text
    },
    files: workspaceFiles(),
    setting: (key) => (getSettings() as unknown as Record<string, unknown>)[key]
  }
}

// ------------------------------------------------------------ Progress

const PROGRESS_KEY = 'stemma.exercises'

// Unlike the history on disk, these results last only for this visit to the folder.
// Keep positions as well as titles so two identically named exercises can differ.
const latestResults = new Map<string, readonly (string | null)[]>()

/** The title at each position that passed the last time a tab checked this note. */
export function lastDone(name: string): readonly (string | null)[] {
  return latestResults.get(name) ?? []
}

export interface NoteProgress {
  /** Disambiguates a folder with a literal | in its path on Unix. */
  folder?: string
  /** How many exercises the note has. */
  total: number
  /** The titles of those done, now or before. */
  done: string[]
}

type Progress = Record<string, NoteProgress>

export const progressChanges = createChannel<'kept' | 'reset' | 'external'>()

function readProgress(value = localStorage.getItem(PROGRESS_KEY)): Progress {
  try {
    const stored = JSON.parse(value ?? '{}') as unknown
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? (stored as Progress) : {}
  } catch {
    return {}
  }
}

/** A note's progress by its name without the extension; undefined for one never opened. */
export function noteProgress(name: string): NoteProgress | undefined {
  return readProgress()[name]
}

/** Every note's progress. */
export function allProgress(): Progress {
  return readProgress()
}

/** Notes what is done in a note now: done stays done, also once the note changes again. */
export function keepProgress(name: string, titles: readonly string[], passed: readonly boolean[]): void {
  const last = lastDone(name)
  const current = titles.map((title, index) => passed[index] ? title : null)
  const resultsChanged = current.length !== last.length || current.some((title, index) => title !== last[index])
  if (resultsChanged) latestResults.set(name, current)
  const doneNow = titles.filter((_, index) => passed[index])
  const progress = readProgress()
  const before = progress[name]
  const done = [...new Set([...(before?.done ?? []), ...doneNow])].filter((title) => titles.includes(title))
  const same = before && before.total === titles.length && before.done.length === done.length && done.every((title) => before.done.includes(title))
  if (!same) {
    progress[name] = { total: titles.length, done, ...(scope.includes('|') ? { folder: scope } : {}) }
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress))
  }
  // Undoing an answer changes the badge even though the history stays the same.
  if (!same || resultsChanged) progressChanges.publish('kept')
}

/** Older records have only the folder prefix, before the first separator. */
function folderOf(name: string, note: NoteProgress): string {
  return note.folder ?? name.split('|', 1)[0]
}

export function progressByFolder(): Map<string, { done: number; notes: number }> {
  const totals = new Map([['sandbox', { done: 0, notes: 0 }]])
  for (const [name, note] of Object.entries(readProgress())) {
    const folder = folderOf(name, note)
    if (!folder || !note.done.length) continue
    const total = totals.get(folder) ?? { done: 0, notes: 0 }
    total.notes++
    total.done += note.done.length
    totals.set(folder, total)
  }
  return totals
}

function progressReset(folder: string): void {
  if (folder === scope) {
    latestResults.clear()
    // Commands run so far would otherwise count again at once.
    resetRecorded()
  }
  progressChanges.publish(folder === scope ? 'reset' : 'kept')
}

/** Never clear another course's history, even if it has identically named files. */
export function resetProgress(folder: string): void {
  const progress = readProgress()
  for (const [name, note] of Object.entries(progress)) {
    if (folderOf(name, note) === folder) delete progress[name]
  }
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress))
  progressReset(folder)
}

/** Another window may display the same sandbox or the welcome guide. */
function onProgressStorage(event: StorageEvent): void {
  if (event.key !== PROGRESS_KEY) return
  const previous = readProgress(event.oldValue)
  // A reset may already have been followed by checks in the other window.
  // Compare this event's values so we still forget the old shortcuts here.
  const next = readProgress(event.newValue)
  if (Object.entries(previous).some(([name, note]) => folderOf(name, note) === scope && !(name in next))) {
    progressReset(scope)
  } else progressChanges.publish('external')
}

// ------------------------------------------------------------ Keys

const CODES: Record<string, string> = {
  Backslash: '\\',
  Comma: ',',
  Slash: '/',
  BracketLeft: '[',
  BracketRight: ']',
  Backquote: '`',
  Minus: '-',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Backspace: 'Backspace',
  Tab: 'Tab',
  Escape: 'Esc',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Space: 'Space'
}

/** The key of an event without its modifiers, as the table of shortcuts writes it. */
function keyName(event: KeyboardEvent): string | null {
  const { code } = event
  // A letter as the layout gives it, as the notebook and the menus read it; on AZERTY, M is not where a US M is.
  // With Opt the key is another character, so the physical key is used then.
  if (/^[a-z]$/i.test(event.key)) return event.key.toUpperCase()
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit\d$/.test(code)) return code.slice(5)
  if (/^F\d{1,2}$/.test(code)) return code
  return CODES[code] ?? null
}

const MODIFIERS = ['Mod', 'Ctrl', 'Alt', 'Shift']

/** Shortcuts that do what a menu command does, under another name: pressing one counts as the command too. */
const COMMAND_OF_KEY: Record<string, string> = {
  'cell-split': 'lang:nb:split',
  'cell-merge': 'lang:nb:merge-below'
}

/** Whether a keyboard event is a combination of the table, on this platform. */
function matches(event: KeyboardEvent, combination: readonly Key[], mac: boolean, previous: string | null): boolean {
  const name = keyName(event)
  if (name === null) return false
  const wanted = {
    meta: mac && combination.includes('Mod'),
    ctrl: combination.includes('Ctrl') || (!mac && combination.includes('Mod')),
    alt: combination.includes('Alt'),
    shift: combination.includes('Shift')
  }
  if (event.metaKey !== wanted.meta || event.ctrlKey !== wanted.ctrl || event.altKey !== wanted.alt || event.shiftKey !== wanted.shift) {
    return false
  }
  const main = combination.filter((key) => !MODIFIERS.includes(key))
  if (main.length !== 1) return false
  const key = main[0]
  // A range of digits, such as 1–6.
  const range = /^(\d)–(\d)$/.exec(key)
  if (range) return /^\d$/.test(name) && name >= range[1] && name <= range[2]
  // The same key twice, such as DD.
  if (key.length === 2 && key[0] === key[1] && !/^F/.test(key)) return name === key[0] && previous === key[0]
  return name === key
}

/** Where the focus is, for keys that mean something only there. */
function placeOf(target: EventTarget | null): 'editor' | 'cell' | 'notebook' | 'other' {
  if (!(target instanceof Element)) return 'other'
  const inNotebook = target.closest('.notebook-panel') !== null
  if (target.closest('.cm-editor')) return inNotebook ? 'cell' : 'editor'
  return inNotebook ? 'notebook' : 'other'
}

/** Notebook shortcuts that work only while no cell is being edited, as in Jupyter. */
const COMMAND_MODE = new Set([
  'cell-above',
  'cell-below',
  'cell-markdown',
  'cell-code',
  'cell-delete',
  'cell-raw',
  'cell-undo-delete',
  'cell-merge',
  'cell-interrupt',
  'cell-restart'
])

/** Whether a shortcut of the table counts where the focus is. */
function countsHere(shortcut: Shortcut, place: ReturnType<typeof placeOf>): boolean {
  if (shortcut.group === 'notebooks') {
    if (place !== 'cell' && place !== 'notebook') return false
    if (COMMAND_MODE.has(shortcut.id)) return place === 'notebook'
    if (shortcut.id === 'cell-command') return place === 'cell'
    return true
  }
  if (shortcut.group === 'browser') return false
  // The math editor distinguishes moving a snippet stop or matrix cell from
  // an ordinary Tab, Enter or character typed in the rest of the document.
  if (shortcut.group === 'math' && shortcut.where !== 'app') return false
  if (shortcut.where === 'editor') return place === 'editor' || (place === 'cell' && shortcut.group !== 'latex')
  return true
}

let previousKey: { name: string; at: number } | null = null

/**
 * Starts following what the exercises check: the files on disk, the
 * settings, and the shortcuts pressed in this window. The menu bar's own keys are
 * also told by the main process, which knows when a menu item was chosen
 * by its key; the browser's keys are told by the browser.
 */
export function watchExercises(): () => void {
  const mac = window.stemma.platform === 'darwin'
  const onKey = (event: KeyboardEvent): void => {
    if (event.repeat) return
    const name = keyName(event)
    const now = Date.now()
    const previous = previousKey && now - previousKey.at < 1000 ? previousKey.name : null
    const place = placeOf(event.target)
    for (const shortcut of SHORTCUTS) {
      if (!countsHere(shortcut, place)) continue
      if (keysOf(shortcut, window.stemma.platform).some((combination) => matches(event, combination, mac, previous))) {
        recordKey(shortcut.id)
        const command = COMMAND_OF_KEY[shortcut.id]
        if (command) recordCommand(command)
      }
    }
    // A key pressed twice counts once; a third press starts again.
    previousKey = name !== null && previous !== name ? { name, at: now } : null
  }
  const onClick = (event: MouseEvent): void => {
    // Opt+drag, which selects a column, starts with a press.
    if (event.button === 0 && event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey && placeOf(event.target) === 'editor') {
      recordKey('column-select')
      return
    }
    if (event.button !== 0 || !(mac ? event.metaKey : event.ctrlKey) || event.altKey || event.shiftKey) return
    const place = placeOf(event.target)
    if (place === 'editor') recordKey('go-to-definition')
    if (event.target instanceof Element && event.target.closest('.pdf-panel, .latex-view')) recordKey('tex-source')
  }
  window.addEventListener('storage', onProgressStorage)
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('mousedown', onClick, true)
  const stops = [
    window.stemma.onMenuShortcut((id) => recordKey(id)),
    diskChanges.subscribe((paths) => {
      // An empty path means that anything in the folder may have changed.
      // A read under way may have got the old text: it is dropped, and the next check reads again.
      if (paths.includes('')) {
        texts.clear()
        reading.clear()
      }
      for (const path of paths) {
        texts.delete(path)
        reading.delete(path)
      }
      changed()
    }),
    fileListChanges.subscribe(changed),
    subscribeSettings(changed)
  ]
  return () => {
    window.removeEventListener('storage', onProgressStorage)
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('mousedown', onClick, true)
    for (const stop of stops) stop()
  }
}
