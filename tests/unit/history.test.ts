import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FileHistory } from '../../src/main/history'

const MINUTE = 60_000
let folder: string
let history: FileHistory
const root = '/vault'

beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-history-'))
  history = new FileHistory({ folder, intervalMs: 5 * MINUTE, keepMs: 60 * MINUTE, keepCount: 4 })
})

afterEach(async () => {
  await fs.rm(folder, { recursive: true, force: true })
})

describe('file history', () => {
  it('counts UTF-16 characters on write and only reads snapshots with unknown or changed versions', async () => {
    const start = 1_000 * MINUTE
    await history.beforeWrite(root, 'a.md', async () => ({ text: '第一', time: start - 10 * MINUTE }), start)
    await history.record(root, 'a.md', 'intermediate', start)
    await history.record(root, 'a.md', '文😀', start + 1)
    const read = vi.spyOn(fs, 'readFile')
    try {
      const listed = await history.list(root, 'a.md')
      expect(listed.map((s) => s.size)).toEqual([3, 2])
      expect(read).not.toHaveBeenCalled()
      const reopened = new FileHistory({ folder, intervalMs: 5 * MINUTE, keepMs: 60 * MINUTE, keepCount: 4 })
      expect(await reopened.list(root, 'a.md')).toEqual(listed)
      expect(read).toHaveBeenCalledTimes(2)
      const file = read.mock.calls.find(([name]) => String(name).endsWith(String(start) + '.txt'))![0] as string
      // Same byte count, different character count.
      await fs.writeFile(file, '1234567')
      await fs.utimes(file, 1, 1)
      expect((await reopened.list(root, 'a.md')).map((s) => s.size)).toEqual([7, 2])
      expect(read).toHaveBeenCalledTimes(3)
      await fs.rm(file)
      expect((await reopened.list(root, 'a.md')).map((s) => s.size)).toEqual([2])
    } finally {
      read.mockRestore()
    }
  })

  it('keeps the text from before the first save, then one snapshot per stretch of editing', async () => {
    const start = 1_000 * MINUTE
    const disk = async () => ({ text: 'v0', time: start - 30 * MINUTE })
    await history.beforeWrite(root, 'hw.md', disk, start)
    await history.record(root, 'hw.md', 'v1', start)
    await history.beforeWrite(root, 'hw.md', async () => ({ text: 'v1', time: start }), start + MINUTE)
    await history.record(root, 'hw.md', 'v2', start + MINUTE)
    await history.record(root, 'hw.md', 'v3', start + 7 * MINUTE)
    const snapshots = await history.list(root, 'hw.md')
    // The text from before is named as taken just before the first save, and shows when it was written.
    expect(snapshots.map((snapshot) => snapshot.time)).toEqual([start + 7 * MINUTE, start, start - 5 * MINUTE])
    expect(await history.read(root, 'hw.md', start)).toBe('v2')
    expect(await history.read(root, 'hw.md', start - 5 * MINUTE)).toBe('v0')
    expect(snapshots[2].savedAt).toBe(start - 30 * MINUTE)
  })

  it('keeps the text from before the first save of a file older than the snapshots are kept', async () => {
    const start = 1_000 * MINUTE
    await history.beforeWrite(root, 'old.md', async () => ({ text: 'original', time: start - 500 * MINUTE }), start)
    await history.record(root, 'old.md', 'edited', start)
    const snapshots = await history.list(root, 'old.md')
    expect(snapshots).toHaveLength(2)
    expect(await history.read(root, 'old.md', snapshots[1].time)).toBe('original')
    expect(snapshots[1].savedAt).toBe(start - 500 * MINUTE)
  })

  it('takes no snapshot of unchanged text and keeps files apart', async () => {
    await history.record(root, 'a.md', 'same', 0)
    await history.record(root, 'a.md', 'same', 10 * MINUTE)
    expect(await history.list(root, 'a.md')).toHaveLength(1)
    expect(await history.list(root, 'b.md')).toEqual([])
    expect(await history.list('/other', 'a.md')).toEqual([])
  })

  it('deletes snapshots past the count or the age', async () => {
    for (let index = 0; index < 6; index++) await history.record(root, 'a.md', `v${index}`, index * 10 * MINUTE)
    const times = (await history.list(root, 'a.md')).map((snapshot) => snapshot.time / MINUTE)
    expect(times).toEqual([50, 40, 30, 20])
    await history.record(root, 'a.md', 'late', 200 * MINUTE)
    expect((await history.list(root, 'a.md')).map((snapshot) => snapshot.time / MINUTE)).toEqual([200])
  })

  it('follows a file that moves', async () => {
    await history.record(root, 'a.md', 'text', 0)
    await history.move(root, 'a.md', 'notes/b.md')
    expect(await history.list(root, 'a.md')).toEqual([])
    expect(await history.read(root, 'notes/b.md', 0)).toBe('text')
  })

  it('reads only snapshots by their time', async () => {
    await expect(history.read(root, 'a.md', -1)).rejects.toThrow()
    await expect(history.read(root, 'a.md', 1.5)).rejects.toThrow()
  })
})
