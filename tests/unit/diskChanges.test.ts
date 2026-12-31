import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { changedDrawing } from '../../src/renderer/src/drawing/changedDrawing'

const drawing = 'sketch.excalidraw'
const other = 'other.excalidraw'
const files = vi.fn(async () => [drawing, other])
const mtime = vi.fn<(path: string) => Promise<number | null>>()
const read = vi.fn(async () => ({ content: 'external change', mtimeMs: 2 }))
vi.mock('../../src/renderer/src/settings', () => ({ getSettings: () => ({}) }))
vi.stubGlobal('window', { stemma: { locale: 'en', onLocaleChange: vi.fn(), onFilesChanged: vi.fn(), fs: { files, mtime, read } } })
const { diskChanges } = await import('../../src/renderer/src/fileOps')
const { resetFiles, refreshFiles, fileExists } = await import('../../src/renderer/src/links/fileIndex')

const checks: ReturnType<typeof changedDrawing>[] = []
let stop: () => void

beforeEach(async () => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  mtime.mockResolvedValue(1)
  resetFiles(true)
  await refreshFiles()
  // Like DrawingPanel, wait for the save queue before checking the file.
  stop = diskChanges.subscribe((_, notifiedTime) => {
    checks.push(Promise.resolve().then(() => changedDrawing({ mtime: notifiedTime, read }, drawing, 1, () => true)))
  })
})

afterEach(() => {
  stop()
  checks.length = 0
  resetFiles(false)
  vi.useRealTimers()
})

it('shares the file index check for a drawing and still reads a new version once', async () => {
  diskChanges.publish([drawing, other])
  expect(await checks[0]).toBeNull()
  expect(mtime.mock.calls).toEqual([[drawing], [other]])
  expect(read).not.toHaveBeenCalled()
  mtime.mockResolvedValueOnce(2)
  diskChanges.publish([drawing])
  expect(await checks[1]).toEqual({ content: 'external change', mtimeMs: 2 })
  expect(mtime).toHaveBeenCalledTimes(3)
  expect(read).toHaveBeenCalledOnce()
})

it('does not share across overlapping notifications, even when the paths array is reused', async () => {
  let finish!: (time: number) => void
  mtime.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve })).mockResolvedValueOnce(2)
  const paths = [drawing]
  diskChanges.publish(paths)
  diskChanges.publish(paths)
  expect(await checks[1]).toEqual({ content: 'external change', mtimeMs: 2 })
  finish(1)
  expect(await checks[0]).toBeNull()
  expect(mtime).toHaveBeenCalledTimes(2)
})

it('falls back to reading on a failed check and refreshes the list for a missing file', async () => {
  mtime.mockRejectedValueOnce(new Error('busy')).mockResolvedValueOnce(null)
  diskChanges.publish([drawing])
  expect(await checks[0]).toEqual({ content: 'external change', mtimeMs: 2 })
  read.mockRejectedValueOnce(new Error('removed'))
  files.mockResolvedValueOnce([other])
  diskChanges.publish([drawing])
  expect(await checks[1]).toBeNull()
  await vi.advanceTimersByTimeAsync(300)
  expect(fileExists(drawing)).toBe(false)
  expect(mtime).toHaveBeenCalledTimes(2)
  expect(read).toHaveBeenCalledTimes(2)
})

it('queries the drawing itself when the whole folder may have changed', async () => {
  diskChanges.publish([''])
  expect(await checks[0]).toBeNull()
  expect(mtime.mock.calls).toEqual([[drawing]])
  expect(read).not.toHaveBeenCalled()
})
