import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isRecoveredFile, RecoveryStore } from '../../src/main/recovery'
import type { RecoveredFile } from '../../src/main/recovery'

let folder: string
let store: RecoveryStore
const root = path.resolve('/vault')
const other = path.resolve('/other')

const edits = (file: string, text: string, time = 1000): RecoveredFile => ({ path: file, text, diskMtimeMs: 5, time })

beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-recovery-'))
  store = new RecoveryStore(folder)
})

afterEach(async () => {
  await fs.rm(folder, { recursive: true, force: true })
})

describe('crash recovery', () => {
  it('offers the edits of sessions that are over, not of those still live', async () => {
    await store.keep(root, 'crashed', [edits('hw.md', 'lost')])
    await store.keep(root, 'live', [edits('notes.md', 'still open')])
    const left = await store.leftovers(root, new Set(['live']))
    expect(left.sessions).toEqual(['crashed'])
    expect(left.files.map((file) => file.text)).toEqual(['lost'])
  })

  it('keeps each workspace apart', async () => {
    await store.keep(root, 'a', [edits('hw.md', 'vault')])
    await store.keep(other, 'b', [edits('hw.md', 'other')])
    expect((await store.leftovers(root, new Set())).files.map((file) => file.text)).toEqual(['vault'])
    expect((await store.leftovers(other, new Set())).files.map((file) => file.text)).toEqual(['other'])
  })

  it('replaces what a session kept, and forgets it when it keeps nothing or ends', async () => {
    await store.keep(root, 's', [edits('hw.md', 'first')])
    await store.keep(root, 's', [edits('hw.md', 'second')])
    expect((await store.leftovers(root, new Set())).files.map((file) => file.text)).toEqual(['second'])
    await store.keep(root, 's', [])
    expect((await store.leftovers(root, new Set())).sessions).toEqual([])
    await store.keep(root, 's', [edits('hw.md', 'third')])
    await store.end(root, 's')
    expect((await store.leftovers(root, new Set())).sessions).toEqual([])
  })

  it('does what was asked of a session in order, so that an end is not undone by a write before it', async () => {
    void store.keep(root, 's', [edits('hw.md', 'late write')])
    await store.end(root, 's')
    expect((await store.leftovers(root, new Set())).sessions).toEqual([])
  })

  it('takes the latest edits of a file that several sessions left', async () => {
    await store.keep(root, 'older', [edits('hw.md', 'old', 1000), edits('a.md', 'only here', 1000)])
    await store.keep(root, 'newer', [edits('hw.md', 'new', 2000)])
    const left = await store.leftovers(root, new Set())
    expect(left.sessions.sort()).toEqual(['newer', 'older'])
    expect(left.files.map((file) => [file.path, file.text])).toEqual([
      ['a.md', 'only here'],
      ['hw.md', 'new']
    ])
    await store.forget(root, left.sessions)
    expect((await store.leftovers(root, new Set())).sessions).toEqual([])
  })

  // The Windows runner can spend more than Vitest's default five seconds on
  // this sequence of real file writes and reads under parallel test load.
  it('skips files that are broken or about another workspace', async () => {
    await store.keep(root, 'good', [edits('hw.md', 'fine')])
    const workspaceFolder = path.join(folder, (await fs.readdir(folder))[0])
    await Promise.all([
      fs.writeFile(path.join(workspaceFolder, 'broken.json'), '{ not json'),
      fs.writeFile(path.join(workspaceFolder, 'moved.json'), JSON.stringify({ root: other, time: 1, files: [edits('x.md', 'x')] }))
    ])
    const left = await store.leftovers(root, new Set())
    expect(left.files.map((file) => file.text)).toEqual(['fine'])
    // All of them are forgotten together once the edits are taken back.
    expect(left.sessions.sort()).toEqual(['broken', 'good', 'moved'])
  }, process.platform === 'win32' ? 15_000 : undefined)

  it('refuses a session name that could reach outside its folder', () => {
    expect(() => store.keep(root, '../escape', [])).toThrow()
  })

  it('deletes what nobody came back for in a month', async () => {
    await store.keep(root, 'old', [edits('hw.md', 'old')])
    await store.prune(30 * 24 * 60 * 60_000, Date.now() + 31 * 24 * 60 * 60_000)
    expect(await fs.readdir(folder)).toEqual([])
  })

  it('takes only edits of the right shape from the page', () => {
    expect(isRecoveredFile(edits('hw.md', 'x'))).toBe(true)
    expect(isRecoveredFile({ ...edits('hw.md', 'x'), diskMtimeMs: null })).toBe(true)
    expect(isRecoveredFile({ path: '', text: 'x', diskMtimeMs: 1, time: 1 })).toBe(false)
    expect(isRecoveredFile({ path: 'a.md', text: 3, diskMtimeMs: 1, time: 1 })).toBe(false)
    expect(isRecoveredFile(null)).toBe(false)
  })
})
