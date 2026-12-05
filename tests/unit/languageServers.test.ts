import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'

const runner = vi.hoisted(() => ({ locate: vi.fn<() => Promise<string | null>>() }))
const children = vi.hoisted(() => ({ spawned: [] as unknown[] }))

vi.mock('../../src/main/runner', () => ({
  environment: async () => ({ PATH: '/usr/bin' }),
  findTools: async () => ({ python: { path: null } }),
  locate: runner.locate
}))

vi.mock('node:child_process', async (original) => ({
  ...(await original<typeof import('node:child_process')>()),
  spawn: () => {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn()
    })
    children.spawned.push(child)
    return child
  }
}))

const { fallbackFlags, startServer, stopServer, stopServers } = await import('../../src/main/languageServers')

type FakeChild = EventEmitter & { stdin: PassThrough; kill: ReturnType<typeof vi.fn> }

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
    const starting = startServer('cpp', host())
    await vi.waitFor(() => expect(runner.locate).toHaveBeenCalled())
    stopServers()
    found('/usr/bin/clangd')
    await expect(starting).rejects.toThrow()
    expect(children.spawned).toHaveLength(0)
  })

  it('tells a crash apart from a stop', async () => {
    runner.locate.mockResolvedValue('/usr/bin/clangd')
    const first = host()
    await startServer('cpp', first)
    ;(children.spawned[0] as FakeChild).emit('exit', 1)
    expect(first.exited).toHaveBeenCalledWith('cpp', true)

    const second = host()
    await startServer('cpp', second)
    stopServer('cpp')
    expect(second.exited).toHaveBeenCalledWith('cpp', false)
  })

  it('treats a broken pipe to the server as its end', async () => {
    runner.locate.mockResolvedValue('/usr/bin/clangd')
    const which = host()
    await startServer('cpp', which)
    const child = children.spawned[0] as FakeChild
    child.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }))
    expect(child.kill).toHaveBeenCalled()
    expect(which.exited).toHaveBeenCalledWith('cpp', true)
    expect(which.exited).toHaveBeenCalledTimes(1)
  })
})
