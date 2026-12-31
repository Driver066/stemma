import { afterEach, describe, expect, it, vi } from 'vitest'

const spawn = vi.hoisted(() => vi.fn())
vi.mock('node:child_process', () => ({ spawn }))
vi.mock('../../src/main/runner', () => ({
  findTool: vi.fn(async () => ({ command: 'python3', path: '/usr/bin/python3' })),
  environment: vi.fn(async () => ({})),
  killTree: vi.fn()
}))

import { findTool } from '../../src/main/runner'
import { startKernel, stopKernel } from '../../src/main/kernels'
import type { KernelContext } from '../../src/main/kernels'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'

function context(resolve: KernelContext['resolve']): KernelContext {
  return {
    resolve,
    settings: DEFAULT_SETTINGS,
    messages: { notFound: (command) => command, missing: (python) => python, failedToStart: (message) => message },
    send: vi.fn()
  }
}

afterEach(() => spawn.mockReset())

describe('startKernel', () => {
  it('does not start a kernel for a notebook closed while it was still looking', async () => {
    let found: (file: string) => void = () => undefined
    const start = startKernel(
      { session: 'one', path: 'a.ipynb', kernelName: 'python3' },
      context(() => new Promise((resolve) => (found = resolve)))
    )
    stopKernel('one')
    found('/work/a.ipynb')
    await start
    expect(spawn).not.toHaveBeenCalled()
  })

  it('keeps only the newest of two starts of the same notebook', async () => {
    const waiting: ((file: string) => void)[] = []
    const looking = context(() => new Promise((resolve) => waiting.push(resolve)))
    const first = startKernel({ session: 'two', path: 'b.ipynb', kernelName: 'python3' }, looking)
    const second = startKernel({ session: 'two', path: 'b.ipynb', kernelName: 'python3' }, looking)
    for (const resolve of waiting) resolve('/work/b.ipynb')
    // The child is a stand-in; only whether it was spawned matters here.
    spawn.mockReturnValue({ on: vi.fn(), once: vi.fn(), stdin: null, stdout: null, stderr: null })
    await Promise.all([first, second])
    expect(findTool).toHaveBeenCalledWith('python', looking.settings.pythonPath)
    expect(spawn).toHaveBeenCalledTimes(1)
    stopKernel('two')
  })
})
