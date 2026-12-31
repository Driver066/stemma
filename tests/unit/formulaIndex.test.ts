import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test } from 'vitest'
import { FormulaIndex, scanFormulas } from '../../src/main/formulas'

test('reuses unchanged notes and drops invalidated, renamed and empty files', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-formulas-'))
  try {
    const note = path.join(root, 'first.md')
    await fs.writeFile(note, '> [!formula] Spring period\n> $$T = 1$$')
    const index = new FormulaIndex(root)
    const first = await index.scan()
    expect(first).toHaveLength(1)
    expect((await index.scan())[0]).toBe(first[0])
    index.invalidate(['first.md'])
    const updated = await index.scan()
    expect(updated).toEqual(first)
    expect(updated[0]).not.toBe(first[0])
    expect(await index.scan(() => true)).toEqual([])
    expect((await index.scan())[0]).toBe(updated[0])
    await fs.writeFile(note, '> [!formula] Spring energy\n> $$E = 25$$')
    expect(await index.scan()).toEqual(await scanFormulas(root))
    const moved = path.join(root, 'second.markdown')
    await fs.rename(note, moved)
    const current = await index.scan()
    expect(current).toEqual(await scanFormulas(root))
    index.invalidate([''])
    expect((await index.scan())[0]).not.toBe(current[0])
    await fs.truncate(moved)
    expect(await index.scan()).toEqual([])
    await fs.unlink(moved)
    expect(await index.scan()).toEqual([])
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})
