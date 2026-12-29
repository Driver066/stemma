export type DebuggerName = 'pdb' | 'jdb' | 'gdb' | 'lldb'

export const debugCommands = {
  pdb: { next: 'next', step: 'step', locals: 'p locals()', stack: 'where', resume: 'continue' },
  jdb: { next: 'next', step: 'step', locals: 'locals', stack: 'where', resume: 'cont' },
  gdb: { next: 'next', step: 'step', locals: 'info locals', stack: 'backtrace', resume: 'continue' },
  lldb: { next: 'next', step: 'step', locals: 'frame variable', stack: 'thread backtrace', resume: 'continue' }
}

/** Only offer shortcuts at a debugger prompt. The program may itself be waiting for input. */
export function atDebugPrompt(tool: DebuggerName, tail: string, paused = false): boolean {
  if (tool === 'jdb') return /[^\n]*\[\d+\]\s*$/.test(tail)
  // Piped LLDB echoes commands but does not reliably emit an idle prompt.
  // Inspection commands stay paused until a resume/step or process exit.
  if (tool === 'lldb') {
    for (const line of tail.split(/\r?\n/)) {
      if (/^Process \d+ stopped|^Target \d+: .* stopped\./.test(line)) paused = true
      if (/^Process \d+ (?:resuming|exited|launched)|^\(lldb\) (?:run|continue|step|next|finish|quit)\b/.test(line)) paused = false
    }
    return paused || tail.trimEnd().endsWith('(lldb)')
  }
  return tail.trimEnd().endsWith(tool === 'pdb' ? '(Pdb)' : '(' + tool + ')')
}

// Keep the debugger command line bounded, including on Windows.
export const MAX_BREAKPOINTS = 128

export function breakpointLines(input: unknown): number[] | null {
  if (!Array.isArray(input) || !input.length || input.length > MAX_BREAKPOINTS) return null
  for (const line of input) {
    if (!Number.isSafeInteger(line) || line < 1 || line > 2147483647) return null
  }
  return [...new Set<number>(input)].sort((a, b) => a - b)
}
