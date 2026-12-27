import type { NotebookOutput } from './notebook'

/** What a running kernel is, once it has started. */
export interface KernelInfo {
  /** The name of its kernel spec, such as "python3". */
  name: string
  /** The name to show, such as "Python 3 (ipykernel)". */
  display: string
  language: string
  /** The program the kernel runs in, such as its Python. */
  python: string
}

export type KernelState = 'starting' | 'idle' | 'busy' | 'restarting' | 'dead'

/** What a notebook's kernel says. */
export type KernelMessage =
  | { type: 'started'; kernel: KernelInfo }
  | { type: 'status'; state: KernelState }
  | { type: 'count'; id: string; count: number }
  | { type: 'output'; id: string; output: NotebookOutput }
  | { type: 'update'; id: string; output: NotebookOutput }
  | { type: 'clear'; id: string; wait: boolean }
  | { type: 'input'; id: string | null; prompt: string; password: boolean }
  /** Monotonic execution time at the kernel bridge, before UI delivery or rendering. */
  | { type: 'done'; id: string; status: 'ok' | 'error' | 'aborted'; durationMs?: number }
  /** The kernel could not start or a request failed; `message` says why, in the interface language. */
  | { type: 'fail'; message: string; missingPythonPackagesAt?: string }
  /** The kernel and its bridge are gone. */
  | { type: 'exit' }

/** A kernel's message, sent to the page for the notebook with that `session`. */
export type KernelEvent = { session: string } & KernelMessage

export interface KernelStart {
  /** Chosen by the page; names the kernel in later calls and in its events. */
  session: string
  /** The notebook's path in the workspace. Its kernel starts in the notebook's folder. */
  path: string
  /**
   * Set for a notebook that is not a file, such as the scratchpad's: its
   * kernel starts in the open folder, and `path` is not used.
   */
  inFolder?: boolean
  /** The kernel spec the notebook names, if any. */
  kernelName: string
  /** Require a compatible spec before submitting any C or C++ cells. */
  native?: 'c' | 'cpp'
  /**
   * A Python to run the kernel in, chosen in the notebook, in place of the
   * kernel spec. It needs ipykernel.
   */
  python?: string
}

/** The effective Python and its C/C++ kernels. A failed query differs from an empty list. */
export interface NativeKernelStatus {
  path: string | null
  kernels: string[] | null
}

/** A Jupyter kernel spec installed on the computer. */
export interface KernelSpecInfo {
  name: string
  display: string
  language: string
  /** The program its kernel runs, such as a Python. */
  program: string
  provider?: string
}
