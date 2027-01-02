import { readEquality, stepsHold } from './check/steps'
import type { Expr } from './formulas/expression'
import { maskCode } from './links'

/**
 * Exercises that check themselves, as the sandbox's practice notes have
 * them. An exercise is a callout of the kind `exercise` whose title line
 * carries one or more checks, each in an Obsidian comment:
 *
 *     > [!exercise] Make a word bold %%has **important**%% %%key bold%%
 *     > Select "important" below and press Cmd/Ctrl+B.
 *
 *     This sentence is important.
 *
 * The comments are hidden while the note is shown with its formatting, and
 * they are left out of reading view and of exports, as any comment is. A
 * callout of the kind `exercise` without checks stays an ordinary callout.
 * An additional %%optional%% separates its progress without changing the checks.
 *
 * What is checked, the "answer", is the text after the callout up to the
 * next exercise or the next heading of level one or two. An exercise is done
 * while all of its checks hold.
 */

export type ExerciseCheck =
  /** The answer contains this text; runs of white space count as one space. */
  | { kind: 'has'; text: string }
  /** The answer does not contain this text. */
  | { kind: 'lacks'; text: string }
  /** The answer matches this regular expression. */
  | { kind: 're'; pattern: RegExp }
  /** The answer does not match this regular expression. */
  | { kind: 'not-re'; pattern: RegExp }
  /** An equality chain that starts as given and continues with equivalent expressions. */
  | { kind: 'step'; start: Expr[]; givens?: string[] }
  /** The whole note contains this text. */
  | { kind: 'note-has'; text: string }
  /** The whole note matches this regular expression. */
  | { kind: 'note-re'; pattern: RegExp }
  /** A shortcut of `shared/shortcuts.ts` was pressed, with a file of this name in front if one is named. */
  | { kind: 'key'; shortcut: string; file: string | null }
  /** A command of the menus was carried out, by any means, with a file of this name in front if one is named. */
  | { kind: 'did'; command: string; file: string | null }
  /** A file of this name was opened. */
  | { kind: 'opened'; file: string }
  /** Something else happened that the app tells the exercises about, such as a link preview shown. */
  | { kind: 'event'; name: string }
  /**
   * A file exists, by its path from the note's folder (`*` stands for any
   * characters but `/`), and, if given, contains a text or matches a pattern.
   */
  | { kind: 'file'; path: string; has: string | null; pattern: RegExp | null }
  /** No file has this path from the note's folder, as once a file is renamed. */
  | { kind: 'no-file'; path: string }
  /** A setting has this value, written as JSON. */
  | { kind: 'setting'; key: string; value: unknown }
  /** A setting written as text, or a list of words, contains this text. */
  | { kind: 'setting-has'; key: string; text: string }

export type CheckKind = ExerciseCheck['kind']

// Link, preview and file drop exercises name the file as well as the action.
export const LINK_EVENTS = ['link:here', 'link:tab', 'link:backlink', 'tab:preview', 'links:preview', 'tree:preview', 'tree:tab', 'tree:split'] as const
/** Like a link, these events identify the file that the exercise names. */
export const RUN_EVENTS = ['run:success', 'run:with-input', 'run:location', 'run:changed', 'run:jshell', 'samples:passed'] as const

