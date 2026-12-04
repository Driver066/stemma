import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  createEntry,
  fileMtime,
  isHiddenPath,
  listDir,
  moveEntry,
  resolveExistingEntry,
  writeTextFile
} from '../../src/main/workspace'

let base: string
let root: string

const exists = (...parts: string[]): Promise<boolean> =>
  fs.lstat(path.join(root, ...parts)).then(
    () => true,
    () => false
  )
const read = (...parts: string[]): Promise<string> => fs.readFile(path.join(root, ...parts), 'utf8')

beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-test-'))
  root = path.join(base, 'workspace')
  await fs.mkdir(path.join(root, 'notes'), { recursive: true })
  await fs.mkdir(path.join(root, 'code'))
  await fs.writeFile(path.join(root, 'notes', 'hw1.md'), '# Homework 1\n')
  await fs.writeFile(path.join(root, 'README.md'), 'readme\n')
  await fs.writeFile(path.join(base, 'secret.txt'), 'outside')
})

afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true })
})

describe('createEntry', () => {
  it('creates an empty file and a folder', async () => {
    await createEntry(root, 'notes/hw2.md', 'file')
    await createEntry(root, 'notes/drafts', 'dir')
    expect(await read('notes', 'hw2.md')).toBe('')
    expect((await fs.stat(path.join(root, 'notes', 'drafts'))).isDirectory()).toBe(true)
  })

  it('never replaces something that exists', async () => {
    await expect(createEntry(root, 'README.md', 'file')).rejects.toMatchObject({ code: 'exists' })
    await expect(createEntry(root, 'notes', 'dir')).rejects.toMatchObject({ code: 'exists' })
    await expect(createEntry(root, 'notes', 'file')).rejects.toMatchObject({ code: 'exists' })
    expect(await read('README.md')).toBe('readme\n')
  })

  it('refuses unusable names and missing folders', async () => {
    await expect(createEntry(root, 'notes/.hidden', 'file')).rejects.toMatchObject({
      code: 'invalid-name'
    })
    await expect(createEntry(root, '', 'dir')).rejects.toMatchObject({ code: 'invalid-name' })
    await expect(createEntry(root, 'missing/a.md', 'file')).rejects.toMatchObject({
      code: 'not-found'
    })
  })

  it('refuses to create outside the workspace', async () => {
    await expect(createEntry(root, '../escape.md', 'file')).rejects.toMatchObject({
      code: 'outside-workspace'
    })
    expect(await fs.readdir(base)).not.toContain('escape.md')
  })
})

describe('moveEntry', () => {
  it('renames a file and moves it into another folder', async () => {
    await moveEntry(root, 'notes/hw1.md', 'notes/homework.md')
    expect(await exists('notes', 'hw1.md')).toBe(false)
    await moveEntry(root, 'notes/homework.md', 'code/homework.md')
    expect(await read('code', 'homework.md')).toBe('# Homework 1\n')
  })

  it('moves a folder with its contents', async () => {
    await moveEntry(root, 'notes', 'code/notes')
    expect(await read('code', 'notes', 'hw1.md')).toBe('# Homework 1\n')
    expect(await exists('notes')).toBe(false)
  })

  it('never replaces something that exists', async () => {
    await fs.writeFile(path.join(root, 'notes', 'README.md'), 'other\n')
    await expect(moveEntry(root, 'README.md', 'notes/README.md')).rejects.toMatchObject({
      code: 'exists'
    })
    expect(await read('README.md')).toBe('readme\n')
    expect(await read('notes', 'README.md')).toBe('other\n')
  })

  it('lets only one of two moves to the same new name succeed', async () => {
    for (let round = 0; round < 20; round++) {
      await fs.writeFile(path.join(root, 'a.md'), 'from a')
      await fs.writeFile(path.join(root, 'b.md'), 'from b')

      const results = await Promise.allSettled([
        moveEntry(root, 'a.md', 'target.md'),
        moveEntry(root, 'b.md', 'target.md')
      ])

      const failed = results.filter((result) => result.status === 'rejected')
      expect(failed).toHaveLength(1)
      expect(failed[0]).toMatchObject({ reason: { code: 'exists' } })
      // The file that lost is still where it was, with its content.
      const winner = results[0].status === 'fulfilled' ? 'a' : 'b'
      const loser = winner === 'a' ? 'b' : 'a'
      expect(await read('target.md')).toBe(`from ${winner}`)
      expect(await read(`${loser}.md`)).toBe(`from ${loser}`)
      await fs.rm(path.join(root, 'target.md'))
      await fs.rm(path.join(root, `${loser}.md`))
    }
  })

  it.skipIf(process.platform === 'win32')(
    'lets only one of two folder moves to the same new name succeed',
    async () => {
      await fs.mkdir(path.join(root, 'one'))
      await fs.writeFile(path.join(root, 'one', 'x.md'), '1')
      await fs.mkdir(path.join(root, 'two'))
      await fs.writeFile(path.join(root, 'two', 'y.md'), '2')

      const results = await Promise.allSettled([
        moveEntry(root, 'one', 'merged'),
        moveEntry(root, 'two', 'merged')
      ])

      expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1)
      const kept = await fs.readdir(path.join(root, 'merged'))
      expect(kept).toHaveLength(1)
      // Nothing was lost: the other folder is still in place.
      expect(await exists(kept[0] === 'x.md' ? 'two' : 'one')).toBe(true)
    }
  )

  it('refuses to move a folder into itself', async () => {
    await expect(moveEntry(root, 'notes', 'notes/inner/notes')).rejects.toMatchObject({
      code: 'into-itself'
    })
    expect(await exists('notes', 'hw1.md')).toBe(true)
  })

  it('reports a source that is gone', async () => {
    await expect(moveEntry(root, 'nope.md', 'new.md')).rejects.toMatchObject({ code: 'not-found' })
  })

  it('refuses to move in or out of the workspace', async () => {
    await expect(moveEntry(root, 'README.md', '../README.md')).rejects.toMatchObject({
      code: 'outside-workspace'
    })
    await expect(moveEntry(root, '../secret.txt', 'secret.txt')).rejects.toMatchObject({
      code: 'outside-workspace'
    })
    expect(await fs.readFile(path.join(base, 'secret.txt'), 'utf8')).toBe('outside')
  })

  it.skipIf(process.platform === 'win32')(
    'renames a link itself, not the file it points to',
    async () => {
      await fs.symlink(path.join(root, 'README.md'), path.join(root, 'link.md'))
      await moveEntry(root, 'link.md', 'renamed-link.md')
      expect((await fs.lstat(path.join(root, 'renamed-link.md'))).isSymbolicLink()).toBe(true)
      expect(await read('README.md')).toBe('readme\n')
    }
  )

  it.skipIf(process.platform === 'win32')(
    'does not follow a link out of the workspace for the containing folder',
    async () => {
      await fs.symlink(base, path.join(root, 'out'))
      await expect(moveEntry(root, 'README.md', 'out/README.md')).rejects.toMatchObject({
        code: 'outside-workspace'
      })
      await expect(createEntry(root, 'out/new.md', 'file')).rejects.toMatchObject({
        code: 'outside-workspace'
      })
    }
  )
})

