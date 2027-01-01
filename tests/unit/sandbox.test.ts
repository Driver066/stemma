import { spawnSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FileHistory } from '../../src/main/history'
import { isInsideFolder, resolveInside } from '../../src/main/workspace'
import {
  copySandbox,
  createSandbox,
  isSandbox,
  removeLeftSandboxes,
  removeSandbox,
  LEARNING_PATH,
  sandboxLanguage,
  START_NOTE
} from '../../src/main/sandbox'
import type { SandboxLanguage } from '../../src/main/sandbox'
import { codeRange, notebookCell, previewKind } from '../../src/shared/filePreview'
import { findMarkdownLinks, findWikiLinks, lineOfSubpath, markdownPath, resolveMarkdownAddress, resolveWikiTarget } from '../../src/shared/links'

const SOURCE = path.join(__dirname, '../../sandbox')
const LANGUAGES: SandboxLanguage[] = ['en', 'zh-CN']

/** Links in the samples that lead nowhere on purpose: following them makes the note. */
const NEW_NOTES = new Set(['A new note', '一篇新笔记', 'A note made here', '练习新建的笔记'])

let temp: string

beforeEach(async () => {
  temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-sandbox-test-')))
})

afterEach(async () => {
  await fs.rm(temp, { recursive: true, force: true })
})

