export interface NativeConsole {
  language: 'cpp' | 'c'
  kernel: string
  root: string
  python: string
}

export interface PythonPrompt {
  root: string
  pythonPath: string
  folder: string
}

export type TerminalMode = 'jshell' | NativeConsole | PythonPrompt

/** What a terminal sends the page: what the shell printed, or that it ended. */
export type TerminalEvent =
  | { kind: 'data'; id: number; data: string }
  | { kind: 'exit'; id: number; code: number }
