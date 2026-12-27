import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addSaver, saveFile } from '../../src/renderer/src/editor/registry'
import { ViewerAutosave } from '../../src/renderer/src/editor/viewerAutosave'

vi.mock('../../src/renderer/src/settings', () => ({ getSettings: () => ({}) }))
const confirmTrash = vi.fn<() => Promise<{ token: string; save: boolean } | null>>()
const trash = vi.fn<() => Promise<{ trashed: string[] }>>()
vi.stubGlobal('window', { stemma: { locale: 'en', onLocaleChange: vi.fn(), onFilesChanged: vi.fn(), fs: { confirmTrash, trash } } })
const { trashPaths } = await import('../../src/renderer/src/fileOps')

const cleanups: (() => void)[] = []

function viewer(path: string, conflict = false) {
  const write = vi.fn(async () => {
    autosave.cancel()
    return conflict ? [path] : []
  })
  const autosave = new ViewerAutosave(800, async () => { await write() })
  cleanups.push(addSaver(write, {
    path: () => path,
    autosave,
    settled: async () => {},
    revision: () => autosave.pending || conflict ? autosave.editCount : undefined
  }))
  if (!conflict) autosave.changed()
  return { autosave, write }
}

beforeEach(() => {
  vi.useFakeTimers()
  confirmTrash.mockReset()
  trash.mockReset()
})

afterEach(() => {
  for (const stop of cleanups.splice(0)) stop()
  vi.useRealTimers()
})

describe('moving unsaved viewers to the Trash', () => {
  it('suspends autosave through confirmation and resumes a pending edit on cancel', async () => {
    const pdf = viewer('slides.pdf')
    let savedWhileAsking: boolean | undefined
    confirmTrash.mockImplementation(async () => {
      await vi.advanceTimersByTimeAsync(2000)
      savedWhileAsking = await saveFile('slides.pdf')
      return null
    })
    await trashPaths(['slides.pdf'])
    expect(savedWhileAsking).toBe(false)
    expect(confirmTrash).toHaveBeenCalledWith(['slides.pdf'], ['slides.pdf'])
    expect(trash).not.toHaveBeenCalled()
    expect(pdf.write).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(800)
    expect(pdf.write).toHaveBeenCalledOnce()
  })

  it('saves just the selected files, stops at a conflict, then permits explicit discard without retrying', async () => {
    const structure = viewer('lab/caffeine.ket')
    const drawing = viewer('lab/plan.excalidraw', true)
    const other = viewer('lab-old/notes.pdf')
    const draft = vi.fn(async () => [])
    cleanups.push(addSaver(draft))
    confirmTrash.mockResolvedValueOnce({ token: 'save', save: true })
    await trashPaths(['lab'])
    expect(confirmTrash).toHaveBeenCalledWith(['lab'], ['lab/caffeine.ket', 'lab/plan.excalidraw'])
    expect(trash).not.toHaveBeenCalled()
    expect(structure.write).toHaveBeenCalledOnce()
    expect(drawing.write).toHaveBeenCalledOnce()
    confirmTrash.mockResolvedValueOnce({ token: 'discard', save: false })
    trash.mockResolvedValue({ trashed: ['lab'] })
    await trashPaths(['lab'])
    expect(confirmTrash).toHaveBeenLastCalledWith(['lab'], ['lab/plan.excalidraw'])
    expect(trash).toHaveBeenCalledWith('discard')
    expect(drawing.write).toHaveBeenCalledOnce()
    expect(other.write).not.toHaveBeenCalled()
    expect(draft).not.toHaveBeenCalled()
  })

  it('resumes only the edits whose files could not be moved after discard', async () => {
    const drawing = viewer('a.excalidraw')
    const pdf = viewer('b.pdf')
    confirmTrash.mockResolvedValue({ token: 'discard', save: false })
    trash.mockResolvedValue({ trashed: ['a.excalidraw'] })
    await trashPaths(['a.excalidraw', 'b.pdf'])
    expect(pdf.write).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2000)
    expect(drawing.write).not.toHaveBeenCalled()
    expect(pdf.write).toHaveBeenCalledOnce()
  })

  it('does not discard edits that arrived after the question was shown', async () => {
    const structure = viewer('ring.ket')
    confirmTrash.mockImplementation(async () => {
      structure.autosave.changed()
      return { token: 'stale', save: false }
    })
    await trashPaths(['ring.ket'])
    expect(trash).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(800)
    expect(structure.write).toHaveBeenCalledOnce()
  })
})
