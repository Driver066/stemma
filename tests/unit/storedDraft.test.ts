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

beforeEach(() => {
  savers.length = 0
  write.mockReset()
  vi.stubGlobal('window', { stemma: { drafts: { read: async () => null, write } } })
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
})
