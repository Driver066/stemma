import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// Make the temporary file name predictable, to play the part of someone who
// managed to guess it and planted a link there.
vi.mock('node:crypto', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:crypto')>()),
  randomBytes: () => Buffer.from('abcdefabcdef', 'hex')
}))

import { writeTextFile } from '../../src/main/workspace'

let base: string
let root: string

beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-test-'))
  root = path.join(base, 'workspace')
  await fs.mkdir(root)
  await fs.writeFile(path.join(root, 'note.md'), 'original')
  await fs.writeFile(path.join(base, 'outside.txt'), 'outside')
})

afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true })
})

it('does not write through a link planted at the temporary file path', async () => {
  const planted = path.join(await fs.realpath(root), 'note.md.abcdefabcdef.stemma-tmp')
  await fs.symlink(path.join(base, 'outside.txt'), planted)

  await expect(writeTextFile(root, 'note.md', 'new content')).rejects.toMatchObject({
    code: 'EEXIST'
  })

  expect(await fs.readFile(path.join(base, 'outside.txt'), 'utf8')).toBe('outside')
  expect(await fs.readFile(path.join(root, 'note.md'), 'utf8')).toBe('original')
  // The planted link is not ours to remove.
  expect((await fs.lstat(planted)).isSymbolicLink()).toBe(true)
})
