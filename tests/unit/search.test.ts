import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listFiles, listFolders, matchLines, SEARCH_LIMITS, searchText } from '../../src/main/search'

let base: string
let root: string

async function write(relPath: string, content: string | Buffer): Promise<void> {
  const absolute = path.join(root, relPath)
  await fs.mkdir(path.dirname(absolute), { recursive: true })
  await fs.writeFile(absolute, content)
}

beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-search-'))
  root = path.join(base, 'workspace')
  await write('README.md', 'Coursework\n')
  await write('notes/hw1.md', '# Homework 1\n\nNewton: $F = ma$\n')
  await write('notes/hw10.md', 'Momentum is conserved.\n')
  await write('code/util.py', 'def area(r):\n    return 3.14 * r * r\n')
  await write('.git/config', 'newton\n')
  await write('node_modules/pkg/index.js', 'newton\n')
  await write('notes/draft.md.stemma-tmp', 'newton\n')
  await fs.writeFile(path.join(base, 'secret.txt'), 'newton outside\n')
})

afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true })
})

describe('listFiles', () => {
  it('lists every file the tree can show, a folder\'s own files first', async () => {
    await write('notes/physics/forces.md', 'x')
    expect(await listFiles(root)).toEqual([
      'README.md',
      'code/util.py',
      'notes/hw1.md',
      'notes/hw10.md',
      'notes/physics/forces.md'
    ])
  })

  it('does not follow links, so nothing outside the workspace is listed', async () => {
    await fs.symlink(path.join(base, 'secret.txt'), path.join(root, 'link.txt'))
    await fs.symlink(base, path.join(root, 'outside'))
    expect(await listFiles(root)).not.toContain('link.txt')
    expect((await listFiles(root)).some((file) => file.startsWith('outside'))).toBe(false)
  })

  it('stops when it is cancelled', async () => {
    expect(await listFiles(root, () => true)).toEqual([])
  })
})

describe('listFolders', () => {
  it('lists the folders the tree can show, empty ones too, outer ones first', async () => {
    await write('notes/physics/forces.md', 'x')
    await fs.mkdir(path.join(root, 'notes', 'empty'))
    expect(await listFolders(root)).toEqual(['code', 'notes', 'notes/empty', 'notes/physics'])
  })

  it('does not follow links to folders', async () => {
    await fs.symlink(base, path.join(root, 'outside'))
    expect(await listFolders(root)).not.toContain('outside')
  })
})

describe('matchLines', () => {
  it('extracts previews for repeated replacements without crossing mixed line endings', () => {
    const text = 'skip\r\n  x1 x2\rx3\n\nx4'
    const result = matchLines('a.md', text, 'x(\\d)', { every: true, regex: true, replace: 'v$1' })
    expect(result.more).toBe(false)
    expect(result.matches.map((m) => [m.line, m.column, m.preview, m.previewStart, m.replacement])).toEqual([
      [2, 2, 'x1 x2', 0, 'v1'],
      [2, 5, 'x1 x2', 3, 'v2'],
      [3, 0, 'x3', 0, 'v3'],
      [5, 0, 'x4', 0, 'v4']
    ])
    expect(matchLines('a.md', text, 'nothing')).toEqual({ matches: [], more: false })
  })

  it('reports the line, the position and a preview of each matching line', () => {
    expect(matchLines('a.md', 'first\n  second Line here\nthird line', 'line').matches).toEqual([
      { path: 'a.md', line: 2, column: 9, length: 4, preview: 'second Line here', previewStart: 7 },
      { path: 'a.md', line: 3, column: 6, length: 4, preview: 'third line', previewStart: 6 }
    ])
  })

  it('understands every kind of line break', () => {
    const lines = matchLines('a.md', 'x\r\nfind me\rnot this\nfind me too', 'find').matches.map(
      (match) => match.line
    )
    expect(lines).toEqual([2, 4])
  })

  it('shortens long lines around the match', () => {
    const line = `${'a'.repeat(300)} needle ${'b'.repeat(300)}`
    const [match] = matchLines('a.md', line, 'needle').matches
    expect(match.column).toBe(301)
    expect(match.preview.length).toBeLessThanOrEqual(SEARCH_LIMITS.preview + 1)
    expect(match.preview.startsWith('…')).toBe(true)
    expect(match.preview.endsWith('…')).toBe(true)
    expect(match.preview.slice(match.previewStart, match.previewStart + 6)).toBe('needle')
  })

  it('finds text that is not in Latin letters', () => {
    const [match] = matchLines('a.md', '斜面上的受力分析：重力', '受力').matches
    expect(match).toMatchObject({ line: 1, column: 4, length: 2, previewStart: 4 })
  })

  it('returns only a few lines from one file and says when it left some out', () => {
    const lines = (count: number): string =>
      Array.from({ length: count }, () => 'same line').join('\n')
    const limit = SEARCH_LIMITS.matchesPerFile
    expect(matchLines('a.md', lines(50), 'same').matches).toHaveLength(limit)
    expect(matchLines('a.md', lines(50), 'same').more).toBe(true)
    expect(matchLines('a.md', lines(limit + 1), 'same').more).toBe(true)
    expect(matchLines('a.md', lines(limit), 'same').more).toBe(false)
  })
})

