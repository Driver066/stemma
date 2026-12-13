import { promises as fs } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXERCISE_EVENTS, exerciseDone, findExercises } from '../../src/shared/exercises'
import type { Exercise, ExerciseFacts } from '../../src/shared/exercises'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'
import { SHORTCUTS } from '../../src/shared/shortcuts'

/**
 * The exercises of the sandbox: every check can be read and names
 * something that exists, none is done before the user does anything, both
 * languages have the same exercises, and the shortcut exercises press every
 * shortcut of the table.
 */

const SOURCE = path.join(__dirname, '../../sandbox')
const LANGUAGES = ['en', 'zh-CN'] as const

async function filesIn(root: string): Promise<string[]> {
  const entries = await fs.readdir(root, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort()
}

/** The commands of the menus, as `shared/api.ts` names them. */
async function menuCommands(): Promise<Set<string>> {
  const api = await fs.readFile(path.join(__dirname, '../../src/shared/api.ts'), 'utf8')
  const start = api.indexOf('export type MenuCommand')
  const block = api.slice(start, api.indexOf('\n\n', start))
  return new Set([...block.matchAll(/\|\s*'([^']+)'/g)].map((match) => match[1]))
}

async function exercisesOf(language: string): Promise<{ note: string; text: string; exercises: Exercise[] }[]> {
  const root = path.join(SOURCE, language)
  const notes = (await filesIn(root)).filter((file) => file.endsWith('.md'))
  const found = []
  for (const note of notes) {
    const text = await fs.readFile(path.join(root, note), 'utf8')
    const exercises = findExercises(text)
    if (exercises.length > 0) found.push({ note, text, exercises })
  }
  return found
}

describe.each(LANGUAGES)('the exercises in %s', (language) => {
  const root = path.join(SOURCE, language)

  it('can all be read, with titles of their own in each note', async () => {
    for (const { note, exercises } of await exercisesOf(language)) {
      for (const exercise of exercises) expect(exercise.broken, `${note}: ${exercise.title}`).toEqual([])
      const titles = exercises.map((exercise) => exercise.title)
      expect(new Set(titles).size, note).toBe(titles.length)
      for (const title of titles) expect(title, note).not.toBe('')
    }
  })

  it('name shortcuts, commands and events that exist', async () => {
    const shortcuts = new Set(SHORTCUTS.map((shortcut) => shortcut.id))
    const commands = await menuCommands()
    const settings = new Set(Object.keys(DEFAULT_SETTINGS))
    for (const { note, exercises } of await exercisesOf(language)) {
      for (const exercise of exercises) {
        for (const check of exercise.checks) {
          const where = `${note}: ${exercise.title}`
          if (check.kind === 'key') expect(shortcuts.has(check.shortcut), `${where}: ${check.shortcut}`).toBe(true)
          if (check.kind === 'did') {
            const known = commands.has(check.command) || /^(lang:|show-draft-)/.test(check.command)
            expect(known, `${where}: ${check.command}`).toBe(true)
          }
          if (check.kind === 'event') expect(EXERCISE_EVENTS, where).toContain(check.name)
          if (check.kind === 'setting' || check.kind === 'setting-has') expect(settings.has(check.key), `${where}: ${check.key}`).toBe(true)
        }
      }
    }
  })

  it('are none of them done before anything is done', async () => {
    const files = await filesIn(root)
    const texts = new Map<string, string>()
    for (const file of files) texts.set(file, await fs.readFile(path.join(root, file), 'utf8'))
    const facts: ExerciseFacts = {
      keys: [],
      commands: [],
      opened: [],
      events: [],
      files,
      file: (file) => texts.get(file) ?? null,
      setting: (key) => (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[key]
    }
    const done: string[] = []
    for (const { note, text, exercises } of await exercisesOf(language)) {
      for (const exercise of exercises) if (exerciseDone(exercise, text, note, facts) !== false) done.push(`${note}: ${exercise.title}`)
    }
    expect(done).toEqual([])
  })

  it('have a practice note in every folder of a feature', async () => {
    const notes = new Set((await exercisesOf(language)).map(({ note }) => note.split('/')[0]))
    const folders = (await fs.readdir(root, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && /^\d\d /.test(entry.name))
      .map((entry) => entry.name)
    for (const folder of folders) {
      if (!NOT_YET.has(folder.slice(0, 2))) expect(notes.has(folder), folder).toBe(true)
    }
  })

  it('press every shortcut of the table', async () => {
    const pressed = new Set<string>()
    for (const { exercises } of await exercisesOf(language)) {
      for (const exercise of exercises) for (const check of exercise.checks) if (check.kind === 'key') pressed.add(check.shortcut)
    }
    const missing = SHORTCUTS.map((shortcut) => shortcut.id).filter((id) => !pressed.has(id))
    expect(missing).toEqual([])
  })
})

// Folders whose exercises come in a later change.
const NOT_YET = new Set(['07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23'])

describe('the exercises in both languages', () => {
  it('are the same exercises, folder by folder', async () => {
    const counts = async (language: string): Promise<Record<string, number[]>> => {
      const byFolder: Record<string, number[]> = {}
      for (const { note, exercises } of await exercisesOf(language)) {
        const folder = note.includes('/') ? note.slice(0, 2) : 'root'
        ;(byFolder[folder] ??= []).push(exercises.length)
      }
      for (const folder of Object.keys(byFolder)) byFolder[folder].sort((a, b) => a - b)
      return byFolder
    }
    expect(await counts('zh-CN')).toEqual(await counts('en'))
  })

  it('check the same things', async () => {
    const kinds = async (language: string): Promise<string[]> =>
      (await exercisesOf(language))
        .flatMap(({ exercises }) => exercises.flatMap((exercise) => exercise.checks.map((check) => (check.kind === 'key' ? `key ${check.shortcut}` : check.kind))))
        .sort()
    expect(await kinds('zh-CN')).toEqual(await kinds('en'))
  })
})
