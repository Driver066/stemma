import { expect, it, vi } from 'vitest'
import { KernelQueue } from '../../src/main/kernelQueue'
import { emptyNotebook, nativeNotebook, withKernel } from '../../src/shared/notebook'

it('reads native language tags and versioned names even in older notebooks', () => {
  const notebook = emptyNotebook()
  expect(nativeNotebook(notebook)).toBeNull()
  for (const language of ['cpp', 'C++', 'C++17']) {
    expect(nativeNotebook(withKernel(notebook, { name: 'custom', display: 'Course', language }))).toBe('cpp')
  }
  notebook.metadata = { kernelspec: { name: 'xc23-omp' } }
  expect(nativeNotebook(notebook)).toBe('c')
  notebook.metadata = { language_info: { name: 'C' } }
  expect(nativeNotebook(notebook)).toBe('c')
})

it('sends cells once in order and cancels unsent cells after a failure', () => {
  const send = vi.fn()
  const events = vi.fn()
  const queue = new KernelQueue(send, events)
  for (const id of ['a', 'b', 'c']) queue.execute({ id, op: 'execute', code: id })
  expect(send).toHaveBeenCalledTimes(1)
  queue.finish('a', 'ok')
  queue.finish('a', 'ok')
  expect(send).toHaveBeenCalledTimes(2)
  queue.finish('b', 'error')
  expect(events).toHaveBeenCalledWith({ id: 'c', type: 'done', status: 'aborted' })
  queue.execute({ id: 'd', op: 'execute', code: 'd' })
  expect(send.mock.calls.map(([command]) => command.id)).toEqual(['a', 'b', 'd'])
})

it('forgets an unfinished request on restart even when only the running kernel identified itself as C++', () => {
  const send = vi.fn()
  const events = vi.fn()
  const queue = new KernelQueue(send, events)
  queue.execute({ op: 'execute', id: 'old', code: 'sleep(5);' })
  queue.execute({ op: 'execute', id: 'waiting', code: 'x++;' })
  queue.reset()
  queue.execute({ op: 'execute', id: 'new', code: 'int x = 1;' })
  queue.finish('old', 'error')
  expect(send.mock.calls.map(([command]) => command.id)).toEqual(['old', 'new'])
  expect(events).toHaveBeenCalledWith({ id: 'waiting', type: 'done', status: 'aborted' })
})
