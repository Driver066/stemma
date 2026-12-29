import { parser as cpp } from '@lezer/cpp'
import { parser as python } from '@lezer/python'
import { expect, it, vi } from 'vitest'
import { optionalRenameTarget, planRename, renameEdits, renamePath, withFileRename } from '../../src/shared/symbolRename'
import { applySymbolRename, renameCollision } from '../../src/renderer/src/search/replaceInFiles'

function edit(line: number, column: number) {
  return { range: { start: { line, character: column }, end: { line, character: column + 3 } }, newText: 'total' }
}

it('limits a rename to source files in the current workspace', () => {
  expect(renamePath('file:///c%3A/Work/a%20b.java', 'C:\\work')).toBe('a b.java')
  expect(renamePath('file:///home/dir/ok.py', '/home/dir')).toBe('ok.py')
  for (const name of ['../dir.py', '%2e%2e/v.cpp', 'a%5Cb.java', '.hidden.py', 'note.md', 'a.cpp#x']) {
    expect(renamePath('file:///home/dir/' + name, '/home/dir')).toBeNull()
  }
  expect(renamePath('file:///home/Dir/a.py', '/home/dir')).toBeNull()
  expect(renameEdits({ documentChanges: [{ kind: 'rename' }] }, '/home/dir')).toBeNull()
})
it('checks each UTF-16 range, rejects overlaps and keeps disk line endings', () => {
  const text = 'sum()\r\n"😀" + sum()'
  expect(planRename('a.cpp', text, [edit(1, 7), edit(0, 0)], 'sum', 'total')?.after).toBe('total()\r\n"😀" + total()')
  expect(planRename('a.cpp', text, [edit(1, 6)], 'sum', 'total')).toBeNull()
  expect(planRename('a.cpp', text, [edit(0, 0), edit(0, 0)], 'sum', 'total')).toBeNull()
  expect(planRename('a.cpp', text, [edit(0, 0)], 'sum', 'other')).toBeNull()
})
it('rejects stale previews before writing and rolls back when a later file fails', async () => {
  const files = new Map([['a.py', 'sum()'], ['b.py', 'other()']])
  const write = vi.fn(async (path: string, value: string) => {
    if (path === 'b.py') return { ok: false }
    files.set(path, value)
    return { ok: true }
  })
  vi.stubGlobal('window', { stemma: { fs: { read: async (path: string) => ({ content: files.get(path), mtimeMs: 1 }), write } } })
  try {
    const plan = [...files.keys()].map((path) => planRename(path, 'sum()', [edit(0, 0)], 'sum', 'total')!)
    expect(await applySymbolRename(plan, () => true)).toEqual(['b.py'])
    expect(write).not.toHaveBeenCalled()
    files.set('b.py', 'sum()')
    expect(await applySymbolRename(plan, () => true)).toEqual(['b.py'])
    expect(write).toHaveBeenCalledTimes(3)
    expect(files.get('a.py')).toBe('sum()')
  } finally {
    vi.unstubAllGlobals()
  }
})

it('expands JDT LS multi-line edits without accepting unrelated text changes', () => {
  const original = 'int area(int x) { return x*x; }\r\n// area\r\nint n = area(2);'
  const range = { start: { line: 0, character: 4 }, end: { line: 2, character: 12 } }
  const newText = 'areaOf(int x) { return x*x; }\n// area\nint n = areaOf'
  const plan = planRename('Check.java', original, [{ range, newText }], 'area', 'areaOf')
  expect(plan?.changes.map((change) => change.line)).toEqual([1, 3])
  expect(plan?.after).toBe(original.replaceAll('area(', 'areaOf('))
  expect(planRename('Check.java', original, [{ range, newText: newText.replace('x*x', '42') }], 'area', 'areaOf')).toBeNull()
})

function changed(path: string, before: string) {
  const after = before.replace('Box', 'Crate')
  const range = { start: { line: 0, character: 0 }, end: { line: 0, character: before.length } }
  return planRename(path, before, [{ range, newText: after }], 'Box', 'Crate')!
}

it('pairs the changed top-level Java declaration with its filename even from a caller', () => {
  const caller = changed('src/App.java', 'class App { Box b; }')
  for (const code of ['public class Box {}', 'public record Box(int n) {}', 'public enum Box { A }',
    'public interface Box {}', 'class Box {}']) {
    const type = changed('src/Box.java', code)
    const plan = withFileRename([caller, type], undefined, 'Box', 'Crate')
    expect(plan?.map((file) => file.renameTo)).toEqual([undefined, 'src/Crate.java'])
  }
  const wrong = changed('Wrong.java', 'public class Box {}')
  expect(withFileRename([wrong], undefined, 'Box', 'Crate')?.[0].renameTo).toBe('Crate.java')
  for (const file of [changed('Box.java', 'class Host { public class Box {} }'),
    changed('Box.java', 'class Host { int Box; }'), changed('Other.java', 'class Box {}'),
    changed('Box.py', 'class Box: pass'), changed('Box.cpp', 'int Box;')]) {
    expect(withFileRename([file], undefined, 'Box', 'Crate')?.[0].renameTo).toBeUndefined()
  }
})

