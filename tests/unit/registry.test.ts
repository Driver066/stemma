import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addSaver,
  discardDocumentsUnder,
  flushAllDocuments,
  flushDocumentsUnder,
  moveDocuments,
  registerDocument,
  revealInDocument,
  saveFile,
  statusOf,
  subscribeStatus,
  syncDocuments,
  updateStatus
} from '../../src/renderer/src/editor/registry'
import type { OpenDocument } from '../../src/renderer/src/editor/registry'
import { DocumentSaver } from '../../src/renderer/src/editor/saver'
import type { WriteResult } from '../../src/shared/api'

const cleanups: Array<() => void> = []

function open(path: string, write?: () => Promise<WriteResult>) {
  const writeSpy = vi.fn(write ?? (async () => ({ ok: true, mtimeMs: 2 }) as WriteResult))
  const document: OpenDocument = {
    path,
    saver: new DocumentSaver({
      getContent: () => 'text',
      write: writeSpy,
      mtimeMs: 1,
      delayMs: 1000,
      onStateChange: (saveState) => updateStatus(document, { saveState })
    }),
    syncWithDisk: vi.fn(),
    reveal: vi.fn(),
    runRequest: () => null,
    edit: vi.fn(),
    text: () => 'text',
    setText: vi.fn()
  }
  cleanups.push(registerDocument(document))
  return { document, writeSpy }
}

beforeEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
})

describe('document registry', () => {
  it('reports status by path and notifies subscribers', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeStatus(listener)
    const { document } = open('notes/hw1.md')
    expect(statusOf('notes/hw1.md')).toEqual({ saveState: 'saved', line: 1, column: 1 })
    expect(statusOf('other.md')).toBeUndefined()
    expect(statusOf(null)).toBeUndefined()

    listener.mockClear()
    updateStatus(document, { line: 3, column: 7 })
    expect(statusOf('notes/hw1.md')).toMatchObject({ line: 3, column: 7 })
    expect(listener).toHaveBeenCalledTimes(1)

    // An update that changes nothing keeps the same snapshot and stays quiet.
    const snapshot = statusOf('notes/hw1.md')
    updateStatus(document, { line: 3 })
    expect(statusOf('notes/hw1.md')).toBe(snapshot)
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
  })

  it('saves only the documents inside a folder', async () => {
    const inside = open('notes/hw1.md')
    const outside = open('notes-old/hw1.md')
    inside.document.saver.markChanged()
    outside.document.saver.markChanged()

    expect(await flushDocumentsUnder('notes')).toEqual([])
    expect(inside.writeSpy).toHaveBeenCalledTimes(1)
    expect(outside.writeSpy).not.toHaveBeenCalled()
    outside.document.saver.dispose()
  })

  it('lists the documents that could not be saved', async () => {
    const stuck = open('a.md', async () => ({ ok: false, reason: 'conflict', mtimeMs: 9 }))
    open('b.md')
    stuck.document.saver.markChanged()
    expect(await flushAllDocuments()).toEqual(['a.md'])
    expect(statusOf('a.md')?.saveState).toBe('conflict')
  })

  it('saves one file and says whether it is all on disk, PDF marks too', async () => {
    const stuck = open('a.md', async () => ({ ok: false, reason: 'conflict', mtimeMs: 9 }))
    const fine = open('b.md')
    stuck.document.saver.markChanged()
    fine.document.saver.markChanged()
    expect(await saveFile('b.md')).toBe(true)
    expect(fine.writeSpy).toHaveBeenCalledTimes(1)
    expect(await saveFile('a.md')).toBe(false)

    const stop = addSaver(async () => ['marked.pdf'])
    expect(await saveFile('marked.pdf')).toBe(false)
    expect(await saveFile('other.pdf')).toBe(true)
    stop()
    expect(await saveFile('marked.pdf')).toBe(true)
  })

  it('follows a moved folder', () => {
    const { document } = open('notes/week1/hw1.md')
    const other = open('code/util.py')
    moveDocuments('notes', 'archive/notes')
    expect(document.path).toBe('archive/notes/week1/hw1.md')
    expect(other.document.path).toBe('code/util.py')
    expect(statusOf('archive/notes/week1/hw1.md')).toBeDefined()
    expect(statusOf('notes/week1/hw1.md')).toBeUndefined()
  })

  it('drops unsaved changes of documents that are being deleted', async () => {
    const { document, writeSpy } = open('notes/hw1.md')
    document.saver.markChanged()
    discardDocumentsUnder('notes')
    expect(document.saver.isDirty).toBe(false)
    await document.saver.flush()
    expect(writeSpy).not.toHaveBeenCalled()
  })

  it('passes disk changes on to the affected documents', () => {
    const hw = open('notes/hw1.md')
    const util = open('code/util.py')

    syncDocuments(['notes/hw1.md', 'unrelated.md'])
    expect(hw.document.syncWithDisk).toHaveBeenCalledTimes(1)
    expect(util.document.syncWithDisk).not.toHaveBeenCalled()

    // A change reported for a folder, and "anything may have changed".
    syncDocuments(['code'])
    expect(util.document.syncWithDisk).toHaveBeenCalledTimes(1)
    syncDocuments([''])
    expect(hw.document.syncWithDisk).toHaveBeenCalledTimes(2)
    expect(util.document.syncWithDisk).toHaveBeenCalledTimes(2)
  })

  it('goes to a place in an open document, or as soon as the document opens', () => {
    const hw = open('notes/hw1.md')
    revealInDocument('notes/hw1.md', { line: 3, column: 2, length: 4 })
    expect(hw.document.reveal).toHaveBeenCalledWith({ line: 3, column: 2, length: 4 })

    // Asked for before the file has finished opening.
    revealInDocument('notes/hw2.md', { line: 7 })
    const later = open('notes/hw2.md')
    expect(later.document.reveal).toHaveBeenCalledWith({ line: 7 })
    // Only once: opening the same file again later starts at the top.
    for (const cleanup of cleanups.splice(0)) cleanup()
    expect(open('notes/hw2.md').document.reveal).not.toHaveBeenCalled()
  })
})
