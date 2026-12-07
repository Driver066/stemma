import { beforeEach, describe, expect, it, vi } from 'vitest'

const savers: Array<() => Promise<string[]>> = []
vi.mock('../../src/renderer/src/editor/registry', () => ({
  addSaver: (saver: () => Promise<string[]>) => {
    savers.push(saver)
    return () => undefined
  }
}))
vi.mock('../../src/renderer/src/i18n', () => ({ t: (key: string) => key }))

const write = vi.fn<(id: string, text: string) => Promise<void>>()
/** What the main process tells this window about drafts that other windows keep. */
let fromOtherWindow: (id: string, text: string) => void = () => undefined

beforeEach(() => {
  savers.length = 0
  write.mockReset()
  vi.stubGlobal('window', {
    stemma: {
      drafts: {
        read: async () => null,
        write,
        onChange: (listener: (id: string, text: string) => void) => {
          fromOtherWindow = listener
          return () => undefined
        }
      }
    }
  })
})

async function draft() {
  const { storedDraft } = await import('../../src/renderer/src/drafts/storedDraft')
  const stored = storedDraft<string>('chemistry', {
    empty: '',
    isEmpty: (text) => text === '',
    parse: (text) => text,
    serialize: (text) => text,
    toFile: (text) => ({ name: 'x.ket', content: text })
  })
  await stored.ready()
  return stored
}

describe('stored drafts', () => {
  it('tries a failed write again on the next flush, and names the draft as unsaved until it is written', async () => {
    const stored = await draft()
    write.mockRejectedValueOnce(new Error('disk full'))
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    stored.set('N')
    // The flush on close writes, fails, and says so.
    expect(await savers[0]()).toEqual(['drafts.title: drafts.chemistry'])
    // Once the disk takes it, it is saved.
    expect(await savers[0]()).toEqual([])
    expect(write).toHaveBeenLastCalledWith('chemistry', 'N')
    quiet.mockRestore()
  })

  it('writes nothing more when what was set is on disk', async () => {
    const stored = await draft()
    write.mockResolvedValue(undefined)
    stored.set('O')
    await stored.flush()
    await stored.flush()
    expect(write).toHaveBeenCalledTimes(1)
    expect(await savers[0]()).toEqual([])
  })
  it('takes what the page was about to set before writing on close and before saving as a file', async () => {
    const stored = await draft()
    write.mockResolvedValue(undefined)
    let drawn = 'C'
    stored.catchUpWith(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
      stored.set(drawn)
    })
    expect(await stored.toFile()).toEqual({ name: 'x.ket', content: 'C' })
    drawn = 'CC'
    expect(await savers[0]()).toEqual([])
    expect(write).toHaveBeenLastCalledWith('chemistry', 'CC')
  })

  it('names the draft as unsaved when the page could not give its last change', async () => {
    await draft().then((stored) => stored.catchUpWith(() => Promise.reject(new Error('no structure'))))
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await savers[0]()).toEqual(['drafts.title: drafts.chemistry'])
    quiet.mockRestore()
  })

  it('takes what another window keeps, unless it has a change of its own to write', async () => {
    const stored = await draft()
    write.mockResolvedValue(undefined)
    const seen = vi.fn()
    stored.subscribe(seen)
    fromOtherWindow('code', 'not this one')
    expect(stored.get()).toBe('')
    fromOtherWindow('chemistry', 'CCO')
    expect(stored.get()).toBe('CCO')
    expect(seen).toHaveBeenCalledTimes(1)
    // Nothing is written back.
    await stored.flush()
    expect(write).not.toHaveBeenCalled()

    // A change of this window's own, not yet written, wins.
    stored.set('CCN')
    fromOtherWindow('chemistry', 'C')
    expect(stored.get()).toBe('CCN')
    await stored.flush()
    expect(write).toHaveBeenLastCalledWith('chemistry', 'CCN')
    // Emptied in another window: empty here too.
    fromOtherWindow('chemistry', '')
    expect(stored.get()).toBe('')
  })
})