/** The events the app tells the exercises about, for `event` checks. */
export const EXERCISE_EVENTS: readonly string[] = [
  'notebook-find-output',
  'mode:live',
  'mode:live-marks',
  'mode:source-highlight',
  'mode:source',
  'mode:read',
  'mode:read-source-highlight',
  'mode:read-source',
  'focus:peek',
  /** A link's preview shown, and a preview inside a preview. */
  'link-preview',
  'link-preview-nested',
  'link-preview:note',
  'link-preview:footnote',
  'link-preview:footnote-reference',
  'link-preview:drawing',
  'link:web',
  'browser-address',
  'outline:pdf-bookmark',
  'outline:paragraph-table',
  'functions:pin',
  'chem:compare',
  'chem:electronegativity',
  'tab:show-in-tree',
  'settings:run',
  'settings:latex',
  'settings:quick-theme',
  'settings:latex-color',
  'settings:font-preset',
  'settings:wenkai-stroke',
  'sandbox:home',
  'panels:restore',
  'format-bar:restore',
  'panels:reset',
  'panels:overflow',
  'panels:help',
  'panels:expand',
  'format-bar:reset',
  'cards:front',
  'cards:back',
  'cards:create',
  'cards:cloze',
  'cards:choice',
  'cards:occlusion',
  'cards:pdf',
  'tape:image',
  'cards:review',
  'cards:practice',
  'tape:add',
  'tape:flip',
  'tape:show',
  'tape:hide',
  'tape:erase',
  'tape:format',
  /** The preview of the formula a reference such as `\eqref{…}` names. */
  'equation-preview',
  /** A preview from the outline, of a note's or a LaTeX file's section, a notebook's cells, or a PDF's page. */
  'outline-preview:note',
  'outline-preview:notebook',
  'outline-preview:pdf',
  /** In a PDF: text searched, marks saved into the file, pages inverted, bookmarks written. */
  'pdf-find',
  'pdf-marks',
  'pdf-select',
  'pdf-lasso',
  'pdf-erase',
  'pdf-invert',
  'pdf-bookmarks',
  /** A note exported to PDF; one exported in homework mode, with the pages of its problems. */
  'word-review',
  'pdf-exported',
  'pdf-title-header',
  'homework-exported',
  /** A PDF saved from the PDF toolbox; one split into several files. */
  'pdf-tools-saved',
  'pdf-tools-split',
  'pdf-read-page',
  /** A web page opened in the built-in browser, or shown inverted. */
  'browser-page',
  'browser-invert',
  /** A web page, or what was selected in it, clipped into a note. */
  'web-clip',
  'web-clip-selection',
  /** A cropped copy applied to an embed, or a selection sent directly to the recognizer. */
  'image-crop',
  'image-pick-formula',
  /** Math recognized in a picture; put into a note; a box drawn round math on a PDF page. */
  'formula-ocr',
  'formula-ocr-screenshot',
  'formula-ocr-mixed',
  'text-ocr',
  'text-ocr-joined',
  'formula-ocr-insert',
  'pdf-pick-formula',
  'pdf-ocr-link',
  /** A page of the settings, or a section of the manual, opened from the command palette. */
  'palette:setting',
  'palette:manual',
  'manual:last-result',
  /** A tag's place, or a line of the file in front, gone to from the command palette. */
  'palette:tag',
  'palette:line',
  /** A panel of a side bar in front, by its id in `shared/panels.ts`. */
  ...['files', 'outline', 'links', 'formulas', 'constants', 'chemistry', 'functions', 'variables', 'problems', 'timer', 'tasks', 'web', 'samples'].flatMap((panel) => [`panel:${panel}`, `panel-hidden:${panel}`]),
  /** In the web panel of a side bar: a page opened from its start page, a page kept at hand. */
  'web:open',
  'web:keep',
  /** A timer started, by its kind; a lap taken on the stopwatch; a countdown run out. */
  'timer:stopwatch',
  'timer:countdown',
  'timer:pomodoro',
  'timer:lap',
  'timer:status-pause',
  'timer:status-resume',
  'timer:countdown-end',
  'timer:task',
  /**
   * In the to-do list: a task added, ticked off, given a day, moved; a group
   * made; a group picked from those a `#word` offers; a task jotted down
   * with the quick capture.
   */
  'tasks:add',
  'tasks:open-source',
  'tasks:done',
  'tasks:due',
  'tasks:filter-due',
  'tasks:move',
  'tasks:group',
  'tasks:suggest',
  'tasks:capture',
  ...['plot', 'calculator', 'chemistry', 'code', 'markdown', 'drawing'].flatMap((draft) => [`panel:draft-${draft}`, `panel-hidden:draft-${draft}`])
]

export const CHECK_KINDS: readonly CheckKind[] = [
  'has',
  'lacks',
  're',
  'not-re',
  'step',
  'note-has',
  'note-re',
  'key',
  'did',
  'opened',
  'event',
  'file',
  'no-file',
  'setting',
  'setting-has'
]