it('allows only a single matching file operation on an edited source in its own directory', () => {
  const oldUri = 'file:///work/src/Box.java'
  const op = { kind: 'rename', oldUri, newUri: 'file:///work/src/Crate.java' }
  const text = { textDocument: { uri: oldUri }, edits: [edit(0, 0)] }
  const group = renameEdits({ documentChanges: [text, op] }, '/work')
  expect(group?.move).toEqual({ from: 'src/Box.java', to: 'src/Crate.java' })
  const box = changed('src/Box.java', 'public class Box {}')
  expect(withFileRename([box], group!.move, 'Box', 'Crate')?.[0].renameTo).toBe('src/Crate.java')
  expect(withFileRename([box], { from: box.path, to: 'src/Else.java' }, 'Box', 'Crate')).toBeNull()
  expect(withFileRename([box, changed('src/Crate.java', 'class App { Box b; }')], undefined, 'Box', 'Crate')).toBeNull()
  expect(withFileRename([changed('src/Box.java', 'class Host { int Box; }')], group!.move, 'Box', 'Crate')).toBeNull()
  const header = changed('Box.hpp', 'struct Box {};')
  expect(withFileRename([header], { from: header.path, to: 'Crate.hpp' }, 'Box', 'Crate')?.[0].renameTo).toBe('Crate.hpp')
  for (const invalid of [{ ...op, kind: 'delete' }, { ...op, kind: 'create' },
    { ...op, newUri: 'file:///work/other/Crate.java' }, { ...op, oldUri: 'file:///tmp/Box.java' },
    { ...op, options: { overwrite: true } }, { ...op, options: { ignoreIfExists: true } }]) {
    expect(renameEdits({ documentChanges: [text, invalid] }, '/work')).toBeNull()
  }
  expect(renameEdits({ documentChanges: [text, op, op] }, '/work')).toBeNull()
  expect(renameEdits({ documentChanges: [op] }, '/work')).toBeNull()
})

it('checks for collisions before writing and restores all edits when the last move fails', async () => {
  const plan = withFileRename([
    changed('App.java', 'class App { Box b; }'), changed('Box.java', 'public class Box {}')
  ], undefined, 'Box', 'Crate')!
  const originals = new Map(plan.map((f) => [f.path, f.before]))
  const files = new Map(originals)
  const write = vi.fn(async (path: string, value: string) => {
    files.set(path, value)
    return { ok: true }
  })
  const moved: unknown[] = []
  const move = vi.fn(async (_from: string, _to: string, ready?: () => Promise<boolean>) => {
    moved.push(await ready!(), files.get('Box.java'))
    return 'destination occupied'
  })
  const fs = {
    read: async (path: string) => ({ content: files.get(path), mtimeMs: 1 }), write,
    list: async () => [...files.keys()].map((path) => ({ path })),
    mtime: async (path: string) => files.has(path) ? 1 : null
  }
  vi.stubGlobal('window', { stemma: { fs } })
  try {
    expect(await renameCollision(plan[1])).toBeNull()
    const caseOnly = { ...plan[1], renameTo: 'BOX.java' }
    expect(await renameCollision(caseOnly)).toBeNull()
    files.set('BOX.java', 'original')
    expect(await renameCollision(caseOnly)).toBe('BOX.java')
    files.delete('BOX.java')
    files.set('Crate.java', 'other')
    expect(await applySymbolRename(plan, () => true, move)).toEqual(['Crate.java'])
    expect(write).not.toHaveBeenCalled()
    expect(move).not.toHaveBeenCalled()
    expect(files.get('Crate.java')).toBe('other')
    files.delete('Crate.java')
    expect(await applySymbolRename(plan, () => true, move)).toEqual(['Crate.java'])
    expect(move).toHaveBeenCalledOnce()
    expect(moved).toEqual([true, 'public class Crate {}'])
    expect(files).toEqual(originals)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('offers a filename choice for matching Python or native definitions, not local variables or uses', () => {
  for (const [ext, source, offer] of [
    ['py', '@decorator\nclass Box: pass', true], ['py', 'def Box(x): return x', true],
    ['py', 'import Box', false], ['py', 'Box = 1', false], ['py', 'class A:\n    def Box(self): pass', false],
    ['hpp', 'template<class T> class Box {};', true], ['cpp', 'namespace lab { struct Box {}; }', true],
    ['c', 'void Box() {}', true], ['cpp', 'void f() { int Box; }', false], ['cpp', 'Box obj;', false]
  ] as const) {
    const path = 'src/Box.' + ext
    const tree = (ext === 'py' ? python : cpp).parse(source)
    const id = source.indexOf('Box')
    const file = { path, before: source, after: source.replace('Box', 'Crate'),
      changes: [{ from: id, to: id + 3, insert: 'Crate', line: 1, text: source }] }
    expect(optionalRenameTarget(file, tree, 'Box', 'Crate')).toBe(offer ? 'src/Crate.' + ext : undefined)
    expect(optionalRenameTarget({ ...file, path: 'other.' + ext }, tree, 'Box', 'Crate')).toBeUndefined()
  }
})

it('collapses only identical edits under the verified workspace alias returned by clangd', () => {
  const root = '/var/tmp/work'
  const real = '/private/var/tmp/work'
  const first = { 'file:///var/tmp/work/Box.cpp': [edit(0, 0)] }
  const second = { 'file:///private/var/tmp/work/Box.cpp': [edit(0, 0)] }
  const result = { changes: { ...first, ...second } }
  expect(renameEdits(result, root)).toBeNull()
  expect(renameEdits(result, root, real)?.files.map((file) => file.path)).toEqual(['Box.cpp'])
  expect(renameEdits({ changes: second }, root, real)?.files[0].path).toBe('Box.cpp')
  expect(renameEdits({ changes: { ...first, 'file:///private/var/tmp/work/Box.cpp': [edit(1, 0)] } }, root, real)).toBeNull()
  expect(renameEdits({ changes: { 'file:///private/var/tmp/work-other/Box.cpp': [edit(0, 0)] } }, root, real)).toBeNull()
  expect(renameEdits({ documentChanges: Object.entries(result.changes).map(([uri, edits]) => ({
    textDocument: { uri }, edits
  })) }, root, real)).toBeNull()
})
