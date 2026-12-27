import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { PassThrough } from 'node:stream'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'

const runner = vi.hoisted(() => ({ locate: vi.fn<(command: string) => Promise<string | null>>() }))
const children = vi.hoisted(() => ({ spawned: [] as unknown[] }))

vi.mock('../../src/main/runner', () => ({
  environment: async () => ({ PATH: '/usr/bin' }),
  findTools: async () => ({ python: { path: null } }),
  locate: runner.locate
}))

vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawn: (_file: string, args: string[]) => {
    const child = Object.assign(new EventEmitter(), {
      args,
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn()
    })
    children.spawned.push(child)
    return child
  }
}))

const { cCommand, notebookCommand, fallbackFlags, sendToServer, startServer, stopServer, stopServers } = await import('../../src/main/languageServers')

type FakeChild = EventEmitter & { args: string[]; stdin: PassThrough; kill: ReturnType<typeof vi.fn> }

function host(root = '/work'): { root: string; settings: typeof DEFAULT_SETTINGS; send: () => void; exited: ReturnType<typeof vi.fn<(language: string, crashed: boolean) => void>> } {
  return { root, settings: DEFAULT_SETTINGS, send: () => undefined, exited: vi.fn<(language: string, crashed: boolean) => void>() }
}

describe('fallbackFlags', () => {
  it('keeps the options that matter for reading code, with a standard', () => {
    expect(fallbackFlags('-std=c++20 -O2 -Wall -Iinclude -DDEBUG')).toEqual(['-std=c++20', '-Iinclude', '-DDEBUG'])
    expect(fallbackFlags('-O2 -Wall')).toEqual(['-std=c++17'])
    expect(fallbackFlags('')).toEqual(['-std=c++17'])
  })

  it('keeps the value of an option written apart from it, and quoted paths whole', () => {
    expect(fallbackFlags('-I include -isystem /opt/sdk -D DEBUG -O2')).toEqual([
      '-std=c++17',
      '-I',
      'include',
      '-isystem',
      '/opt/sdk',
      '-D',
      'DEBUG'
    ])
    expect(fallbackFlags('-std=c++20 -I"My Headers" -I \'/a b/c\'')).toEqual([
      '-std=c++20',
      '-IMy Headers',
      '-I',
      '/a b/c'
    ])
    expect(fallbackFlags('-O2 -I')).toEqual(['-std=c++17'])
  })

  it('gives C files a C standard', () => {
    expect(fallbackFlags('-O2 -Iinc', '-std=c17')).toEqual(['-std=c17', '-Iinc'])
    expect(cCommand('/w/hw/a.c', '-std=c11 -Wall -DN=3')).toEqual({
      workingDirectory: '/w/hw',
      compilationCommand: ['clang', '-xc', '-std=c11', '-DN=3', '/w/hw/a.c']
    })
  })
})

