import { expect, it } from 'vitest'
import { atDebugPrompt } from '../../src/shared/debugger'
import { continueFromPdbStart, debugSteps, javaAttachArguments, onJavaDebugStart } from '../../src/main/debugSteps'
import { javaSteps } from '../../src/shared/java'
import { runSteps } from '../../src/shared/run'

it('keeps working arguments and adds a single source breakpoint without a shell', () => {
  const build = runSteps({ action: 'run', language: 'cpp', file: 'my code.cpp', shownName: 'a', tool: 'g++', binary: 'bin', cppFlags: '-O2' })
  expect(debugSteps('cpp', [2], build, 'my code.cpp')).toBeNull()
  const native = { name: 'gdb' as const, path: '/bin/gdb' }
  const plan = debugSteps('cpp', [2], build, 'my code.cpp', native)!
  expect(plan.steps[0].args.slice(-2)).toEqual(['-g', '-O0'])
  expect(plan.steps[1].args).toContain('break -source "my code.cpp" -line 2')
  expect(debugSteps('cpp', [-1], build, 'a.cpp', native)).toBeNull()
  expect(debugSteps('cpp', [2], build, 'a.cpp\nother', native)).toBeNull()
  const lldb = debugSteps('cpp', [7], build, 'a.cpp', { name: 'lldb', path: '/bin/lldb' })!
  expect(lldb.steps[1].args).toContain('breakpoint set --file "a.cpp" --line 7')
})
it('reuses the selected Java entry, libraries and source path', () => {
  const steps = javaSteps({ home: '/jdk', file: 'A.java', out: 'out', sourcePath: 'src', libraries: 'deps.jar', main: 'course.A', windows: false, action: 'run' })
  const plan = debugSteps('java', [4], steps, 'A.java')!
  expect(plan.setup).toBe('stop at course.A:4\ncont\n')
  expect(plan.steps[1].args[0]).toContain('address=127.0.0.1:0')
  expect(plan.attach?.args).toContain('src')
  expect(javaAttachArguments(4321)).toEqual(['-connect', 'com.sun.jdi.SocketAttach:hostname=127.0.0.1,port=4321'])
  expect(plan.steps[1].args).toContain('out:deps.jar')
  expect(plan.steps[0].args).toContain('-g')
})
it('distinguishes prompts from program input', () => {
  expect(atDebugPrompt('pdb', 'line\n(Pdb) ')).toBe(true)
  expect(atDebugPrompt('jdb', 'main[1] ')).toBe(true)
  expect(atDebugPrompt('gdb', '(gdb) continue\nnumber? ')).toBe(false)
  expect(atDebugPrompt('lldb', '(lldb) ')).toBe(true)
})

it('keeps piped LLDB stopped across inspections and honors the first Python stop', () => {
  expect(atDebugPrompt('lldb', 'Process 42 stopped\nframe #0: main\n')).toBe(true)
  expect(atDebugPrompt('lldb', '(lldb) frame variable\n(int) x = 1\n', true)).toBe(true)
  expect(atDebugPrompt('lldb', '(lldb) continue\nProcess 42 resuming\n', true)).toBe(false)
  expect(atDebugPrompt('lldb', 'Target 0: (example) stopped.\n')).toBe(true)
  const start = 'Breakpoint 1 at /src/test.py:3\n> /src/test.py(2)<module>()\n-> print(1)\n(Pdb) '
  expect(continueFromPdbStart(start, [2, 3])).toBe(false)
  expect(continueFromPdbStart(start, [3])).toBe(true)
})

it('waits for the suspended Java thread across pipe reads and sets the breakpoint only once', () => {
  let count = 0
  const output = onJavaDebugStart(() => { count++ })
  expect(output('Initializing jdb ...\r\n> ')).toBe(false)
  expect(output('VM Started: No frames on the current call stack\r\n\r\nmain[')).toBe(false)
  expect(count).toBe(0)
  expect(output('1] ')).toBe(false)
  expect(count).toBe(1)
  expect(output('Deferring breakpoint.\nmain[1] > ')).toBe(true)
  expect(output('Breakpoint hit:\nmain[1] ')).toBe(true)
  expect(count).toBe(1)
})

it('sets each requested line once before launching every debugger', () => {
  const py = [{ command: 'python', args: ['a.py'] }]
  const lines = [8, 2, 8]
  expect(debugSteps('python', lines, py, 'a.py')?.steps[0].args.slice(3)).toEqual(['-c', 'break 2', '-c', 'break 8', './a.py'])
  const java = [{ command: 'javac', args: [] }, { command: 'java', args: ['-cp', '.', 'lab.Main'] }]
  expect(debugSteps('java', lines, java, 'Main.java')?.setup).toBe('stop at lab.Main:2\nstop at lab.Main:8\ncont\n')
  for (const name of ['gdb', 'lldb'] as const) {
    const args = debugSteps('cpp', lines, java, 'a.cpp', { name, path: name })!.steps[1].args
    expect(args.filter(arg => /-line \d+$/.test(arg)).map(arg => arg.at(-1))).toEqual(['2', '8'])
  }
  for (const bad of [[], [0], [4, -1], [3.1], [NaN], [2147483648], Array(129).fill(1)]) {
    expect(debugSteps('python', bad, py, 'a.py')).toBeNull()
  }
})
