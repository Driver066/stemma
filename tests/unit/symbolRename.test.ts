import { expect, it } from 'vitest'
import { planRename, renameEdits, renamePath } from '../../src/shared/symbolRename'
import { applySymbolRename } from '../../src/renderer/src/search/replaceInFiles'
import { vi } from 'vitest'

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
  expect(renameEdits({ documentChanges: [{ kind: 'rename' }] })).toBeNull()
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