describe('resolveExistingEntry', () => {
  it('gives the absolute path of an entry inside the workspace', async () => {
    expect(await resolveExistingEntry(root, 'notes/hw1.md')).toBe(
      path.join(await fs.realpath(root), 'notes', 'hw1.md')
    )
  })

  it('refuses missing entries, the workspace itself, and paths outside it', async () => {
    await expect(resolveExistingEntry(root, 'nope.md')).rejects.toMatchObject({ code: 'not-found' })
    await expect(resolveExistingEntry(root, '')).rejects.toMatchObject({ code: 'invalid-name' })
    await expect(resolveExistingEntry(root, '../secret.txt')).rejects.toMatchObject({
      code: 'outside-workspace'
    })
  })
})

describe('fileMtime', () => {
  it('gives the modification time, or null for a missing file', async () => {
    const stat = await fs.stat(path.join(root, 'README.md'))
    expect(await fileMtime(root, 'README.md')).toBe(stat.mtimeMs)
    expect(await fileMtime(root, 'nope.md')).toBeNull()
    expect(await fileMtime(root, 'README.md/child')).toBeNull()
  })
})

describe('writeTextFile for a deleted file', () => {
  it('reports a conflict instead of bringing the file back', async () => {
    const mtimeMs = (await fs.stat(path.join(root, 'README.md'))).mtimeMs
    await fs.rm(path.join(root, 'README.md'))

    const result = await writeTextFile(root, 'README.md', 'edited', mtimeMs)

    expect(result).toMatchObject({ ok: false, reason: 'conflict' })
    expect(await exists('README.md')).toBe(false)
  })

  it('writes it again when told to overwrite', async () => {
    await fs.rm(path.join(root, 'README.md'))
    expect((await writeTextFile(root, 'README.md', 'kept')).ok).toBe(true)
    expect(await read('README.md')).toBe('kept')
  })
})

describe('hidden paths', () => {
  it('recognizes what the file tree does not show', () => {
    expect(isHiddenPath('.git/HEAD')).toBe(true)
    expect(isHiddenPath('notes/.obsidian/workspace.json')).toBe(true)
    expect(isHiddenPath('code/node_modules/x/index.js')).toBe(true)
    expect(isHiddenPath('code/__pycache__/util.pyc')).toBe(true)
    expect(isHiddenPath('notes/hw1.md.3f9a1c0b77aa.stemma-tmp')).toBe(true)
    expect(isHiddenPath('notes\\.obsidian\\app.json')).toBe(true)
    expect(isHiddenPath('notes/hw1.md')).toBe(false)
    expect(isHiddenPath('my.notes/v1.2/hw.md')).toBe(false)
  })

  it('leaves temporary save files out of listings', async () => {
    await fs.writeFile(path.join(root, 'notes', 'hw1.md.abc123.stemma-tmp'), 'partial')
    expect((await listDir(root, 'notes')).map((entry) => entry.name)).toEqual(['hw1.md'])
  })
})
