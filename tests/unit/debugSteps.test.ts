import { expect, it } from 'vitest'
import { atDebugPrompt } from '../../src/shared/debugger'
import { debugSteps } from '../../src/main/debugSteps'
import { javaSteps } from '../../src/shared/java'
import { runSteps } from '../../src/shared/run'

it('keeps working arguments and adds a single source breakpoint without a shell', () => {
  const build = runSteps({ action: 'run', language: 'cpp', file: 'my code.cpp', shownName: 'a', tool: 'g++', binary: 'bin', cppFlags: '-O2' })
  expect(debugSteps('cpp', 2, build, 'my code.cpp')).toBeNull()
  const native = { name: 'gdb' as const, path: '/bin/gdb' }
  const plan = debugSteps('cpp', 2, build, 'my code.cpp', native)!
  expect(plan.steps[0].args.slice(-2)).toEqual(['-g', '-O0'])
  expect(plan.steps[1].args).toContain('break -source "my code.cpp" -line 2')
  expect(debugSteps('cpp', -1, build, 'a.cpp', native)).toBeNull()
  expect(debugSteps('cpp', 2, build, 'a.cpp\nother', native)).toBeNull()
  const lldb = debugSteps('cpp', 7, build, 'a.cpp', { name: 'lldb', path: '/bin/lldb' })!
  expect(lldb.steps[1].args).toContain('breakpoint set --file "a.cpp" --line 7')
})
it('reuses the selected Java entry, libraries and source path', () => {
  const steps = javaSteps({ home: '/jdk', file: 'A.java', out: 'out', sourcePath: 'src', libraries: 'deps.jar', main: 'course.A', windows: false, action: 'run' })
  const plan = debugSteps('java', 4, steps, 'A.java')!
  expect(plan.setup).toBe('stop at course.A:4\nrun\n')
  expect(plan.steps[1].args).toContain('out:deps.jar')
  expect(plan.steps[0].args).toContain('-g')
})
it('distinguishes prompts from program input', () => {
  expect(atDebugPrompt('pdb', 'line\n(Pdb) ')).toBe(true)
  expect(atDebugPrompt('jdb', 'main[1] ')).toBe(true)
  expect(atDebugPrompt('gdb', '(gdb) continue\nnumber? ')).toBe(false)
  expect(atDebugPrompt('lldb', '(lldb) ')).toBe(true)
})