export interface Exercise {
  /** The title as shown, without the checks; it names the exercise in the note. */
  title: string
  optional: boolean
  checks: ExerciseCheck[]
  /** Checks that could not be read, as written; an exercise with any is never done. */
  broken: string[]
  /** Where the callout's first line starts and ends. */
  lineFrom: number
  lineTo: number
  /** Where each comment with a check is, on the first line, to hide it. */
  comments: { from: number; to: number }[]
  /** Where the answer starts and ends. */
  answerFrom: number
  answerTo: number
}

// A file read from disk may end its lines with CR LF.
const CALLOUT_LINE = /^[ \t]*>[ \t]?\[!exercise\][+-]?[ \t]*(.*?)\r?$/i
const COMMENT = /%%([\s\S]*?)%%/g
const HEADING = /^#{1,2}[ \t]/
const KEYWORD = /^([a-z-]+)(?:[ \t]+([\s\S]*))?$/

/** Reads `/pattern/flags`, or a bare pattern. */
function readPattern(source: string): RegExp {
  const slashed = /^\/([\s\S]*)\/([a-z]*)$/.exec(source)
  // A pattern is tested again and again, so it keeps no place between tests.
  const flags = slashed ? slashed[2].replace(/[gyu]/g, '') : ''
  return new RegExp(slashed ? slashed[1] : source, `${flags}u`)
}

/** Splits `name in file.py` into the name and the file. */
function withFile(rest: string): { name: string; file: string | null } {
  const match = /^(\S+)(?:[ \t]+in[ \t]+(.+))?$/.exec(rest.trim())
  if (!match) throw new Error('name')
  return { name: match[1], file: match[2]?.trim() ?? null }
}

/** Reads one check, as written in a comment without its `%%`; null if the comment is not a check at all. */
export function parseCheck(written: string): ExerciseCheck | null {
  const match = KEYWORD.exec(written.trim())
  if (!match || !(CHECK_KINDS as readonly string[]).includes(match[1])) return null
  const kind = match[1] as CheckKind
  const rest = match[2] ?? ''
  if (rest.trim() === '') throw new Error(`${kind} needs something to check`)
  switch (kind) {
    case 'has':
    case 'lacks':
    case 'note-has':
      return { kind, text: rest.trim() }
    case 're':
    case 'not-re':
    case 'note-re':
      return { kind, pattern: readPattern(rest.trim()) }
    case 'step':
      return { kind, start: readEquality(rest) }
    case 'key': {
      const { name, file } = withFile(rest)
      return { kind, shortcut: name, file }
    }
    case 'did': {
      const { name, file } = withFile(rest)
      return { kind, command: name, file }
    }
    case 'opened':
      return { kind, file: rest.trim() }
    case 'event':
      return { kind, name: rest.trim() }
    case 'file': {
      const parts = /^(.+?)(?:[ \t]+(has|re)[ \t]+([\s\S]+))?$/.exec(rest.trim())
      if (!parts) throw new Error('file needs a path')
      return {
        kind,
        path: parts[1],
        has: parts[2] === 'has' ? parts[3].trim() : null,
        pattern: parts[2] === 're' ? readPattern(parts[3].trim()) : null
      }
    }
    case 'no-file':
      return { kind, path: rest.trim() }
    case 'setting-has': {
      const parts = /^(\S+)[ \t]+([\s\S]+)$/.exec(rest.trim())
      if (!parts) throw new Error('setting-has needs a key and a text')
      return { kind, key: parts[1], text: parts[2].trim() }
    }
    case 'setting': {
      const parts = /^(\S+)[ \t]*=[ \t]*([\s\S]+)$/.exec(rest.trim())
      if (!parts) throw new Error('setting needs key = value')
      return { kind, key: parts[1], value: JSON.parse(parts[2]) }
    }
  }
}

/** Where each line of `text` starts. */
function lineStarts(text: string): number[] {
  const starts = [0]
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1)
  return starts
}