/** Every file under `root`, as workspace paths with forward slashes. */
async function filesIn(root: string): Promise<string[]> {
  const entries = await fs.readdir(root, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort()
}

describe('the sandbox', () => {
  it('is written in the language of the interface, English for any other', () => {
    expect(sandboxLanguage('zh-CN')).toBe('zh-CN')
    expect(sandboxLanguage('zh')).toBe('zh-CN')
    expect(sandboxLanguage('en')).toBe('en')
    expect(sandboxLanguage('fr')).toBe('en')
  })

  // Copying both full courses can exceed five seconds on Windows runners.
  // Let both copies finish before afterEach starts removing their destination.
  it('copies the samples into a temporary folder named for the title bar', async () => {
    const root = await createSandbox('zh-CN', { source: SOURCE, temp })
    expect(path.basename(root)).toBe('Stemma 测试沙盒')
    expect(path.dirname(path.dirname(root))).toBe(temp)
    expect(await filesIn(root)).toEqual(await filesIn(path.join(SOURCE, 'zh-CN')))
    expect(isSandbox(root)).toBe(true)

    const english = await createSandbox('en', { source: SOURCE, temp })
    expect(path.basename(english)).toBe('Stemma Sandbox')
    expect(english).not.toBe(root)
  }, process.platform === 'win32' ? 30_000 : undefined)

  // Cleanup only needs a sandbox with a file in it.
  async function sampleSource(): Promise<string> {
    const source = path.join(temp, 'samples')
    await fs.mkdir(path.join(source, 'en'), { recursive: true })
    await fs.writeFile(path.join(source, 'en', START_NOTE.en), 'Sample')
    return source
  }

  it('keeps independent copies outside the temporary workspace without replacing earlier work', async () => {
    const root = await createSandbox('en', { source: await sampleSource(), temp })
    const first = await copySandbox(root, temp)
    await fs.writeFile(path.join(root, START_NOTE.en), 'Changed')
    const second = await copySandbox(root, temp)
    removeSandbox(root)
    expect(first).not.toBe(second)
    expect(isSandbox(first)).toBe(false)
    expect(await fs.readFile(path.join(first, START_NOTE.en), 'utf8')).toBe('Sample')
    expect(await fs.readFile(path.join(second, START_NOTE.en), 'utf8')).toBe('Changed')
  })

  it('keeps internal links in the saved copy after removing the sandbox', async () => {
    const root = await createSandbox('en', { source: await sampleSource(), temp })
    const sub = path.join(root, 'notes')
    await fs.mkdir(sub)
    await fs.symlink(path.join('..', START_NOTE.en), path.join(sub, 'relative.md'), 'file')
    await fs.symlink(path.join(root, START_NOTE.en), path.join(sub, 'absolute.md'), 'file')
    await fs.symlink(sub, path.join(root, 'shortcuts'), 'junction')
    await fs.symlink('later.md', path.join(sub, 'missing.md'), 'file')
    const copy = await copySandbox(root, temp)
    removeSandbox(root)
    await fs.writeFile(path.join(copy, START_NOTE.en), 'Changed in copy')
    for (const name of ['relative.md', 'absolute.md']) {
      const file = path.join(copy, 'notes', name)
      expect((await fs.lstat(file)).isSymbolicLink()).toBe(true)
      expect(await fs.readFile(file, 'utf8')).toBe('Changed in copy')
      expect(await fs.realpath(path.join(copy, 'shortcuts', name))).toBe(path.join(copy, START_NOTE.en))
    }
    expect(await fs.readlink(path.join(copy, 'notes', 'missing.md'))).toBe('later.md')
  })

  it('keeps external links pointed at their original targets without copying or granting access to their contents', async () => {
    const root = await createSandbox('en', { source: await sampleSource(), temp })
    const external = path.join(temp, 'external')
    await fs.mkdir(external)
    await fs.writeFile(path.join(external, 'outside.md'), 'Outside')
    await fs.symlink(external, path.join(root, 'outside'), 'junction')
    await fs.symlink(path.relative(root, path.join(external, 'outside.md')), path.join(root, 'relative.md'), 'file')
    const copy = await copySandbox(root, temp)
    removeSandbox(root)
    for (const name of ['outside', 'relative.md']) {
      expect((await fs.lstat(path.join(copy, name))).isSymbolicLink()).toBe(true)
      await expect(resolveInside(copy, name)).rejects.toMatchObject({ code: 'outside-workspace' })
    }
    expect(await fs.realpath(path.join(copy, 'relative.md'))).toBe(path.join(external, 'outside.md'))
    expect(await fs.realpath(path.join(copy, 'outside'))).toBe(external)
  })

  it('rejects the sandbox, its disposable parent and aliases of folders inside it before creating any copy', async () => {
    const root = await createSandbox('en', { source: await sampleSource(), temp })
    const sub = path.join(root, 'notes')
    const alias = path.join(temp, 'alias')
    await fs.mkdir(sub)
    await fs.symlink(sub, alias, 'junction')
    for (const destination of [root, sub, alias, path.dirname(root)]) {
      const before = await fs.readdir(destination)
      await expect(copySandbox(root, destination)).rejects.toThrow(/outside/)
      expect(await fs.readdir(destination)).toEqual(before)
    }
  })

  it('deletes a sandbox and nothing that is not one', async () => {
    const root = await createSandbox('en', { source: await sampleSource(), temp })
    removeSandbox(root)
    await expect(fs.stat(path.dirname(root))).rejects.toThrow()

    const folder = path.join(temp, 'notes', 'Stemma Sandbox')
    await fs.mkdir(folder, { recursive: true })
    expect(isSandbox(folder)).toBe(false)
    removeSandbox(folder)
    expect((await fs.stat(folder)).isDirectory()).toBe(true)
    expect(isSandbox(null)).toBe(false)
  })

  it('deletes at start the sandboxes of apps that are gone, and keeps those of apps still open', async () => {
    const source = await sampleSource()
    const mine = await createSandbox('en', { source, temp })
    const open = await createSandbox('en', { source, temp })
    const gone = await createSandbox('en', { source, temp })
    // A process that has ended, and one that is running: this test's parent.
    const ended = spawnSync(process.execPath, ['-e', '0']).pid
    await fs.writeFile(path.join(path.dirname(gone), 'stemma-sandbox.json'), JSON.stringify({ pid: ended }))
    await fs.writeFile(path.join(path.dirname(open), 'stemma-sandbox.json'), JSON.stringify({ pid: process.ppid }))
    // Named alike, but not made by Stemma.
    const other = path.join(temp, 'stemma-sandbox-other')
    await fs.mkdir(other)

    expect(removeLeftSandboxes(temp)).toEqual([gone])
    expect(isSandbox(mine)).toBe(true)
    expect(isSandbox(open)).toBe(true)
    await expect(fs.stat(path.dirname(gone))).rejects.toThrow()
    expect((await fs.stat(other)).isDirectory()).toBe(true)
  })

  it('tells what is inside a folder by its path', () => {
    const folder = path.join(temp, 'Stemma Sandbox')
    expect(isInsideFolder(folder, folder)).toBe(true)
    expect(isInsideFolder(folder, path.join(folder, '..notes'))).toBe(true)
    expect(isInsideFolder(folder, path.join(folder, 'D Code and notebooks/08 Running code', 'greet.py'))).toBe(true)
    expect(isInsideFolder(folder, path.join(temp, 'Stemma Sandbox 2'))).toBe(false)
    expect(isInsideFolder(folder, temp)).toBe(false)
  })

  it('forgets the file history of a sandbox that was left', async () => {
    const folder = path.join(temp, 'history')
    const history = new FileHistory({ folder, intervalMs: 0, keepMs: 60_000, keepCount: 10 })
    await history.record('/sandbox', 'a.md', 'text', Date.now())
    await history.record('/vault', 'a.md', 'text', Date.now())
    history.forget('/sandbox')
    expect(await history.list('/sandbox', 'a.md')).toEqual([])
    expect(await history.list('/vault', 'a.md')).toHaveLength(1)
  })
})

describe.each(LANGUAGES)('the samples in %s', (language) => {
  const root = path.join(SOURCE, language)

  it('link from home to the learning path and from there to every exercise note once', async () => {
    const files = await filesIn(root)
    const home = START_NOTE[language]
    const route = LEARNING_PATH[language]
    const targets = (note: string, text: string) =>
      findWikiLinks(text).map((link) => resolveWikiTarget(link.target, note, files))
    const practices = files.filter((file) => /\/(Exercises|练习) - .*\.md$/.test(file))
    expect(practices.length).toBeGreaterThan(30)
    const links = targets(home, await fs.readFile(path.join(root, home), 'utf8'))
    expect(links).toContain(route)
    expect(links.some((target) => target && practices.includes(target))).toBe(true)
    const text = await fs.readFile(path.join(root, route), 'utf8')
    expect(text).toContain('%%exercise-progress%%')
    const onRoute = targets(route, text).filter((target) => target && practices.includes(target))
    expect(onRoute.sort()).toEqual(practices.sort())
  })

  it('keeps worked examples together and lists each one exactly once in the index', async () => {
    const files = await filesIn(root)
    const index = language === 'en' ? '00 Worked examples/Worked example index.md' : '00 综合样例/综合样例索引.md'
    const examples = files.filter((file) => /^00 [^/]+\/\d\d .*\.md$/.test(file))
    const targets = async (file: string) => findWikiLinks(await fs.readFile(path.join(root, file), 'utf8'))
      .map((link) => resolveWikiTarget(link.target, file, files))
    expect(examples.length).toBeGreaterThanOrEqual(12)
    for (const entry of [START_NOTE[language], LEARNING_PATH[language]]) expect(await targets(entry)).toContain(index)
    expect((await targets(index)).filter((file) => file?.startsWith('00 '))).toEqual(examples)
    for (const example of examples) {
      const links = await targets(example)
      expect(links, example).toContain(index)
      expect(links.some((file) => file && /\/(Exercises|练习) - /.test(file)), example).toBe(true)
    }
  })

  it('matches the learning path groups to the tree and keeps all feature numbers unique', async () => {
    const groups = (await fs.readdir(root, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name).sort()
    expect(groups.map((group) => group.split(' ')[0])).toEqual(['00', 'A', 'B', 'C', 'D', 'E', 'F'])
    const route = await fs.readFile(path.join(root, LEARNING_PATH[language]), 'utf8')
    expect(route.split(/\r?\n/).filter((line) => line.startsWith('## '))).toEqual(groups.slice(1).map((g) => '## ' + g))
    const numbers = async (lang: SandboxLanguage) => {
      const entries = await fs.readdir(path.join(SOURCE, lang), { withFileTypes: true, recursive: true })
      return entries.filter((entry) => entry.isDirectory() && /^\d\d /.test(entry.name) && !entry.name.startsWith('00 '))
        .map((entry) => path.basename(entry.parentPath)[0] + entry.name.slice(0, 2)).sort()
    }
    const topics = await numbers(language)
    expect(topics).toEqual(await numbers('en'))
    expect(new Set(topics.map((topic) => topic.slice(1))).size).toBe(topics.length)
    const { folder } = JSON.parse(await fs.readFile(path.join(root, '.obsidian/templates.json'), 'utf8'))
    expect((await fs.readdir(path.join(root, folder))).length).toBeGreaterThan(0)
  })

  it('link only to files, folders and headings that exist', async () => {
    const files = await filesIn(root)
    const broken: string[] = []
    for (const note of files.filter((file) => file.endsWith('.md'))) {
      const text = await fs.readFile(path.join(root, note), 'utf8')
      for (const link of findWikiLinks(text)) {
        if (NEW_NOTES.has(link.target)) continue
        const target = resolveWikiTarget(link.target, note, files)
        if (target === null) {
          broken.push(`${note}: [[${link.target}]]`)
          continue
        }
        if (link.heading && target.endsWith('.md')) {
          const linked = await fs.readFile(path.join(root, target), 'utf8')
          if (lineOfSubpath(linked, link.heading) === null) broken.push(`${note}: [[${link.target}#${link.heading}]]`)
        }
        // A function or lines of a code file, or a cell of a notebook.
        if (link.heading && previewKind(target) === 'code') {
          const linked = await fs.readFile(path.join(root, target), 'utf8')
          if (codeRange(target, linked, link.heading) === null) broken.push(`${note}: [[${link.target}#${link.heading}]]`)
        }
        if (link.heading && previewKind(target) === 'notebook') {
          const linked = await fs.readFile(path.join(root, target), 'utf8')
          const cells = (JSON.parse(linked) as { cells: unknown[] }).cells.length
          if (notebookCell(linked, link.heading, cells) === null) broken.push(`${note}: [[${link.target}#${link.heading}]]`)
        }
      }
      for (const link of findMarkdownLinks(text)) {
        if (resolveMarkdownAddress(link.address, note, files) !== null) continue
        const dir = markdownPath(link.address, note)
        if (!dir || !(await fs.stat(path.join(root, dir)).catch(() => null))?.isDirectory()) {
          broken.push(`${note}: (${link.address})`)
        }
      }
    }
    expect(broken).toEqual([])
  })

  it('have notebooks that read as JSON', async () => {
    const notebooks = (await filesIn(root)).filter((file) => file.endsWith('.ipynb'))
    expect(notebooks).toHaveLength(7)
    for (const [file, name, language, results] of [
      ['BinarySearch.ipynb', 'xcpp20', 'cpp', ['2', '6']],
      ['Memory.ipynb', 'xc11', 'c', ['42', '7']]
    ] as const) {
      const sample = notebooks.find((entry) => entry.endsWith(file))!
      const parsed = JSON.parse(await fs.readFile(path.join(root, sample), 'utf8'))
      expect(parsed.metadata.kernelspec).toMatchObject({ name, language })
      expect(parsed.cells.flatMap((cell: { outputs?: { text: string }[] }) => cell.outputs?.map((o) => o.text.trim()) ?? [])).toEqual(results)
    }
    const java = notebooks.find((file) => file.endsWith('Steps.ipynb'))!
    expect(JSON.parse(await fs.readFile(path.join(root, java), 'utf8')).metadata.kernelspec)
      .toMatchObject({ language: 'java', name: 'stemma-jshell' })
    for (const notebook of notebooks) {
      const parsed = JSON.parse(await fs.readFile(path.join(root, notebook), 'utf8')) as { nbformat: number }
      expect(parsed.nbformat).toBe(4)
    }
  })
})