describe('sendToServer', () => {
  beforeEach(() => {
    stopServers()
    children.spawned.length = 0
    runner.locate.mockReset()
  })

  function written(child: FakeChild): unknown[] {
    const text = String(child.stdin.read() ?? '')
    return text
      .split(/Content-Length: \d+\r\n\r\n/)
      .filter(Boolean)
      .map((body) => JSON.parse(body) as unknown)
  }

  function didOpen(file: string): string {
    return JSON.stringify({
      jsonrpc: '2.0',
      method: 'textDocument/didOpen',
      params: { textDocument: { uri: pathToFileURL(file).href, languageId: 'cpp', version: 1, text: '' } }
    })
  }

  it('tells clangd to read a C file as C, unless the folder says how to compile it', async () => {
    runner.locate.mockResolvedValue('/usr/bin/clangd')
    const root = mkdtempSync(path.join(os.tmpdir(), 'stemma-clangd-'))
    mkdirSync(path.join(root, 'hw'))
    mkdirSync(path.join(root, 'built'))
    writeFileSync(path.join(root, 'built', 'compile_flags.txt'), '-std=c99\n')
    await startServer(1, 'cpp', host(root))
    const child = children.spawned[0] as FakeChild

    const file = path.join(root, 'hw', 'a.c')
    sendToServer(1, 'cpp', didOpen(file))
    const [change, open] = written(child) as [{ method: string; params: { settings: unknown } }, { method: string }]
    expect(change.method).toBe('workspace/didChangeConfiguration')
    expect(change.params.settings).toEqual({
      compilationDatabaseChanges: { [file]: cCommand(file, DEFAULT_SETTINGS.cFlags) }
    })
    expect(open.method).toBe('textDocument/didOpen')

    sendToServer(1, 'cpp', didOpen(path.join(root, 'hw', 'b.cpp')))
    sendToServer(1, 'cpp', didOpen(path.join(root, 'built', 'c.c')))
    expect((written(child) as { method: string }[]).map((message) => message.method)).toEqual([
      'textDocument/didOpen',
      'textDocument/didOpen'
    ])
  })

  it('uses only the selected drivers for loose files and keeps project and notebook commands', async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'stemma-clangd-'))
    const c = path.join(root, 'C tools', 'gcc')
    const cpp = path.join(root, 'C++ tools', 'g++')
    const driver = (p: string) => p.split(path.sep).join('/')
    const which = host(root)
    which.settings = { ...DEFAULT_SETTINGS, cCompiler: c, cppCompiler: cpp, cppFlags: '-std=c++20 -O2 -I inc' }
    runner.locate.mockImplementation(async (name) => name === 'clangd' ? '/bin/clangd' : name)
    await startServer(1, 'cpp', which)
    const child = children.spawned[0] as FakeChild
    expect(child.args).toContain('--query-driver=' + driver(c) + ',' + driver(cpp))
    // Configuring diagnostics alone doesn't tell clangd how to compile the file.
    writeFileSync(path.join(root, '.clangd'), 'Diagnostics: { UnusedIncludes: Strict }\n')
    for (const ext of ['c', 'cpp', 'cc', 'cxx', 'hpp', 'h']) {
      const file = path.join(root, 'a.' + ext)
      sendToServer(1, 'cpp', didOpen(file))
      const [change, open] = written(child)
      const command = ext === 'c' ? [driver(c), '-xc', '-std=c17', file] : [driver(cpp), '-xc++', '-std=c++20', '-I', 'inc', file]
      expect(change).toMatchObject({ params: { settings: { compilationDatabaseChanges: { [file]: { compilationCommand: command } } } } })
      expect(open).toMatchObject({ method: 'textDocument/didOpen' })
    }
    const book = path.join(root, 'a.ipynb.stemma.xcpp17.cpp')
    sendToServer(1, 'cpp', didOpen(book))
    expect(written(child)[0]).toMatchObject({ params: { settings: { compilationDatabaseChanges: { [book]: notebookCommand(book) } } } })
    mkdirSync(path.join(root, 'build'))
    writeFileSync(path.join(root, 'build', 'compile_commands.json'), '[]')
    sendToServer(1, 'cpp', didOpen(path.join(root, 'a.cpp')))
    expect(written(child)).toMatchObject([{ method: 'textDocument/didOpen' }])
  })

  it('never treats a compiler path as a comma-separated list or a driver glob', async () => {
    const which = host()
    which.settings = { ...DEFAULT_SETTINGS, cppCompiler: '/opt/*/g++', cCompiler: '/opt/one,two/gcc' }
    runner.locate.mockImplementation(async (name) => name === 'clangd' ? '/bin/clangd' : name)
    await startServer(1, 'cpp', which)
    expect((children.spawned[0] as FakeChild).args.some((a) => a.startsWith('--query-driver='))).toBe(false)
  })

  it('lets clangd find a compilation database configured above the open folder', async () => {
    const project = mkdtempSync(path.join(os.tmpdir(), 'stemma-clangd-'))
    const root = path.join(project, 'src')
    mkdirSync(root)
    mkdirSync(path.join(project, 'out'))
    writeFileSync(path.join(project, 'out', 'compile_commands.json'), '[]')
    writeFileSync(path.join(project, '.clangd'), 'Diagnostics: { UnusedIncludes: Strict }\n---\nCompileFlags:\n  CompilationDatabase: out\n')
    const which = host(root)
    which.settings = { ...DEFAULT_SETTINGS, cppCompiler: path.join(project, 'g++') }
    runner.locate.mockImplementation(async (name) => name === 'clangd' ? '/bin/clangd' : name)
    await startServer(1, 'cpp', which)
    const child = children.spawned[0] as FakeChild
    for (const file of ['main.cpp', 'util.c', 'header.hpp']) {
      sendToServer(1, 'cpp', didOpen(path.join(root, file)))
      expect(written(child)).toMatchObject([{ method: 'textDocument/didOpen' }])
    }
  })

  it('leaves a C file alone when a folder above the open one says how to compile it', async () => {
    runner.locate.mockResolvedValue('/usr/bin/clangd')
    const project = mkdtempSync(path.join(os.tmpdir(), 'stemma-clangd-'))
    mkdirSync(path.join(project, 'src'))
    writeFileSync(path.join(project, 'compile_commands.json'), '[]\n')
    await startServer(1, 'cpp', host(path.join(project, 'src')))
    const child = children.spawned[0] as FakeChild
    sendToServer(1, 'cpp', didOpen(path.join(project, 'src', 'main.c')))
    expect((written(child) as { method: string }[]).map((message) => message.method)).toEqual(['textDocument/didOpen'])
  })
})

