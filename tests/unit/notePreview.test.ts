import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { previewRange } from '../../src/shared/notePreview'
import { showOnly, shownRange } from '../../src/renderer/src/editor/previewEditor'

const note = '---\ntags: x\n---\n# Newton\n\nIntro\n\n## Third law\n\nEvery action $F$. ^act\n\n## Other\n\nNot shown\n'

const shown = (range: { from: number; to: number } | null): string | null =>
  range === null ? null : note.slice(range.from, range.to)

describe('previewRange', () => {
  it('shows the whole note without its front matter', () => {
    expect(shown(previewRange(note, null))).toBe('# Newton\n\nIntro\n\n## Third law\n\nEvery action $F$. ^act\n\n## Other\n\nNot shown')
  })

  it('shows a section up to the next heading of its level', () => {
    expect(shown(previewRange(note, 'Third law'))).toBe('## Third law\n\nEvery action $F$. ^act')
    expect(shown(previewRange(note, 'Newton#Other'))).toBe('## Other\n\nNot shown')
    expect(shown(previewRange(note, 'Newton'))).toBe(shown(previewRange(note, null)))
  })

  it('previews an anchor from the following content to the next anchor or section', () => {
    const text = '---\ntitle: Guide\n---\n<a id="start"></a>\n\nIntro\n\nMore\n<a name="trial"></a>\n## H8\nTry it\n### Step\n1\n## Next'
    const intro = previewRange(text, 'start')!
    const trial = previewRange(text, 'trial')!
    expect(text.slice(intro.from, intro.to)).toBe('Intro\n\nMore')
    expect(text.slice(trial.from, trial.to)).toBe('## H8\nTry it\n### Step\n1')
  })

  it('shows a block by its id', () => {
    expect(shown(previewRange(note, '^act'))).toBe('Every action $F$. ^act')
  })

  it('finds nothing for a heading the note does not have', () => {
    expect(previewRange(note, 'Missing')).toBeNull()
  })

  it('shows an empty note as an empty range', () => {
    expect(previewRange('', null)).toEqual({ from: 0, to: 0 })
  })
})

describe('showOnly', () => {
  const text = 'before\n## Part\nbody\nafter\n'
  const range = { from: 7, to: 19 }
  const state = (): EditorState =>
    EditorState.create({ doc: text, selection: { anchor: 7 }, extensions: showOnly(range) })

  it('lets the shown part be edited, even at its ends', () => {
    let current = state().update({ changes: { from: 19, insert: '!' } }).state
    current = current.update({ changes: { from: 7, insert: '>' } }).state
    expect(current.doc.toString()).toBe('before\n>## Part\nbody!\nafter\n')
    const { from, to } = current.field(shownRange).range
    expect(current.sliceDoc(from, to)).toBe('>## Part\nbody!')
  })

  it('keeps the rest of the note as it is', () => {
    const current = state().update({ changes: [{ from: 0, to: 6, insert: 'x' }, { from: 20, to: 25, insert: 'y' }] }).state
    expect(current.doc.toString()).toBe(text)
    const all = state().update({ changes: { from: 0, to: text.length, insert: 'gone' } }).state
    expect(all.doc.toString()).toContain('before\n')
    expect(all.doc.toString()).toContain('after\n')
  })

  it('keeps the cursor in the shown part', () => {
    const current = state().update({ selection: EditorSelection.single(0, text.length) }).state
    expect(current.selection.main.from).toBe(7)
    expect(current.selection.main.to).toBe(19)
  })
})
