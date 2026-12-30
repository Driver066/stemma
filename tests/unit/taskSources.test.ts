import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Text } from '@codemirror/state'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TaskService } from '../../src/main/tasks'
import { MAX_DONE, asTaskAction, normalizeTaskState } from '../../src/shared/tasks'
import { anchoredLine, fingerprint } from '../../src/shared/textAnchor'

const root = '/course'
const line = 'See the proof of Theorem 2.'
const note = { root, path: 'week/notes.md', line: 2, column: 8, length: 5, anchor: fingerprint(line) }
const pdf = { root, path: 'week/课件.PDF', page: 12 }

describe('task sources', () => {
  it('keeps only the location for the file type, without a copy of the content', () => {
    const tasks = [
      { id: 'a', text: 'Check proof', source: { ...note, page: 1, contents: line } },
      { id: 'b', text: 'Read slides', source: { ...pdf, line: 3, anchor: note.anchor } }
    ]
    expect(normalizeTaskState({ tasks }).tasks.map((task) => task.source)).toStrictEqual([note, pdf])
  })

  it('refuses invalid links in new actions but recovers the task from a damaged list', () => {
    const invalid = [
      ...['', '../notes.md', '/notes.md', 'dir//notes.md', 'dir/./notes.md', 'C:\\notes.md', 'a\0b.md'].map((path) => ({ ...note, path })),
      { ...note, root: '' }, { ...note, line: 0 }, { ...note, column: -1 }, { ...note, length: 0.5 },
      { ...note, anchor: line }, { ...note, path: pdf.path }, { ...pdf, path: note.path }, { ...pdf, page: 0 }
    ]
    for (const source of invalid) {
      const task = { id: 'a', text: 'Review', source }
      expect(() => asTaskAction({ type: 'add', ...task })).toThrow(TypeError)
      expect(() => asTaskAction({ type: 'source', id: 'a', source })).toThrow(TypeError)
      const [saved] = normalizeTaskState({ tasks: [task] }).tasks
      expect(saved.text).toBe('Review')
      expect(saved.source).toBeUndefined()
    }
  })
})

