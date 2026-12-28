import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cppreferenceNames, parseInventory, searchDocs } from '../../src/shared/docs'
import type { DocsEvent } from '../../src/shared/docs'
import { CPPREFERENCE_ZH_ZIP, docsFile, inspectPackage, installDocs, listDocs, removeDocs, searchAllDocs, stopDocs, unzip } from '../../src/main/docs'
import type { DocsHost } from '../../src/main/docs'
import { cppreferenceZhZip, cppreferenceZip, pythonDocsZip, zipFiles } from '../zipFiles'

describe('reading the indexes', () => {
  it('reads a Sphinx inventory, keeping Python names and page titles', () => {
    expect(
      parseInventory(
        [
          'math.sqrt py:function 1 library/math.html#$ -',
          'json py:module 0 library/json.html#module-$ -',
          'library/json std:doc -1 library/json.html json — JSON encoder and decoder',
          'tut-intro std:label -1 tutorial/index.html#$ Introduction',
          'Py_None c:var 1 c-api/none.html#c.$ -'
        ].join('\n')
      )
    ).toEqual([
      { name: 'math.sqrt', kind: 'function', path: 'library/math.html#math.sqrt' },
      { name: 'json', kind: 'module', path: 'library/json.html#module-json' },
      { name: 'json — JSON encoder and decoder', kind: 'page', path: 'library/json.html' },
      { name: 'Py_None', kind: 'c var', path: 'c-api/none.html#c.Py_None' }
    ])
  })

  it('reads the names in a cppreference title', () => {
    expect(cppreferenceNames('std::sin, std::sinf, std::sinl - cppreference.com')).toEqual(['std::sin', 'std::sinf', 'std::sinl'])
    expect(cppreferenceNames('std::map<Key,T,Compare,Allocator>::insert - cppreference.com')).toEqual([
      'std::map<Key,T,Compare,Allocator>::insert'
    ])
    expect(cppreferenceNames('cppreference.com')).toEqual(['cppreference.com'])
  })

  it('finds names as typed first, then by their last part, start and anywhere', () => {
    const entries = [
      { name: 'math.sqrt', kind: 'function', path: 'a' },
      { name: 'cmath.sqrt', kind: 'function', path: 'b' },
      { name: 'sqrt', kind: 'C', path: 'c' },
      { name: 'std::sqrt', kind: 'C++', path: 'd' },
      { name: 'math.isqrt', kind: 'function', path: 'e' },
      { name: 'sqrt page', kind: 'page', path: 'f' }
    ]
    expect(searchDocs(entries, 'sqrt').map((entry) => entry.path)).toEqual(['c', 'a', 'd', 'b', 'f', 'e'])
    expect(searchDocs(entries, 'MATH.SQRT').map((entry) => entry.path)).toEqual(['a', 'b'])
    expect(searchDocs(entries, '  ')).toEqual([])
  })
})

