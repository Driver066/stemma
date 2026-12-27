import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DocumentSaver } from '../../src/renderer/src/editor/saver'
import type { SaveState } from '../../src/renderer/src/editor/saver'
import type { WriteResult } from '../../src/shared/api'

function setup(write: (content: string, expected: number | undefined) => Promise<WriteResult>) {
  const doc = { text: 'initial' }
  const states: SaveState[] = []
  const writeSpy = vi.fn(write)
  const saver = new DocumentSaver({
    getContent: () => doc.text,
    write: writeSpy,
    mtimeMs: 100,
    delayMs: 1000,
    onStateChange: (state) => states.push(state)
  })
  const edit = (text: string): void => {
    doc.text = text
    saver.markChanged()
  }
  return { saver, states, writeSpy, edit }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('DocumentSaver', () => {
  it('saves once, shortly after the last edit', async () => {
    const { saver, writeSpy, edit } = setup(async () => ({ ok: true, mtimeMs: 200 }))

    edit('a')
    await vi.advanceTimersByTimeAsync(600)
    edit('ab')
    await vi.advanceTimersByTimeAsync(600)
    expect(writeSpy).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(400)
    expect(writeSpy).toHaveBeenCalledTimes(1)
    expect(writeSpy).toHaveBeenCalledWith('ab', 100)
    expect(saver.isDirty).toBe(false)
    expect(saver.currentState).toBe('saved')
  })

  it('passes the modification time of the previous save to the next one', async () => {
    const { saver, writeSpy, edit } = setup(async () => ({ ok: true, mtimeMs: 200 }))

    edit('a')
    await saver.flush()
    edit('b')
    await saver.flush()

    expect(writeSpy).toHaveBeenNthCalledWith(1, 'a', 100)
    expect(writeSpy).toHaveBeenNthCalledWith(2, 'b', 200)
  })

  it('does not write when nothing changed', async () => {
    const { saver, writeSpy } = setup(async () => ({ ok: true, mtimeMs: 200 }))
    await saver.flush()
    expect(writeSpy).not.toHaveBeenCalled()
  })

  it('saves again when an edit lands while a save is in flight', async () => {
    let release: (result: WriteResult) => void = () => undefined
    const { saver, writeSpy, edit } = setup(
      () => new Promise<WriteResult>((resolve) => (release = resolve))
    )

    edit('first')
    const firstSave = saver.flush()
    await vi.advanceTimersByTimeAsync(0)
    edit('second')
    release({ ok: true, mtimeMs: 200 })
    await firstSave

    expect(saver.isDirty).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    release({ ok: true, mtimeMs: 300 })
    await vi.advanceTimersByTimeAsync(0)

    expect(writeSpy).toHaveBeenLastCalledWith('second', 200)
    expect(saver.isDirty).toBe(false)
  })

  it('stops saving on a conflict until it is resolved', async () => {
    const { saver, writeSpy, states, edit } = setup(async () => ({
      ok: false,
      reason: 'conflict',
      mtimeMs: 999
    }))

    edit('mine')
    await saver.flush()
    expect(states.at(-1)).toBe('conflict')

    edit('mine, continued')
    await vi.advanceTimersByTimeAsync(5000)
    expect(writeSpy).toHaveBeenCalledTimes(1)
    expect(saver.currentState).toBe('conflict')
  })

  it('overwrites only the external version the user reviewed', async () => {
    const results: WriteResult[] = [
      { ok: false, reason: 'conflict', mtimeMs: 999 },
      { ok: true, mtimeMs: 1000 }
    ]
    const { saver, writeSpy, edit } = setup(async () => results.shift()!)

    edit('mine')
    await saver.flush()
    await saver.overwrite(999)

    expect(writeSpy).toHaveBeenLastCalledWith('mine', 999)
    expect(saver.currentState).toBe('saved')
    expect(saver.isDirty).toBe(false)
  })

  it('keeps the conflict actionable when a reviewed overwrite fails', async () => {
    let attempt = 0
    const { saver, edit } = setup(async () => {
      attempt++
      if (attempt === 1) return { ok: false, reason: 'conflict', mtimeMs: 999 }
      if (attempt === 2) throw new Error('disk full')
      return { ok: true, mtimeMs: 1001 }
    })
    edit('new draft')
    await saver.flush()
    await expect(saver.overwrite(999)).rejects.toThrow('disk full')
    expect(saver.currentState).toBe('conflict')
    expect(saver.isDirty).toBe(true)
    await saver.overwrite(999)
    expect(saver.currentState).toBe('saved')
  })

  it('is clean after a reload from disk and saves against the new time', async () => {
    const results: WriteResult[] = [
      { ok: false, reason: 'conflict', mtimeMs: 999 },
      { ok: true, mtimeMs: 1001 }
    ]
    const { saver, writeSpy, edit } = setup(async () => results.shift()!)

    edit('mine')
    await saver.flush()
    edit('content from disk') // the editor replacing its text counts as an edit
    saver.reloaded(999)
    expect(saver.isDirty).toBe(false)
    expect(saver.currentState).toBe('saved')

    edit('new edit')
    await saver.flush()
    expect(writeSpy).toHaveBeenLastCalledWith('new edit', 999)
  })

  it('reports a failed write and retries on the next flush', async () => {
    let fail = true
    const { saver, states, edit } = setup(async () => {
      if (fail) throw new Error('disk full')
      return { ok: true, mtimeMs: 200 }
    })

    edit('a')
    await saver.flush()
    expect(states.at(-1)).toBe('error')
    expect(saver.isDirty).toBe(true)

    fail = false
    await saver.flush()
    expect(saver.currentState).toBe('saved')
  })

  it('does not save while paused, and catches up when resumed', async () => {
    const { saver, writeSpy, edit } = setup(async () => ({ ok: true, mtimeMs: 200 }))

    edit('a')
    await saver.pause()
    await vi.advanceTimersByTimeAsync(5000)
    await saver.flush()
    edit('ab')
    await vi.advanceTimersByTimeAsync(5000)
    expect(writeSpy).not.toHaveBeenCalled()
    expect(saver.isDirty).toBe(true)

    saver.resume()
    await vi.advanceTimersByTimeAsync(1000)
    expect(writeSpy).toHaveBeenCalledTimes(1)
    expect(writeSpy).toHaveBeenCalledWith('ab', 100)
  })

  it('waits for a save that is under way before reporting that it is paused', async () => {
    let finish: (result: WriteResult) => void = () => undefined
    const { saver, edit } = setup(() => new Promise((resolve) => (finish = resolve)))

    edit('a')
    const flushing = saver.flush()
    await vi.advanceTimersByTimeAsync(0) // let the save start
    let paused = false
    const pausing = saver.pause().then(() => (paused = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(paused).toBe(false)

    finish({ ok: true, mtimeMs: 200 })
    await Promise.all([flushing, pausing])
    expect(paused).toBe(true)
  })

  it('gives up unsaved changes when discarded', async () => {
    const { saver, writeSpy, edit } = setup(async () => ({ ok: true, mtimeMs: 200 }))
    edit('a')
    saver.discard()
    await vi.advanceTimersByTimeAsync(5000)
    await saver.flush()
    expect(writeSpy).not.toHaveBeenCalled()
    expect(saver.currentState).toBe('saved')
  })
})

describe('DocumentSaver with saving by itself off', () => {
  it('keeps edits unsaved until flushed, and saves them soon once it is turned on', async () => {
    let auto = false
    const writeSpy = vi.fn(async () => ({ ok: true as const, mtimeMs: 200 }))
    const saver = new DocumentSaver({
      getContent: () => 'edited',
      write: writeSpy,
      mtimeMs: 100,
      delayMs: 1000,
      autoSave: () => auto,
      onStateChange: () => undefined
    })

    saver.markChanged()
    await vi.advanceTimersByTimeAsync(5000)
    expect(writeSpy).not.toHaveBeenCalled()
    expect(saver.currentState).toBe('dirty')

    auto = true
    saver.autoSaveChanged()
    await vi.advanceTimersByTimeAsync(1000)
    expect(writeSpy).toHaveBeenCalledTimes(1)
    expect(saver.currentState).toBe('saved')
  })

  it('saves on flush, as Save does', async () => {
    const writeSpy = vi.fn(async () => ({ ok: true as const, mtimeMs: 200 }))
    const saver = new DocumentSaver({
      getContent: () => 'edited',
      write: writeSpy,
      mtimeMs: 100,
      delayMs: 1000,
      autoSave: () => false,
      onStateChange: () => undefined
    })
    saver.markChanged()
    await saver.flush()
    expect(writeSpy).toHaveBeenCalledWith('edited', 100)
    expect(saver.isDirty).toBe(false)
  })
})
