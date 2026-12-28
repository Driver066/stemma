export type DebuggerName = 'pdb' | 'jdb' | 'gdb' | 'lldb'

export const debugCommands = {
  pdb: { next: 'next', step: 'step', locals: 'p locals()', stack: 'where', resume: 'continue' },
  jdb: { next: 'next', step: 'step', locals: 'locals', stack: 'where', resume: 'cont' },
  gdb: { next: 'next', step: 'step', locals: 'info locals', stack: 'backtrace', resume: 'continue' },
  lldb: { next: 'next', step: 'step', locals: 'frame variable', stack: 'thread backtrace', resume: 'continue' }
}

/** Only offer shortcuts at a debugger prompt. The program may itself be waiting for input. */
export function atDebugPrompt(tool: DebuggerName, tail: string): boolean {
  if (tool === 'jdb') return /(?:^|\n)(?:[^\n]*\[\d+\]|>)\s*$/.test(tail)
  return tail.trimEnd().endsWith(tool === 'pdb' ? '(Pdb)' : '(' + tool + ')')
}