describe('startServer', () => {
  beforeEach(() => {
    stopServers()
    children.spawned.length = 0
    runner.locate.mockReset()
  })

  it('does not start a server whose program was still being looked for when servers stopped', async () => {
    let found: (path: string) => void = () => undefined
    runner.locate.mockReturnValue(new Promise((resolve) => (found = resolve)))
    const starting = startServer(1, 'cpp', host())
    await vi.waitFor(() => expect(runner.locate).toHaveBeenCalled())
    stopServers()
    found('/usr/bin/clangd')
    await expect(starting).rejects.toThrow()
    expect(children.spawned).toHaveLength(0)
  })

  it('discards an in-flight clangd start when the compiler changes', async () => {
    let found: (path: string) => void = () => undefined
    runner.locate.mockReturnValue(new Promise((resolve) => (found = resolve)))
    const starting = startServer(1, 'cpp', host())
    await vi.waitFor(() => expect(runner.locate).toHaveBeenCalled())
    stopServer('cpp')
    found('/usr/bin/clangd')
    await expect(starting).rejects.toThrow()
    expect(children.spawned).toHaveLength(0)
  })

  it('tells a crash apart from a stop', async () => {
    runner.locate.mockResolvedValue('/usr/bin/clangd')
    const first = host()
    await startServer(1, 'cpp', first)
    ;(children.spawned[0] as FakeChild).emit('exit', 1)
    expect(first.exited).toHaveBeenCalledWith('cpp', true)

    const second = host()
    await startServer(1, 'cpp', second)
    stopServer('cpp')
    expect(second.exited).toHaveBeenCalledWith('cpp', false)
  })

  it('keeps a server for each window, which stop on their own', async () => {
    runner.locate.mockResolvedValue('/usr/bin/clangd')
    const first = host('/work/a')
    const second = host('/work/b')
    await startServer(1, 'cpp', first)
    await startServer(2, 'cpp', second)
    expect(children.spawned).toHaveLength(2)
    stopServers(1)
    expect(first.exited).toHaveBeenCalledWith('cpp', false)
    expect(second.exited).not.toHaveBeenCalled()
    expect((children.spawned[1] as FakeChild).kill).not.toHaveBeenCalled()
  })

  it('treats a broken pipe to the server as its end', async () => {
    runner.locate.mockResolvedValue('/usr/bin/clangd')
    const which = host()
    await startServer(1, 'cpp', which)
    const child = children.spawned[0] as FakeChild
    child.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }))
    expect(child.kill).toHaveBeenCalled()
    expect(which.exited).toHaveBeenCalledWith('cpp', true)
    expect(which.exited).toHaveBeenCalledTimes(1)
  })
})

it('scopes language standards to the virtual notebook and ignores arbitrary names', () => {
  expect(notebookCommand('a.ipynb.stemma.xcpp20.cpp')?.compilationCommand).toContain('-std=c++20')
  expect(notebookCommand('a.ipynb.stemma.xc11.c')?.compilationCommand).toContain('-std=c11')
  expect(notebookCommand('a.ipynb.stemma.xc23-omp.c')?.compilationCommand).toContain('-fopenmp')
  expect(notebookCommand('a.ipynb.stemma.xcpp17.c')).toBeNull()
  expect(notebookCommand('a.ipynb.stemma.custom.cpp')).toBeNull()
})
