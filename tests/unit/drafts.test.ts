import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ dialog: { showSaveDialog: vi.fn() } }))

import { dialog } from 'electron'
import { DraftStore, saveDraftAs } from '../../src/main/drafts'
import { codeDraftFile, codeDraftIsEmpty, emptyCodeDraft, parseCodeDraft } from '../../src/shared/codeDraft'
import { DRAFT_IDS, DRAFT_ORDER, draftDigit, isDraftId, MARKDOWN_DRAFT_PATH } from '../../src/shared/drafts'
import { qualifyLocalLinks, rewriteLinks } from '../../src/shared/links'
import { newCell, parseNotebook } from '../../src/shared/notebook'

let temp: string

beforeEach(async () => {
  temp = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-drafts-'))
})

afterEach(async () => {
  await fs.rm(temp, { recursive: true, force: true })
})

describe('the drafts', () => {
  it('keep their keys whichever drafts the bar has', () => {
    expect(draftDigit('plot')).toBe(1)
    expect(draftDigit('code')).toBe(4)
    expect(draftDigit('markdown')).toBe(5)
    for (const id of DRAFT_IDS) expect(DRAFT_ORDER).toContain(id)
    expect(isDraftId('chemistry')).toBe(true)
    expect(isDraftId('../settings')).toBe(false)
  })
})

describe('the Markdown draft', () => {
  it('takes links from a note as if it were at the top of the folder, and gives them back', () => {
    const files = ['notes/hw1.md', 'notes/pictures/block.png', 'README.md']
    const move = { before: files, after: files, moved: (file: string) => file }
    const text = '![](pictures/block.png) and [[README]]'
    const inDraft = rewriteLinks(text, 'notes/hw1.md', MARKDOWN_DRAFT_PATH, move)
    expect(inDraft).toBe('![](notes/pictures/block.png) and [[README]]')
    expect(rewriteLinks(inDraft!, MARKDOWN_DRAFT_PATH, 'notes/hw1.md', move)).toBe(text)
  })

  it('names the note in links to its own places, so that they lead there from the draft', () => {
    const files = ['notes/hw 1.md', 'README.md']
    const move = { before: files, after: files, moved: (file: string) => file }
    const named = qualifyLocalLinks('See [[#Definitions]], [[#Units|units]], [above](#problem-1) and `[[#code]]`.', 'notes/hw 1.md', files)
    expect(named).toBe('See [[hw 1#Definitions]], [[hw 1#Units|units]], [above](hw%201.md#problem-1) and `[[#code]]`.')
    expect(rewriteLinks(named, 'notes/hw 1.md', MARKDOWN_DRAFT_PATH, move)).toBe(
      'See [[hw 1#Definitions]], [[hw 1#Units|units]], [above](notes/hw%201.md#problem-1) and `[[#code]]`.'
    )
  })
})

describe('the store of drafts', () => {
  it('keeps a draft until it is emptied', async () => {
    const store = new DraftStore(path.join(temp, 'drafts'))
    expect(await store.read('code')).toBeNull()
    await store.write('code', '{"code":"print(1)"}')
    expect(await store.read('code')).toBe('{"code":"print(1)"}')
    // A new store, as after a restart, finds it.
    expect(await new DraftStore(path.join(temp, 'drafts')).read('code')).toBe('{"code":"print(1)"}')
    await store.write('code', '')
    expect(await store.read('code')).toBeNull()
    expect(await fs.readdir(path.join(temp, 'drafts'))).toEqual([])
  })

  it('takes only the drafts it knows', async () => {
    const store = new DraftStore(path.join(temp, 'drafts'))
    await expect(store.write('../escape', 'x')).rejects.toThrow()
    await expect(store.read('settings')).rejects.toThrow()
  })
})

