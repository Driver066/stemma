import path from 'node:path'
import type { DebuggerName } from '../shared/debugger'
import type { RunLanguage, Step } from '../shared/run'

interface DebugPlan {
  tool: DebuggerName
  steps: Step[]
  setup?: string
}

/** Reuse the ordinary run's build, classpath, flags and working directory. No shell involved. */
export function debugSteps(language: RunLanguage, line: number, steps: Step[], file: string, native?: { name: 'gdb' | 'lldb'; path: string }): DebugPlan | null {
  if (!Number.isSafeInteger(line) || line < 1 || line > 2147483647 || /[\r\n]/.test(file)) return null
  const run = steps.at(-1)
  if (!run) return null
  if (language === 'python') {
    const setup = line === 1 ? [] : ['-c', 'break ' + line, '-c', 'continue']
    return { tool: 'pdb', steps: [{ command: run.command, args: ['-u', '-m', 'pdb', ...setup, './' + file] }] }
  }
  const compile = steps[0]
  if (compile === run) return null
  if (language === 'java') {
    const main = run.args.at(-1)
    const cp = run.args.indexOf('-cp')
    if (!main || /[\r\n\s]/.test(main) || cp < 0) return null
    const command = path.join(path.dirname(run.command), process.platform === 'win32' ? 'jdb.exe' : 'jdb')
    const source = compile.args.indexOf('-sourcepath')
    return {
      tool: 'jdb', setup: `stop at ${main}:${line}\nrun\n`,
      steps: [
        { ...compile, args: ['-g', ...compile.args] },
        { command, args: ['-classpath', run.args[cp + 1], ...(source < 0 ? [] : ['-sourcepath', compile.args[source + 1]]), main] }
      ]
    }
  }
  if (!native) return null
  const quoted = '"' + file.replace(/["\\]/g, '\\$&') + '"'
  const args = native.name === 'gdb'
    ? ['--quiet', '--nx', '-iex', 'set auto-load off', '-ex', 'set pagination off', '-ex', 'set confirm off',
       '-ex', `break -source ${quoted} -line ${line}`, '-ex', 'run', '--args', run.command]
    : ['--no-lldbinit', '-o', `breakpoint set --file ${quoted} --line ${line}`, '-o', 'run', '--', run.command]
  return {
    tool: native.name,
    steps: [{ ...compile, args: [...compile.args, '-g', '-O0'] }, { command: native.path, args }]
  }
}
