import path from 'node:path'
import type { DebuggerName } from '../shared/debugger'
import type { RunLanguage, Step } from '../shared/run'

interface DebugPlan {
  tool: DebuggerName
  steps: Step[]
  setup?: string
  attach?: Step
}

/** Reuse the ordinary run's build, classpath, flags and working directory. No shell involved. */
export function debugSteps(language: RunLanguage, line: number, steps: Step[], file: string, native?: { name: 'gdb' | 'lldb'; path: string }): DebugPlan | null {
  if (!Number.isSafeInteger(line) || line < 1 || line > 2147483647 || /[\r\n]/.test(file)) return null
  const run = steps.at(-1)
  if (!run) return null
  if (language === 'python') {
    // At startup pdb is already stopped on the first executable line.
    // The runner looks at that location before deciding whether to continue.
    const setup = ['-c', 'break ' + line]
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
      tool: 'jdb', setup: `stop at ${main}:${line}\ncont\n`,
      // Keep System.in on the normal program pipe. The debugger connects
      // separately to a loopback-only port chosen by the JVM.
      attach: { command, args: source < 0 ? [] : ['-sourcepath', compile.args[source + 1]] },
      steps: [
        { ...compile, args: ['-g', ...compile.args] },
        { command: run.command, args: ['-agentlib:jdwp=transport=dt_socket,server=y,suspend=y,address=127.0.0.1:0,timeout=15000', ...run.args] }
      ]
    }
  }
  if (!native) return null
  const quoted = '"' + file.replace(/["\\]/g, '\\$&') + '"'
  const args = native.name === 'gdb'
    ? ['--quiet', '--nx', '-iex', 'set auto-load off', '-ex', 'set disable-randomization off', '-ex', 'set pagination off', '-ex', 'set confirm off',
       '-ex', `break -source ${quoted} -line ${line}`, '-ex', 'run', '--args', run.command]
    : ['--no-lldbinit', '-o', 'settings set target.disable-aslr false', '-o', `breakpoint set --file ${quoted} --line ${line}`, '-o', 'run', '--', run.command]
  return {
    tool: native.name,
    steps: [{ ...compile, args: [...compile.args, '-g', '-O0'] }, { command: native.path, args }]
  }
}

export function continueFromPdbStart(output: string, target: number): boolean {
  const stop = /^> .*\((\d+)\)(?:<module>|[^\n(]+)\(/m.exec(output)
  return !!stop && Number(stop[1]) < target && /^Breakpoint \d+ at /m.test(output)
}

// On Windows "-attach" defaults to shared memory. The debuggee always
// uses dt_socket and an ephemeral loopback-only port on all platforms.
export function javaAttachArguments(port: number): string[] {
  return ['-connect', 'com.sun.jdi.SocketAttach:hostname=127.0.0.1,port=' + port]
}

/** Attaching jdb can print a plain '>' before it has processed VMStart.
 * Wait for the suspended thread's frame prompt before issuing 'cont'. */
export function onJavaDebugStart(configure: () => void): (text: string) => boolean {
  let tail = ''
  let started = false
  return (text) => {
    if (started) return true
    tail = (tail + text).slice(-256)
    if (/\S+\[1\]/.test(tail)) {
      started = true
      configure()
    }
    return false
  }
}