describe('installing documentation', () => {
  let base: string
  let events: DocsEvent[]
  let host: DocsHost
  let responses: Map<string, Response>

  beforeEach(async () => {
    base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-docs-'))
    events = []
    responses = new Map()
    host = {
      root: path.join(base, 'docs'),
      language: () => 'en',
      python: async () => null,
      fetch: async (url) => responses.get(url) ?? new Response('missing', { status: 404 }),
      send: (event) => events.push(event)
    }
  })

  afterEach(async () => {
    await fs.rm(base, { recursive: true, force: true })
  })

  it('keeps the Python reference and search index separate per interpreter series', async () => {
    for (const series of ['3.10', '3.12']) {
      const file = path.join(base, series + '.zip')
      await fs.writeFile(file, pythonDocsZip(series))
      host.pythonRuntime = { path: 'python', version: series + '.1', series }
      await installDocs(host, 'python', file)
      const source = (await listDocs(host)).find((s) => s.id === 'python')
      expect(source?.installed?.version).toContain(series)
      expect(source?.runtimeVersion).toBe(series + '.1')
    }
    await removeDocs(host, 'python')
    host.pythonRuntime = { path: 'python', version: '3.10.1', series: '3.10' }
    expect((await listDocs(host)).find((s) => s.id === 'python')?.installed?.version).toContain('3.10')
    expect((await searchAllDocs(host, 'sqrt', 'python')).length).toBeGreaterThan(0)
  })

  it('downloads the Python documentation, falls back to the short version, and indexes it', async () => {
    host.python = async () => process.execPath // Answers the version script with an error, so no version is known.
    const zip = pythonDocsZip('3.13')
    responses.set('https://docs.python.org/3.13/archives/python-3.13-docs-html.zip', new Response(new Uint8Array(zip), { headers: { 'content-length': String(zip.length) } }))
    await installDocs(host, 'python')
    expect(events.at(-1)).toEqual({ id: 'python', kind: 'done' })
    const [python, cpp] = await listDocs(host)
    expect(python.installed).toMatchObject({ version: '3.13', language: 'en', start: 'index.html', entrances: [], entries: 4 })
    expect(cpp.installed).toBeNull()
    expect((await searchAllDocs(host, 'sqrt')).map((hit) => [hit.id, hit.name, hit.path])).toEqual([
      ['python', 'math.sqrt', 'library/math.html#math.sqrt']
    ])
    expect(await fs.readFile(docsFile(host, 'python', ['library', 'math.html']) as string, 'utf8')).toContain('square root')
  })

  it('installs cppreference from a zip picked by hand, and removes it again', async () => {
    const file = path.join(base, 'html-book-20250101.zip')
    await fs.writeFile(file, cppreferenceZip())
    await installDocs(host, 'cpp', file)
    expect(events.at(-1)).toEqual({ id: 'cpp', kind: 'done' })
    const cpp = (await listDocs(host))[1]
    expect(cpp.installed).toMatchObject({
      version: 'html-book-20250101',
      language: 'en',
      start: 'reference/en/index.html',
      // The C++ and C references open each at its own start, not at whichever page comes first.
      entrances: [
        { part: 'cpp', path: 'reference/en/cpp.html' },
        { part: 'c', path: 'reference/en/c.html' }
      ],
      entries: 9
    })
    expect((await searchAllDocs(host, 'sqrt', 'cpp')).map((hit) => [hit.name, hit.kind, hit.path])).toEqual([
      ['sqrt', 'C', 'reference/en/c/numeric/math/sqrt.html'],
      ['sqrtf', 'C', 'reference/en/c/numeric/math/sqrt.html'],
      ['sqrtl', 'C', 'reference/en/c/numeric/math/sqrt.html']
    ])
    expect((await searchAllDocs(host, 'vector')).map((hit) => hit.name)).toEqual(['std::vector'])
    await removeDocs(host, 'cpp')
    expect((await listDocs(host))[1].installed).toBeNull()
    expect(await searchAllDocs(host, 'vector')).toEqual([])
  })

  it('finds both references in existing installations, even when the saved start is C', async () => {
    const folder = path.join(host.root, 'cpp')
    for (const prefix of ['reference/en', 'en', '']) {
      const files = path.join(folder, 'files', prefix)
      await fs.mkdir(files, { recursive: true })
      const cpp = path.posix.join(prefix, 'cpp.html')
      const c = path.posix.join(prefix, 'c.html')
      await fs.writeFile(path.join(files, 'cpp.html'), 'C++')
      await fs.writeFile(path.join(files, 'c.html'), 'C')
      const manifest = { id: 'cpp', version: '20250209', start: c, size: 4, entries: 2 }
      await fs.writeFile(path.join(folder, 'manifest.json'), JSON.stringify(manifest))
      expect((await listDocs(host))[1].installed?.entrances).toEqual([
        { part: 'cpp', path: cpp },
        { part: 'c', path: c }
      ])
      await removeDocs(host, 'cpp')
    }
  })

  it('downloads the Python documentation in Chinese when the interface is in Chinese', async () => {
    host.language = () => 'zh'
    host.python = async () => process.execPath
    const english = pythonDocsZip('3.13')
    const chinese = pythonDocsZip('3.13', 'zh-CN')
    responses.set('https://docs.python.org/3.13/archives/python-3.13-docs-html.zip', new Response(new Uint8Array(english)))
    responses.set('https://docs.python.org/zh-cn/3.13/archives/python-3.13-docs-html.zip', new Response(new Uint8Array(chinese)))
    await installDocs(host, 'python')
    expect(events.at(-1)).toEqual({ id: 'python', kind: 'done' })
    expect((await listDocs(host))[0].installed).toMatchObject({ version: '3.13', language: 'zh' })

    // A set from before languages were told apart says its language from its pages.
    const manifest = path.join(host.root, 'python', 'manifest.json')
    const { language: _language, ...older } = JSON.parse(await fs.readFile(manifest, 'utf8')) as Record<string, unknown>
    await fs.writeFile(manifest, JSON.stringify(older))
    expect((await listDocs(host))[0].installed?.language).toBe('zh')
  })

  it('falls back to English without a translation, and asked for Chinese only, keeps what is there', async () => {
    host.language = () => 'zh'
    host.python = async () => process.execPath
    responses.set('https://docs.python.org/3.13/archives/python-3.13-docs-html.zip', new Response(new Uint8Array(pythonDocsZip('3.13'))))
    await installDocs(host, 'python')
    expect((await listDocs(host))[0].installed).toMatchObject({ version: '3.13', language: 'en' })

    await installDocs(host, 'python', undefined, 'zh')
    expect(events.at(-1)).toMatchObject({ id: 'python', kind: 'failed', message: expect.stringContaining('no Chinese version') })
    const [python] = await listDocs(host)
    expect(python.installed).toMatchObject({ language: 'en' })
    expect(python.error).toMatch(/no Chinese version/)
  })

  it('downloads the Chinese cppreference from its mirror, with its C++ and C references', async () => {
    host.language = () => 'zh'
    responses.set(CPPREFERENCE_ZH_ZIP, new Response(new Uint8Array(cppreferenceZhZip())))
    await installDocs(host, 'cpp')
    expect(events.at(-1)).toEqual({ id: 'cpp', kind: 'done' })
    const cpp = (await listDocs(host))[1]
    expect(cpp.installed).toMatchObject({
      version: '20260502',
      language: 'zh',
      start: 'zh/index.html',
      entrances: [
        { part: 'cpp', path: 'zh/cpp.html' },
        { part: 'c', path: 'zh/c.html' }
      ]
    })
    expect((await searchAllDocs(host, 'vector')).map((hit) => [hit.name, hit.kind, hit.path])).toEqual([
      ['std::vector', 'C++', 'zh/cpp/container/vector.html']
    ])
  })

  it('stops a download that has stalled, and fails one whose stream breaks', async () => {
    let stalled: AbortSignal | undefined
    host.fetch = async (_url, signal) => {
      stalled = signal
      // One chunk, then nothing more, as from a server that stopped sending.
      return new Response(new ReadableStream({ start: (controller) => controller.enqueue(new Uint8Array([1, 2, 3])) }))
    }
    const install = installDocs(host, 'python')
    await expect.poll(() => stalled).toBeDefined()
    stopDocs('python')
    await install
    expect(stalled?.aborted).toBe(true)
    expect(events.at(-1)).toEqual({ id: 'python', kind: 'failed', message: 'Stopped.' })

    host.fetch = async () =>
      new Response(
        new ReadableStream({
          start: (controller) => {
            controller.enqueue(new Uint8Array([1, 2, 3]))
            controller.error(new Error('connection reset'))
          }
        })
      )
    await installDocs(host, 'python')
    expect(events.at(-1)).toMatchObject({ id: 'python', kind: 'failed', message: expect.stringContaining('connection reset') })
    expect((await listDocs(host))[0].installed).toBeNull()
  })

  it('says why a download failed, and keeps no half-made set', async () => {
    await installDocs(host, 'cpp')
    expect(events.at(-1)).toMatchObject({ id: 'cpp', kind: 'failed' })
    const cpp = (await listDocs(host))[1]
    expect(cpp.installed).toBeNull()
    expect(cpp.error).toMatch(/cppreference/)

    const wrong = path.join(base, 'notes.zip')
    await fs.writeFile(wrong, zipFiles({ 'notes.txt': 'hello' }))
    await installDocs(host, 'python', wrong)
    expect(events.at(-1)).toEqual({ id: 'python', kind: 'failed', message: 'This is not the Python documentation.' })
    expect(await fs.readdir(host.root)).toEqual([])
  })

  it('serves only files inside a set', () => {
    expect(docsFile(host, 'python', ['..', '..', 'secret'])).toBeNull()
    expect(docsFile(host, 'other', ['index.html'])).toBeNull()
    expect(docsFile(host, 'python', ['index.html'])).toBe(path.join(host.root, 'python', 'files', 'index.html'))
  })

  it('refuses an archive with a file outside its folder', async () => {
    const file = path.join(base, 'evil.zip')
    await fs.writeFile(file, zipFiles({ '../escaped.txt': 'no' }))
    await expect(unzip(file, path.join(base, 'out'))).rejects.toThrow(/outside|invalid relative path/)
    await expect(fs.stat(path.join(base, 'escaped.txt'))).rejects.toThrow()
  })
})

describe('inspectPackage', () => {
  const python = process.platform === 'win32' ? 'python' : 'python3'

  it('reads the signature and docstring of a name in an installed module', async () => {
    const doc = await inspectPackage(python, 'json.dumps', process.env)
    expect(doc).toMatchObject({ name: 'json.dumps', kind: 'function', module: 'json' })
    expect(doc?.signature).toMatch(/^\(obj, \*, skipkeys=False/)
    expect(doc?.doc).toMatch(/JSON formatted/)
    expect(await inspectPackage(python, 'json.no_such_name', process.env)).toBeNull()
    expect(await inspectPackage(python, 'os; import sys', process.env)).toBeNull()
    expect(await inspectPackage(null, 'json', process.env)).toBeNull()
  })
})
