import { EditorState, Transaction } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { toggleBlockComment } from '@codemirror/commands'
import { commentChange } from '../../src/renderer/src/editor/editorKeymap'
import { mirrored } from '../../src/renderer/src/editor/docSync'
import { languageSupport } from '../../src/renderer/src/editor/languages'
import { EditTrail } from '../../src/renderer/src/navigation/editTrail'
import { HISTORY_LIMIT } from '../../src/renderer/src/navigation/history'

function append(state: EditorState, from: number, insert: string, userEvent = 'input.type') {
  return state.update({ changes: { from, insert }, selection: { anchor: from + insert.length }, userEvent })
}

describe('the edit trail of a window', () => {
  it('keeps the final cursor in a paragraph, across wrapped lines and edits before it', async () => {
    const trail = new EditTrail()
    const state = EditorState.create({ doc: 'a\n\nb\nc', extensions: await languageSupport('markdown') })
    const first = append(state, 4, '1')
    trail.track('n.md', 'markdown', first)
    const second = append(first.state, 7, '2')
    trail.track('n.md', 'markdown', second)
    const third = append(second.state, 1, '34', 'input.paste')
    trail.track('n.md', 'markdown', third)
    expect(trail.previous('pdf')).toMatchObject({ path: 'n.md', head: 3 })
    expect(trail.previous('n.md', 3)).toMatchObject({ path: 'n.md', head: 10 })
    expect(trail.previous('n.md', 10)).toBeNull()
    expect(trail.previous('pdf')?.head).toBe(3)
  })

  it('does not count scrolling, selection, disk reloads, mirrors or formatting on save', () => {
    const trail = new EditTrail()
    const state = EditorState.create({ doc: 'old' })
    const input = append(state, 3, 'x')
    trail.track('n.md', 'markdown', input)
    const selection = input.state.update({ selection: { anchor: 0 }, userEvent: 'select.search', scrollIntoView: true })
    trail.track('n.md', 'markdown', selection)
    const disk = selection.state.update({ changes: { from: 0, insert: '!' }, annotations: Transaction.addToHistory.of(false) })
    trail.track('n.md', 'markdown', disk)
    trail.track('n.md', 'markdown', selection.state.update({ changes: disk.changes, annotations: mirrored.of(true) }))
    trail.track('x.py', 'python', append(state, 0, ' ', 'format.save'))
    expect(trail.previous(null)).toEqual({ path: 'n.md', head: 5 })
    expect(trail.previous('n.md', 5)).toBeNull()
  })

  it('records a task toggle at the checkbox without losing the last typed paragraph', async () => {
    const trail = new EditTrail()
    const state = EditorState.create({ doc: 'Text\n\n- [ ] Task', extensions: await languageSupport('markdown') })
    const input = append(state, 4, '!')
    trail.track('n.md', 'markdown', input)
    const at = input.newDoc.toString().indexOf('[ ]') + 1
    const toggle = input.state.update({ changes: { from: at, to: at + 1, insert: 'x' }, userEvent: 'input' })
    expect(toggle.newSelection.main.head).toBe(5)
    trail.track('n.md', 'markdown', toggle)
    expect(trail.previous(null)?.head).toBe(at)
    expect(trail.previous('n.md', at)?.head).toBe(5)
  })

  it('tracks block comments at the resulting selection', async () => {
    const trail = new EditTrail()
    const state = EditorState.create({ doc: 'int n;', selection: { anchor: 0, head: 5 }, extensions: await languageSupport('cpp') })
    const tr = state.update(commentChange(state, toggleBlockComment)!)
    expect(tr.newDoc.toString()).toContain('/* int n */')
    trail.track('n.cpp', 'cpp', tr)
    expect(trail.previous(null)?.head).toBe(tr.newSelection.main.head)
  })

  it('records deletions, table and formula insertions and separate notebook cells', () => {
    const trail = new EditTrail()
    const state = EditorState.create({ doc: 'xyz' })
    trail.track('n.md', 'markdown', append(state, 0, '| a |\n|---|', 'input.format'))
    trail.track('n.ipynb', 'markdown', append(state, 0, '$x$', 'input.snippet'), 'alpha')
    trail.track('n.ipynb', 'python', state.update({ changes: { from: 0, to: 2 }, userEvent: 'delete.backward' }), 'beta')
    expect(trail.previous(null)).toMatchObject({ cellId: 'beta', head: 0 })
    expect(trail.previous('n.ipynb', 0)).toMatchObject({ cellId: 'alpha', head: 3 })
    expect(trail.previous('n.ipynb', 3)?.path).toBe('n.md')
    trail.forget('n.ipynb', new Set(['alpha']))
    expect(trail.previous('another.md')?.cellId).toBe('alpha')
  })

  it('follows renames and folder moves, drops removed files and isolates windows', () => {
    const trail = new EditTrail()
    const input = append(EditorState.create(), 0, 'x')
    trail.track('a.py', 'python', input)
    trail.track('B/n.md', 'markdown', input)
    trail.movePath('B', 'A/B')
    trail.movePath('A/B/n.md', 'A/B/name.md')
    expect(trail.previous(null)?.path).toBe('A/B/name.md')
    trail.forget('A')
    expect(trail.previous(null)?.path).toBe('a.py')
    expect(new EditTrail().previous(null)).toBeNull()
    trail.clear()
    expect(trail.previous(null)).toBeNull()
  })

  it('bounds the list, with a new edit restarting traversal', () => {
    const trail = new EditTrail()
    const input = append(EditorState.create(), 0, 'x')
    for (let i = 0; i <= HISTORY_LIMIT; i++) trail.track(String(i), 'text', input)
    for (let i = HISTORY_LIMIT; i > 0; i--) expect(trail.previous(String(i + 1))?.path).toBe(String(i))
    expect(trail.previous('1')).toBeNull()
    trail.track('new', 'text', input)
    expect(trail.previous('1')?.path).toBe('new')
  })
})