/** Whether a line is inside a fenced code block, line by line. */
function fencedLines(lines: string[]): boolean[] {
  const inside: boolean[] = []
  let fence: string | null = null
  for (const line of lines) {
    const match = /^[ \t]*(`{3,}|~{3,})/.exec(line)
    if (fence === null) {
      inside.push(false)
      if (match) fence = match[1]
    } else {
      inside.push(true)
      if (match && match[1][0] === fence[0] && match[1].length >= fence.length && line.trim() === match[1]) fence = null
    }
  }
  return inside
}

/**
 * Keep only the author's explicit Given blocks. A stated example in the
 * prompt and a new assumption in an answer must not change the task.
 * Before the first exercise of a section a Given is shared. Within an
 * exercise it must be nested in that prompt.
 */
function attachStepGivens(lines: string[], fenced: boolean[], exercises: (Exercise & { line: number })[]): void {
  const byLine = new Map(exercises.map(exercise => [exercise.line, exercise]))
  const shared: string[][] = [[]]
  let inAnswer = false
  function formulas(quoted: string[]): string[] {
    const body = maskCode(quoted.join('\n')).replace(/%%[\s\S]*?%%/g, '')
    return Array.from(body.matchAll(/(?<!\\)(\${1,2})([^$]+)\1/g), match => match[2].trim())
  }
  for (let i = 0; i < lines.length; i++) {
    if (fenced[i]) continue
    const heading = /^(#{1,6})[ \t]/.exec(lines[i])
    if (heading) {
      const level = heading[1].length
      if (level <= 2) inAnswer = false
      if (!inAnswer) {
        shared.length = level
        shared.push([])
      }
    }
    if (CALLOUT_LINE.test(lines[i])) {
      inAnswer = true
      const steps = byLine.get(i)?.checks.filter(check => check.kind === 'step')
      if (!steps?.length) continue
      const givens = shared.flat()
      while (/^[ \t]*>/.test(lines[i + 1] ?? '') && !CALLOUT_LINE.test(lines[i + 1])) {
        if (!/^[ \t]*>[ \t]*>[ \t]*\[!given\]/i.test(lines[++i])) continue
        const block: string[] = []
        const quote = /^[ \t]*>[ \t]*>[ \t]?/
        while (quote.test(lines[i + 1] ?? '')) block.push(lines[++i].replace(quote, ''))
        givens.push(...formulas(block))
      }
      if (givens.length) for (const step of steps) step.givens = givens
    } else if (!inAnswer && /^[ \t]*>[ \t]*\[!given\]/i.test(lines[i])) {
      const quote = /^[ \t]*>[ \t]?/
      const block: string[] = []
      while (quote.test(lines[i + 1] ?? '') && !CALLOUT_LINE.test(lines[i + 1])) block.push(lines[++i].replace(quote, ''))
      shared[shared.length - 1].push(...formulas(block))
    }
  }
}

/** Every exercise of a note, in order. */
export function findExercises(text: string): Exercise[] {
  const starts = lineStarts(text)
  const lines = starts.map((start, index) => text.slice(start, index + 1 < starts.length ? starts[index + 1] - 1 : text.length))
  const fenced = fencedLines(lines)
  const found: (Exercise & { line: number })[] = []
  for (let index = 0; index < lines.length; index++) {
    if (fenced[index]) continue
    const match = CALLOUT_LINE.exec(lines[index])
    if (!match) continue
    const lineFrom = starts[index]
    const titleFrom = lineFrom + lines[index].length - match[1].length
    const checks: ExerciseCheck[] = []
    const broken: string[] = []
    const comments: { from: number; to: number }[] = []
    let optional = false
    for (const comment of match[1].matchAll(COMMENT)) {
      if (comment[1].trim() === 'optional') optional = true
      else {
        try {
          const check = parseCheck(comment[1])
          if (check === null) continue
          checks.push(check)
        } catch {
          broken.push(comment[1].trim())
        }
      }
      comments.push({ from: titleFrom + comment.index, to: titleFrom + comment.index + comment[0].length })
    }
    if (checks.length === 0 && broken.length === 0) continue
    const title = match[1].replace(COMMENT, ' ').replace(/\s+/g, ' ').trim()
    found.push({
      title,
      optional,
      checks,
      broken,
      lineFrom,
      lineTo: lineFrom + lines[index].length,
      comments,
      answerFrom: 0,
      answerTo: 0,
      line: index
    })
  }
  // The answer: after the callout's lines, up to the next exercise or heading of level one or two.
  for (let n = 0; n < found.length; n++) {
    const exercise = found[n]
    let index = exercise.line + 1
    while (index < lines.length && /^[ \t]*>/.test(lines[index])) index++
    exercise.answerFrom = index < lines.length ? starts[index] : text.length
    const limit = n + 1 < found.length ? found[n + 1].line : lines.length
    let end = index
    while (end < limit && (fenced[end] || !HEADING.test(lines[end]))) end++
    exercise.answerTo = end < lines.length ? Math.max(exercise.answerFrom, starts[end] - 1) : text.length
  }
  if (found.some(e => e.checks.some(check => check.kind === 'step')) && /\[!given\]/i.test(text)) {
    attachStepGivens(lines, fenced, found)
  }
  return found.map(({ line: _line, ...exercise }) => exercise)
}

export type ExerciseGroup = 'all' | 'basic' | 'optional'

/** Keep the usual single count for unmarked notes. The learning path shows
 * the first group only, so an entirely optional note never shows 0/0. */
export function exerciseGroups<T extends { optional: boolean }>(items: T[]): { kind: ExerciseGroup; items: T[] }[] {
  if (!items.length) return []
  const optional = items.filter((item) => item.optional)
  if (!optional.length) return [{ kind: 'all', items }]
  const basic = items.filter((item) => !item.optional)
  if (!basic.length) return [{ kind: 'optional', items }]
  return [{ kind: 'basic', items: basic }, { kind: 'optional', items: optional }]
}

/** What the app knows of what was done, to check against. */
export interface ExerciseFacts {
  /** The shortcuts pressed, each with the name of the file in front then. */
  keys: readonly { id: string; file: string | null }[]
  /** The commands carried out, each with the name of the file in front then. */
  commands: readonly { id: string; file: string | null }[]
  /** The names of the files opened. */
  opened: readonly string[]
  events: readonly string[]
  /** A file's text by its path from the workspace, or null if there is no such file; undefined while it is not known yet. */
  file(path: string): string | null | undefined
  /** The paths of the workspace's files, from its root. */
  files: readonly string[]
  setting(key: string): unknown
}

const collapse = (text: string): string => text.replace(/\s+/g, ' ')

/** Whether a name matches a pattern in which `*` stands for any characters but `/`. */
export function nameMatches(pattern: string, name: string): boolean {
  const source = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')
  return new RegExp(`^${source}$`, 'u').test(name)
}

const baseName = (path: string): string => path.slice(path.lastIndexOf('/') + 1)

/** Joins a path from a folder, resolving `..` and `.`. */
function joinFrom(folder: string, path: string): string {
  const parts = path.startsWith('/') ? [] : folder.split('/').filter(Boolean)
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return parts.join('/')
}

function deepEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Check the formula itself, never a substring that also occurs in a wrong answer. */
function completedStep(start: Expr[], answer: string, givens?: readonly string[]): boolean {
  const math = /^(\${1,2})([^$]+)\1$/.exec(answer.trim())
  if (!math) return false
  try {
    const expressions = readEquality(math[2])
    if (expressions.length <= start.length || !deepEqual(expressions.slice(0, start.length), start)) return false
    if (deepEqual(expressions.at(-1), start.at(-1))) return false
    return stepsHold(expressions, start.length, givens)
  } catch {
    // The student may still be typing the expression.
    return false
  }
}

/**
 * Whether one check holds: true, false, or null while a file it reads is
 * not known yet. `note` is the note's path from the workspace.
 */
export function checkHolds(check: ExerciseCheck, answer: string, text: string, note: string, facts: ExerciseFacts): boolean | null {
  const fileOk = (file: string | null, name: string | null): boolean => file === null || (name !== null && nameMatches(file, name))
  switch (check.kind) {
    case 'has':
      return collapse(answer).includes(collapse(check.text))
    case 'lacks':
      return !collapse(answer).includes(collapse(check.text))
    case 're':
      return check.pattern.test(answer)
    case 'not-re':
      return !check.pattern.test(answer)
    case 'step':
      return completedStep(check.start, answer, check.givens)
    case 'note-has':
      return collapse(text).includes(collapse(check.text))
    case 'note-re':
      return check.pattern.test(text)
    case 'key':
      return facts.keys.some((key) => key.id === check.shortcut && fileOk(check.file, key.file))
    case 'did':
      // A shortcut of the same name is that command given by its keys.
      return [...facts.commands, ...facts.keys].some((done) => done.id === check.command && fileOk(check.file, done.file))
    case 'opened':
      return facts.opened.some((name) => nameMatches(check.file, name))
    case 'event':
      return facts.events.includes(check.name)
    case 'file': {
      const folder = note.includes('/') ? note.slice(0, note.lastIndexOf('/')) : ''
      const wanted = joinFrom(folder, check.path)
      const matches = facts.files.filter((path) => nameMatches(wanted, path))
      if (matches.length === 0) return false
      if (check.has === null && check.pattern === null) return true
      let unknown = false
      for (const path of matches) {
        const content = facts.file(path)
        if (content === undefined) {
          unknown = true
          continue
        }
        if (content === null) continue
        if (check.has !== null && collapse(content).includes(collapse(check.has))) return true
        if (check.pattern !== null && check.pattern.test(content)) return true
      }
      return unknown ? null : false
    }
    case 'no-file': {
      const folder = note.includes('/') ? note.slice(0, note.lastIndexOf('/')) : ''
      const wanted = joinFrom(folder, check.path)
      return !facts.files.some((path) => nameMatches(wanted, path))
    }
    case 'setting':
      return deepEqual(facts.setting(check.key), check.value)
    case 'setting-has': {
      const value = facts.setting(check.key)
      const text =
        typeof value === 'string'
          ? value
          : Array.isArray(value) && value.every((item) => typeof item === 'string')
            ? value.join('\n')
            : JSON.stringify(value ?? null)
      return collapse(text).includes(collapse(check.text))
    }
  }
}

/** The files a check reads, by path from the workspace, so that they can be read ahead. */
export function filesRead(exercises: readonly Exercise[], note: string, files: readonly string[]): string[] {
  const folder = note.includes('/') ? note.slice(0, note.lastIndexOf('/')) : ''
  const wanted = new Set<string>()
  for (const exercise of exercises) {
    for (const check of exercise.checks) {
      if (check.kind !== 'file' || (check.has === null && check.pattern === null)) continue
      const path = joinFrom(folder, check.path)
      for (const file of files) if (nameMatches(path, file)) wanted.add(file)
    }
  }
  return [...wanted]
}

/** Whether an exercise is done: every check holds. Null while a file it reads is not known yet. */
export function exerciseDone(exercise: Exercise, text: string, note: string, facts: ExerciseFacts): boolean | null {
  if (exercise.broken.length > 0) return false
  const answer = text.slice(exercise.answerFrom, exercise.answerTo)
  let whole: string | null = null
  let unknown = false
  for (const check of exercise.checks) {
    // Checks of the whole note leave out the checks themselves, which would otherwise hold at once.
    if ((check.kind === 'note-has' || check.kind === 'note-re') && whole === null) whole = withoutChecks(text)
    const holds = checkHolds(check, answer, whole ?? text, note, facts)
    if (holds === false) return false
    if (holds === null) unknown = true
  }
  return unknown ? null : true
}

/** The note without the checks on the title lines of its exercises. */
function withoutChecks(text: string): string {
  return text
    .split('\n')
    .map((line) => (CALLOUT_LINE.test(line) ? line.replace(/%%[^\n]*?%%/g, '') : line))
    .join('\n')
}

export { baseName as exerciseBaseName }