describe('searchText', () => {
  it('finds text in the files of the workspace, ignoring case', async () => {
    const result = await searchText(root, 'NEWTON')
    expect(result.truncated).toBe(false)
    expect(result.matches).toEqual([
      {
        path: 'notes/hw1.md',
        line: 3,
        column: 0,
        length: 6,
        preview: 'Newton: $F = ma$',
        previewStart: 0
      }
    ])
  })

  it('finds nothing for an empty search', async () => {
    expect((await searchText(root, '')).matches).toEqual([])
    expect((await searchText(root, '  ')).matches).toEqual([])
  })

  it('finds spaces alone when they are to be replaced', async () => {
    await write('spaced.md', 'a  b\n')
    const found = await searchText(root, '  ', undefined, { options: { every: true, replace: ' ' } })
    expect(found.matches.filter((match) => match.path === 'spaced.md').map((match) => match.column)).toEqual([1])
  })

  it('skips files that are not text and files that are very large', async () => {
    await write('data.bin', Buffer.concat([Buffer.from('newton'), Buffer.alloc(8), Buffer.from('newton')]))
    await write('big.txt', `newton\n${'x'.repeat(SEARCH_LIMITS.fileBytes)}`)
    const paths = (await searchText(root, 'newton')).matches.map((match) => match.path)
    expect(paths).toEqual(['notes/hw1.md'])
  })

  it('does not read through links to files outside the workspace', async () => {
    await fs.symlink(path.join(base, 'secret.txt'), path.join(root, 'link.txt'))
    const paths = (await searchText(root, 'outside')).matches.map((match) => match.path)
    expect(paths).toEqual([])
  })

  it('says so when there are more matching lines than it returns', async () => {
    for (let index = 0; index < 30; index++) {
      await write(`many/file${index}.md`, 'needle\nneedle\nneedle\nneedle\nneedle\nneedle\n')
    }
    const result = await searchText(root, 'needle')
    expect(result.matches).toHaveLength(SEARCH_LIMITS.matches)
    expect(result.truncated).toBe(true)
  })

  it('says so when one file has more matching lines than it returns', async () => {
    await write('long.md', Array.from({ length: 9 }, () => 'needle').join('\n'))
    const result = await searchText(root, 'needle')
    expect(result.matches).toHaveLength(SEARCH_LIMITS.matchesPerFile)
    expect(result.truncated).toBe(true)
  })

  it('gives up without results when a newer search replaces it', async () => {
    let checks = 0
    const result = await searchText(root, 'newton', () => ++checks > 3)
    expect(result).toEqual({ matches: [], truncated: false })
  })
})

it('limits matches and replacements to the selected folder and its descendants', async () => {
  await write('notes-old/news.md', 'Newton')
  await write('notes/lab/news.md', 'Newton')
  const result = await searchText(root, 'Newton', undefined, { folder: 'notes', options: { every: true, replace: 'Hooke' } })
  expect(result.matches.map((match) => match.path).sort()).toEqual(['notes/hw1.md', 'notes/lab/news.md'])
})
