import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  duplicateFile,
  listDir,
  MAX_FILE_BYTES,
  readTextFile,
  resolveInside,
  writeTextFile
} from '../../src/main/workspace'

let base: string
let root: string

beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-test-'))
  root = path.join(base, 'workspace')
  await fs.mkdir(path.join(root, 'notes'), { recursive: true })
  await fs.writeFile(path.join(root, 'notes', 'hw1.md'), '# Homework 1\n')
  await fs.writeFile(path.join(base, 'secret.txt'), 'outside')
})

afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true })
})

describe('resolveInside', () => {
  it('resolves paths inside the workspace', async () => {
    const resolved = await resolveInside(root, 'notes/hw1.md')
    expect(resolved).toBe(path.join(await fs.realpath(root), 'notes', 'hw1.md'))
  })

  it('allows paths that do not exist yet', async () => {
    await expect(resolveInside(root, 'notes/new.md')).resolves.toContain('new.md')
  })

  it('rejects parent traversal', async () => {
    await expect(resolveInside(root, '../secret.txt')).rejects.toMatchObject({
      code: 'outside-workspace'
    })
  })

  it('rejects absolute paths outside the workspace', async () => {
    await expect(resolveInside(root, path.join(base, 'secret.txt'))).rejects.toMatchObject({
      code: 'outside-workspace'
    })
  })

  it('rejects symlinks that point outside the workspace', async () => {
    await fs.symlink(base, path.join(root, 'escape'))
    await expect(resolveInside(root, 'escape/secret.txt')).rejects.toMatchObject({
      code: 'outside-workspace'
    })
    await expect(resolveInside(root, 'escape/new-file.txt')).rejects.toMatchObject({
      code: 'outside-workspace'
    })
  })
})

describe('listDir', () => {
  it('lists folders first, then files, sorted naturally', async () => {
    await fs.mkdir(path.join(root, 'code'))
    await fs.writeFile(path.join(root, 'hw10.md'), '')
    await fs.writeFile(path.join(root, 'hw2.md'), '')
    await fs.writeFile(path.join(root, 'README.md'), '')

    const entries = await listDir(root, '')
    expect(entries.map((entry) => `${entry.kind}:${entry.name}`)).toEqual([
      'dir:code',
      'dir:notes',
      'file:hw2.md',
      'file:hw10.md',
      'file:README.md'
    ])
  })

  it('returns workspace-relative paths with forward slashes', async () => {
    const entries = await listDir(root, 'notes')
    expect(entries).toEqual([{ name: 'hw1.md', path: 'notes/hw1.md', kind: 'file' }])
  })

  it('hides dotfiles and dependency folders', async () => {
    await fs.mkdir(path.join(root, '.obsidian'))
    await fs.mkdir(path.join(root, 'node_modules'))
    await fs.writeFile(path.join(root, '.DS_Store'), '')

    const names = (await listDir(root, '')).map((entry) => entry.name)
    expect(names).toEqual(['notes'])
  })
})

describe('readTextFile', () => {
  it('reads content and modification time', async () => {
    const file = await readTextFile(root, 'notes/hw1.md')
    expect(file.content).toBe('# Homework 1\n')
    expect(file.mtimeMs).toBeGreaterThan(0)
  })

  it('reports missing files', async () => {
    await expect(readTextFile(root, 'nope.md')).rejects.toMatchObject({ code: 'not-found' })
  })

  it('refuses binary files', async () => {
    await fs.writeFile(path.join(root, 'image.png'), Buffer.from([0x89, 0x50, 0x00, 0x01]))
    await expect(readTextFile(root, 'image.png')).rejects.toMatchObject({ code: 'binary' })
  })

  it('refuses files that are too large', async () => {
    await fs.writeFile(path.join(root, 'big.txt'), Buffer.alloc(MAX_FILE_BYTES + 1, 'a'))
    await expect(readTextFile(root, 'big.txt')).rejects.toMatchObject({ code: 'too-large' })
  })
})

describe('writeTextFile', () => {
  it('writes when the file is unchanged since it was read', async () => {
    const before = await readTextFile(root, 'notes/hw1.md')
    const result = await writeTextFile(root, 'notes/hw1.md', 'updated', before.mtimeMs)

    expect(result.ok).toBe(true)
    expect(await fs.readFile(path.join(root, 'notes', 'hw1.md'), 'utf8')).toBe('updated')
  })

  it('refuses to overwrite a file that changed on disk', async () => {
    const before = await readTextFile(root, 'notes/hw1.md')
    const file = path.join(root, 'notes', 'hw1.md')
    await fs.writeFile(file, 'edited elsewhere')
    await fs.utimes(file, new Date(), new Date(before.mtimeMs + 5000))

    const result = await writeTextFile(root, 'notes/hw1.md', 'mine', before.mtimeMs)

    expect(result).toMatchObject({ ok: false, reason: 'conflict' })
    expect(await fs.readFile(file, 'utf8')).toBe('edited elsewhere')
  })

  it('overwrites when no expected time is given', async () => {
    const result = await writeTextFile(root, 'notes/hw1.md', 'forced')
    expect(result.ok).toBe(true)
    expect(await fs.readFile(path.join(root, 'notes', 'hw1.md'), 'utf8')).toBe('forced')
  })

  it('leaves no temporary files behind', async () => {
    await writeTextFile(root, 'notes/hw1.md', 'updated')
    expect(await fs.readdir(path.join(root, 'notes'))).toEqual(['hw1.md'])
  })

  it.skipIf(process.platform === 'win32')('keeps the permissions of the file it replaces', async () => {
    const script = path.join(root, 'run.sh')
    await fs.writeFile(script, '#!/bin/sh\n')
    await fs.chmod(script, 0o755)
    const secret = path.join(root, 'private.md')
    await fs.writeFile(secret, 'x')
    await fs.chmod(secret, 0o600)

    await writeTextFile(root, 'run.sh', '#!/bin/sh\necho hi\n')
    await writeTextFile(root, 'private.md', 'y')

    expect((await fs.stat(script)).mode & 0o777).toBe(0o755)
    expect((await fs.stat(secret)).mode & 0o777).toBe(0o600)
  })

  it('creates new files', async () => {
    const result = await writeTextFile(root, 'notes/new.md', 'fresh')
    expect(result.ok).toBe(true)
    expect(await fs.readFile(path.join(root, 'notes', 'new.md'), 'utf8')).toBe('fresh')
  })

  it('refuses to write outside the workspace', async () => {
    await expect(writeTextFile(root, '../secret.txt', 'x')).rejects.toMatchObject({
      code: 'outside-workspace'
    })
    expect(await fs.readFile(path.join(base, 'secret.txt'), 'utf8')).toBe('outside')
  })
})

it('duplicates saved bytes exclusively, preserving a drawing suffix and rejecting outside files', async () => {
  const name = 'notes/map.excalidraw.md'
  const bytes = Buffer.from([0, 255, 10])
  await fs.writeFile(path.join(root, name), bytes)
  const copies = await Promise.all([duplicateFile(root, name, 'copy'), duplicateFile(root, name, 'copy')])
  expect(new Set(copies)).toEqual(new Set(['notes/map copy.excalidraw.md', 'notes/map copy 2.excalidraw.md']))
  for (const copy of copies) expect(await fs.readFile(path.join(root, copy))).toEqual(bytes)
  await expect(duplicateFile(root, '../secret.txt', 'copy')).rejects.toThrow()
})