describe('saving a draft as a file', () => {
  it('writes where the user chose, and says whether that is in the folder', async () => {
    const target = path.join(temp, 'notes', 'Plot.md')
    await fs.mkdir(path.dirname(target))
    vi.mocked(dialog.showSaveDialog).mockResolvedValueOnce({ canceled: false, filePath: target })
    const saved = await saveDraftAs({ owner: null, root: temp, title: 'Save', name: 'Plot.md', content: '```plot\ny = x\n```\n' })
    expect(saved).toEqual({ path: target, inWorkspace: 'notes/Plot.md' })
    expect(await fs.readFile(target, 'utf8')).toBe('```plot\ny = x\n```\n')
    const options = vi.mocked(dialog.showSaveDialog).mock.calls[0][0] as Electron.SaveDialogOptions
    expect(options.defaultPath).toBe(path.join(temp, 'Plot.md'))
    expect(options.filters).toEqual([{ name: 'MD', extensions: ['md'] }])
  })

  it('offers a name, never a path, and writes bytes as they are', async () => {
    const target = path.join(temp, 'out.ket')
    vi.mocked(dialog.showSaveDialog).mockResolvedValueOnce({ canceled: false, filePath: target })
    await saveDraftAs({ owner: null, root: temp, title: 'Save', name: '../../x/y.ket', content: new Uint8Array([1, 2, 3]) })
    const options = vi.mocked(dialog.showSaveDialog).mock.calls.at(-1)![0] as Electron.SaveDialogOptions
    expect(path.dirname(options.defaultPath!)).toBe(temp)
    expect([...(await fs.readFile(target))]).toEqual([1, 2, 3])
  })

  it('does nothing when cancelled', async () => {
    vi.mocked(dialog.showSaveDialog).mockResolvedValueOnce({ canceled: true, filePath: '' })
    expect(await saveDraftAs({ owner: null, root: temp, title: 'Save', name: 'a.md', content: 'a' })).toBeNull()
  })
})

describe('the code draft', () => {
  const names = { notebook: 'Notebook draft', code: 'Code draft' }

  it('is empty with no code and only empty cells', () => {
    const state = emptyCodeDraft()
    expect(codeDraftIsEmpty(state)).toBe(true)
    expect(codeDraftIsEmpty({ ...state, code: 'x = 1' })).toBe(false)
    expect(codeDraftIsEmpty({ ...state, cells: [{ ...newCell('code'), outputs: [{ output_type: 'stream', name: 'stdout', text: '1' }] }] })).toBe(false)
  })

  it('is read back as kept, and as empty where it cannot be', () => {
    const cell = { ...newCell('code', 'x = 6 * 7'), execution_count: 1 }
    const kept = parseCodeDraft(JSON.stringify({ mode: 'code', language: 'cpp', code: 'int main() {}', cells: [cell] }))
    expect(kept.mode).toBe('code')
    expect(kept.language).toBe('cpp')
    expect(kept.code).toBe('int main() {}')
    expect(kept.cells[0].source).toBe('x = 6 * 7')
    const odd = parseCodeDraft(JSON.stringify({ mode: 'other', language: 'rust', cells: [null, 3] }))
    expect(odd.mode).toBe('notebook')
    expect(odd.language).toBe('python')
    expect(odd.cells).toHaveLength(1)
  })

  it('saves the side showing: the cells as a notebook, or the code as a file of its language', () => {
    const cells = [newCell('code', 'print(42)')]
    const notebook = codeDraftFile({ ...emptyCodeDraft(), cells }, names)
    expect(notebook.name).toBe('Notebook draft.ipynb')
    expect(parseNotebook(notebook.content).cells[0].source).toBe('print(42)')
    const program = codeDraftFile({ ...emptyCodeDraft('code', 'c'), code: 'int main(void) { return 0; }', cells }, names)
    expect(program).toEqual({ name: 'Code draft.c', content: 'int main(void) { return 0; }\n' })
    // Only the other side has something: that is what is saved.
    expect(codeDraftFile({ ...emptyCodeDraft('notebook', 'python'), code: 'print(1)' }, names).name).toBe('Code draft.py')
  })
})
