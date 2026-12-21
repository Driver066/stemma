import type { KernelMessage } from '../shared/kernel'

type Request = { op: 'execute'; id: string; code: string }

/**
 * Some kernels discard the rest of a batch on error without publishing idle
 * for the discarded requests. Keep those requests here until the preceding
 * one has both replied and finished publishing its output.
 */
export class KernelQueue {
  private active: string | null = null
  private waiting: Request[] = []

  constructor(private send: (request: Request) => void, private emit: (message: KernelMessage) => void) {}

  execute(request: Request): void {
    if (this.active !== null) this.waiting.push(request)
    else {
      this.active = request.id
      this.send(request)
    }
  }

  finish(id: string, status: string): void {
    if (id !== this.active) return
    this.active = null
    if (status !== 'ok') return this.cancel()
    const next = this.waiting.shift()
    if (next) this.execute(next)
  }

  reset(): void {
    this.active = null
    this.cancel()
  }

  cancel(): void {
    for (const { id } of this.waiting.splice(0)) this.emit({ type: 'done', id, status: 'aborted' })
  }
}
