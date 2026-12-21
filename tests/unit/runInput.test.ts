import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { sendInput, startRun } from '../../src/main/runner'
import * as commands from '../../src/shared/run'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'

afterEach(() => {
  vi.restoreAllMocks()
})

// Use real pipes but let Node stand in for the compiler and the program. Send
// input synchronously on the compile step so the test never races the compiler.
async function run(compileCode: number, input: string[]): Promise<commands.RunEvent[]> {
  vi.spyOn(commands, 'runSteps').mockReturnValueOnce([
    { command: process.execPath, args: ['-e', `process.exit(${compileCode})`] },
    { command: process.execPath, args: ['-e', 'process.stdin.pipe(process.stdout)'] }
  ])
  const events: commands.RunEvent[] = []
  const root = tmpdir()
  return new Promise((resolve, reject) => {
    let firstStep = true
    void startRun({ language: 'cpp', action: 'run', source: { kind: 'file', path: 'input.cpp' } }, {
      root,
      resolve: async (file) => path.join(root, file),
      settings: { ...DEFAULT_SETTINGS, cppCompiler: process.execPath },
      messages: {
        compiling: 'Compiling', checkPassed: 'OK', missingDefinition: 'Missing', tooMuchOutput: 'Too much output',
        failedToStart: (message) => message, notFound: () => 'Not found'
      },
      send: (event) => {
        events.push(event)
        if (event.kind === 'step' && firstStep) {
          firstStep = false
          for (const text of input) sendInput(event.id, text)
          sendInput(event.id, null)
          sendInput(event.id, 'after EOF')
        }
        if (event.kind === 'end') resolve(events)
      }
    }).catch(reject)
  })
}

it('keeps queued input and EOF together, and discards them after a failed build', async () => {
  const failed = await run(1, ['stale'])
  expect(failed.at(-1)).toMatchObject({ kind: 'end', code: 1 })
  expect(failed.some((event) => event.kind === 'input' || event.kind === 'ready')).toBe(false)

  const input = ['first\n', '\nlast']
  const events = await run(0, input)
  expect(events.at(-1)).toMatchObject({ kind: 'end', code: 0 })
  expect(events.filter((event) => event.kind === 'input').map((event) => event.text)).toEqual(input)
  expect(events.filter((event) => event.kind === 'output').map((event) => event.text).join('')).toBe(input.join(''))
  expect(events.map((event) => event.kind).filter((kind) => kind === 'step' || kind === 'ready')).toEqual(['step', 'step', 'ready'])
}, 30_000)