describe('the local task list', () => {
  let file: string
  let service: TaskService

  async function reopen(): Promise<TaskService> {
    const instance = new TaskService(file, () => {})
    await instance.load()
    return instance
  }

  beforeEach(async () => {
    file = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-task-sources-')), 'tasks.json')
    service = await reopen()
  })

  afterEach(async () => {
    await service.flush()
    await fs.rm(path.dirname(file), { recursive: true, force: true })
  })

  it('saves replacement and removal of a source without changing the task', async () => {
    const task = { id: 'a', text: 'Review', due: '2026-12-10' }
    service.act({ type: 'add', ...task, source: note }, root)
    service.act({ type: 'done', id: 'a', done: true })
    service.act({ type: 'source', id: 'a', source: pdf }, root)
    await service.flush()
    service = await reopen()
    expect(service.get().tasks).toMatchObject([{ ...task, done: true, source: pdf }])
    service.act({ type: 'source', id: 'a', source: null })
    await service.flush()
    const [saved] = (await reopen()).get().tasks
    expect(saved).toMatchObject({ ...task, done: true })
    expect(saved.source).toBeUndefined()
  })

  it('requires the sending window to belong to the linked workspace', () => {
    const task = { id: 'a', text: 'Read' }
    expect(() => service.act({ type: 'add', ...task, source: note }, null)).toThrow(TypeError)
    service.act({ type: 'add', ...task, source: pdf }, root)
    expect(() => service.act({ type: 'source', id: 'a', source: note }, '/other')).toThrow(TypeError)
    expect(service.get().tasks).toMatchObject([{ ...task, source: pdf }])
  })

  it('follows file and folder moves without redirecting namesakes in other folders or workspaces', async () => {
    const sibling = { ...note, path: 'week2/notes.md' }
    const other = { ...note, root: '/other' }
    for (const [id, source] of Object.entries({ note, pdf, sibling, other })) {
      service.act({ type: 'add', id, text: id, source }, source.root)
    }
    service.moveSources(root, note.path, 'week/revised.md')
    service.moveSources(root, 'week', 'archive/week')
    await service.flush()
    expect((await reopen()).get().tasks.map((task) => task.source)).toEqual([
      { ...note, path: 'archive/week/revised.md' }, { ...pdf, path: 'archive/week/课件.PDF' }, sibling, other
    ])
  })

  it('cannot evict a completed personal task by completing a temporary exercise at the limit', async () => {
    const tasks = Array.from({ length: MAX_DONE }, (_, i) => ({ id: String(i), text: 'Done', done: true, doneAt: i }))
    await fs.writeFile(file, JSON.stringify({ tasks }), 'utf8')
    service = await reopen()
    service.act({ type: 'add', id: 'exercise', text: 'Practice', source: note }, root, true)
    service.act({ type: 'done', id: 'exercise', done: true }, root, true)
    service.leaveSandbox(root)
    await service.flush()
    expect((await reopen()).get().tasks.map((task) => task.id)).toEqual(tasks.map((task) => task.id))
  })

  it('limits clearing a group to visible tasks and lets a different sandbox keep its work', async () => {
    const group = 'homework'
    service.act({ type: 'group-add', id: group, name: 'Homework' }, root)
    for (const id of [root, '/sandbox1', '/sandbox2']) {
      service.act({ type: 'add', id, text: 'Read', group, source: { ...note, root: id } }, id, id !== root)
      service.act({ type: 'done', id, done: true }, id, id !== root)
    }
    service.act({ type: 'clear-done', group }, root)
    expect(service.forWindow(root).tasks).toHaveLength(0)
    expect(service.get().tasks.map((item) => item.id)).toEqual(['/sandbox1', '/sandbox2'])
    service.act({ type: 'remove', id: '/sandbox2' }, root)
    service.act({ type: 'group-remove', id: group }, '/sandbox1', true)
    expect(service.get().tasks).toMatchObject([{ id: '/sandbox2', group: 'inbox', done: true, practice: true }])
    service.keepPractice('/sandbox2')
    service.leaveSandbox('/sandbox2')
    await service.flush()
    expect((await reopen()).get().tasks).toMatchObject([{ id: '/sandbox2', group: 'inbox', done: true }])
  })

  it('keeps linked practice tasks in memory only and clears just the closing sandbox', async () => {
    const sandbox = { ...note, root: '/sandbox' }
    const second = { ...pdf, root: '/sandbox2' }
    service.act({ type: 'add', id: 'real', text: 'Read', source: pdf }, root)
    service.act({ type: 'source', id: 'real', source: sandbox }, sandbox.root, true)
    service.act({ type: 'add', id: 'quick', text: 'Call tutor' }, sandbox.root, true)
    service.act({ type: 'add', id: 'first', text: 'First practice', source: sandbox }, sandbox.root, true)
    service.act({ type: 'add', id: 'second', text: 'Second practice', source: second }, second.root, true)
    expect(service.get().tasks.map((task) => task.id)).toEqual(['real', 'quick', 'first', 'second'])
    expect(service.forWindow(root).tasks.map((task) => task.id)).toEqual(['real', 'quick'])
    expect(service.forWindow(second.root).tasks.map((task) => task.id)).toEqual(['real', 'quick', 'second'])
    await service.flush()
    expect(await fs.readFile(file, 'utf8')).not.toContain('/sandbox')
    expect((await reopen()).get().tasks).toMatchObject([{ id: 'real', source: pdf }, { id: 'quick' }])
    service.leaveSandbox(sandbox.root)
    expect(service.get().tasks.map((task) => task.id)).toEqual(['real', 'quick', 'second'])
    service.act({ type: 'source', id: 'second', source: null }, second.root, true)
    service.leaveSandbox(second.root)
    await service.flush()
    const tasks = (await reopen()).get().tasks
    expect(tasks.map((task) => task.id)).toEqual(['real', 'quick', 'second'])
    expect(tasks[2].source).toBeUndefined()
  })
})

describe('returning to a line of text', () => {
  it('uses a unique match at the original line or after insertions and deletions', () => {
    expect(anchoredLine(Text.of(['Title', line]), 2, note.anchor)).toBe(2)
    expect(anchoredLine(Text.of(['Title', 'New', line]), 2, note.anchor)).toBe(3)
    expect(anchoredLine(Text.of([line]), 2, note.anchor)).toBe(1)
  })

  it('does not guess when the text changed, repeats elsewhere or is blank', () => {
    expect(anchoredLine(Text.of(['Title', line.replace('2', '3')]), 2, note.anchor)).toBeNull()
    expect(anchoredLine(Text.of([line, line]), 2, note.anchor)).toBeNull()
    expect(anchoredLine(Text.of([line, 'New', line]), 2, note.anchor)).toBeNull()
    expect(anchoredLine(Text.of([' ', 'New']), 2, fingerprint(' '))).toBeNull()
  })
})
