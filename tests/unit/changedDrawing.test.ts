import { describe, expect, it, vi } from 'vitest'
import { changedDrawing } from '../../src/renderer/src/drawing/changedDrawing'

describe('a drawing changed on disk', () => {
  const path = 'sketch.excalidraw'
  const file = { content: 'new', mtimeMs: 2 }

  it('skips a saved version and still reads after an inconclusive check', async () => {
    const fs = { mtime: vi.fn(async (): Promise<number | null> => 1), read: vi.fn(async () => file) }
    expect(await changedDrawing(fs, path, 1, () => true)).toBeNull()
    expect(fs.read).not.toHaveBeenCalled()
    fs.mtime.mockRejectedValueOnce(new Error('busy')).mockResolvedValueOnce(null).mockResolvedValueOnce(2)
    for (let i = 0; i < 3; i++) expect(await changedDrawing(fs, path, 1, () => true)).toEqual(file)
    expect(fs.read).toHaveBeenCalledTimes(3)
  })

  it('drops obsolete checks and reads, including a file restored to its original version', async () => {
    let current = true
    const fs = { mtime: vi.fn(async () => 2), read: vi.fn(async () => file) }
    const pending = changedDrawing(fs, path, 1, () => current)
    current = false
    expect(await pending).toBeNull()
    expect(fs.read).not.toHaveBeenCalled()
    current = true
    fs.read.mockImplementationOnce(async () => {
      current = false
      return file
    })
    expect(await changedDrawing(fs, path, 1, () => current)).toBeNull()
    expect(await changedDrawing(fs, path, 2, () => true)).toBeNull()
    fs.mtime.mockResolvedValueOnce(3)
    expect(await changedDrawing(fs, path, 2, () => true)).toBeNull()
  })
})
