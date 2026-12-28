import { spawnSync } from 'node:child_process'
import { existsSync, promises as fs, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { runSamples } from '../../src/main/sampleRunner'
import * as commands from '../../src/shared/run'
import { MAX_SAMPLE_BYTES } from '../../src/shared/samples'
import type { SampleCase, SampleEvent } from '../../src/shared/samples'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'

// Real processes, pipes and files on each OS, using Node in place of the language tools.
const node = (code: string): commands.Step => ({ command: process.execPath, args: ['-e', code] })
const sample = (id: string, values: Partial<SampleCase> = {}): SampleCase => ({
  id, name: id, stdin: '', stdout: null, inputs: [], outputs: [], ...values
})

afterEach(() => {
  vi.restoreAllMocks()
})

async function run(
  file: string,
  cases: SampleCase[],
  timeoutMs = 10_000,
  onEvent?: (event: SampleEvent, controller: AbortController) => void
) {
  const events: SampleEvent[] = []
  const controller = new AbortController()
  const settings = { ...DEFAULT_SETTINGS, pythonPath: process.execPath, cppCompiler: process.execPath, cCompiler: process.execPath }
  await runSamples({ path: file, token: 'my-run', set: { version: 1, cases, timeoutMs } }, {
    // The commands below replace the language tools and ignore the source.
    file: import.meta.filename,
    settings,
    signal: controller.signal,
    send: (event) => {
      events.push(event)
      onEvent?.(event, controller)
    }
  })
  expect(events.every((event) => event.token === 'my-run')).toBe(true)
  return { events, results: events.filter((event) => event.kind === 'result').map((event) => event.result) }
}

const python = process.platform === 'win32' ? 'python' : 'python3'
const hasPython = spawnSync(python, ['-V'], { timeout: 5000 }).status === 0

it.skipIf(!hasPython)('runs a fixed Python script with its original path, imports and traceback even after an edit', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'sample source '))
  const file = path.join(folder, 'main.py')
  try {
    await fs.writeFile(path.join(folder, 'helper.py'), 'answer = 42')
    await fs.writeFile(file, [
      'import sys, helper, __main__',
      'assert sys.argv == [__file__] and __main__.__file__ == __file__',
      'if input() == "error": raise ValueError("original code")',
      'print(helper.answer)'
    ].join('\n'))
    const cases = ['first', 'second', 'error'].map((id) => sample(id, {
      stdin: id, stdout: '42\n', inputs: [{ path: 'helper.py', content: 'answer = -1' }]
    }))
    const events: SampleEvent[] = []
    await runSamples({ path: 'main.py', token: 'test', set: { version: 1, cases, timeoutMs: 10_000 } }, {
      file,
      settings: { ...DEFAULT_SETTINGS, pythonPath: python },
      signal: new AbortController().signal,
      send: (event) => {
        events.push(event)
        if (event.kind === 'result' && event.result.id === 'first') writeFileSync(file, 'print("modified code")')
      }
    })
    const results = events.filter((event) => event.kind === 'result').map((event) => event.result)
    expect(results.map((result) => result.status)).toEqual(['passed', 'passed', 'error'])
    expect(results[2].stderr).toContain(file)
    expect(results[2].stderr).toContain('raise ValueError("original code")')
    expect(results[2].stderr).not.toContain('<string>')
    expect(existsSync(path.join(folder, '__pycache__'))).toBe(false)
  } finally {
    await fs.rm(folder, { recursive: true, force: true })
  }
}, 30_000)

it('preserves stdin until EOF, compares stdout separately from files and stderr, and cleans each working directory', async () => {
  vi.spyOn(commands, 'runSteps').mockReturnValueOnce([node(`
    const fs = require('node:fs')
    if (fs.existsSync('answer.txt')) process.exit(1)
    process.stdout.write(fs.readFileSync(0))
    process.stderr.write(process.cwd())
    fs.copyFileSync('data/input.txt', 'answer.txt')
  `)])
  const cases = ['first', 'second'].map((id) => sample(id, {
    stdin: id + '\n\n两行', stdout: id + '\n\n两行',
    inputs: [{ path: 'data/input.txt', content: id }],
    outputs: [{ path: 'answer.txt', content: 'first' }],
    strictFiles: true
  }))
  const { results } = await run('homework.py', cases)
  expect(results.map((result) => result.status)).toEqual(['passed', 'failed'])
  expect(results[0].stdout).toBe(cases[0].stdin)
  expect(results[1].checks).toMatchObject([
    { path: null, verdict: 'pass' },
    { path: 'answer.txt', change: 'created', verdict: 'different', actual: 'second' }
  ])
  expect(results[0].stderr).not.toBe(results[1].stderr)
  for (const result of results) expect(existsSync(result.stderr)).toBe(false)
}, 30_000)

it('uses the configured C++ flags, builds only once and keeps warnings and binaries out of the cases', async () => {
  const steps = vi.spyOn(commands, 'runSteps').mockImplementationOnce(({ binary }) => [
    node(`require('node:fs').writeFileSync(${JSON.stringify(binary)}, 'built', { flag: 'wx' }); process.stderr.write('warning')`),
    node(`process.stdout.write(require('node:fs').readFileSync(${JSON.stringify(binary)}))`)
  ])
  const { results, events } = await run('main.cpp', ['a', 'b'].map((id) => sample(id, { stdout: 'built', strictFiles: true })))
  expect(steps).toHaveBeenCalledWith(expect.objectContaining({ language: 'cpp', cppFlags: DEFAULT_SETTINGS.cppFlags }))
  expect(events.map((event) => event.kind)).toEqual(['compiling', 'compiled', 'running', 'result', 'running', 'result'])
  expect(events[1]).toMatchObject({ log: 'warning' })
  expect(results.map((result) => result.status)).toEqual(['passed', 'passed'])
  expect(existsSync(steps.mock.calls[0][0].binary)).toBe(false)
}, 30_000)

it('reports a failed C build once without launching a sample program', async () => {
  vi.spyOn(commands, 'runSteps').mockReturnValueOnce([
    node('process.stderr.write("compiler error"); process.exitCode = 1'), node('process.exit(0)')
  ])
  const { events, results } = await run('main.c', [sample('a'), sample('b')])
  expect(events.map((event) => event.kind)).toEqual(['compiling', 'compiled', 'result'])
  expect(events[1]).toMatchObject({ log: 'compiler error' })
  expect(results[0]).toMatchObject({ id: 'a', status: 'compile', code: 1, stdout: '', stderr: '' })
}, 30_000)

it('reports failure to launch a command without inventing an exit code', async () => {
  vi.spyOn(commands, 'runSteps').mockReturnValueOnce([{ command: path.join(os.tmpdir(), 'missing-sample-tool'), args: [] }])
  const { results } = await run('main.py', [sample('a', { stdout: '' })])
  expect(results[0]).toMatchObject({ status: 'error', code: null })
  expect(results[0].stderr).toContain('ENOENT')
}, 30_000)

it('does not pass a matching prefix after truncation, a failure exit, or invalid UTF-8', async () => {
  vi.spyOn(commands, 'runSteps').mockReturnValueOnce([node(`
    const input = require('node:fs').readFileSync(0, 'utf8')
    if (input === 'large') process.stdout.write(Buffer.alloc(${MAX_SAMPLE_BYTES + 1}, 65))
    if (input === 'crash') process.exitCode = 7
    if (input === 'binary') process.stdout.write(Buffer.from([255]))
  `)])
  const { results } = await run('main.py', [
    sample('a', { stdin: 'large', stdout: 'A'.repeat(MAX_SAMPLE_BYTES) }),
    sample('b', { stdin: 'crash', stdout: '' }),
    sample('c', { stdin: 'binary', stdout: '\ufffd' }),
    sample('d', { stdin: 'ok', stdout: '' })
  ])
  expect(results.map((result) => result.status)).toEqual(['limit', 'error', 'failed', 'passed'])
  expect(results[0].stdout.length).toBeLessThanOrEqual(MAX_SAMPLE_BYTES)
  expect(results[1].code).toBe(7)
  expect(results[2].checks[0]).toMatchObject({ path: null, binary: true, verdict: 'different' })
}, 30_000)

it('distinguishes timeouts from manual stops and leaves the remaining cases unstarted on Stop', async () => {
  vi.spyOn(commands, 'runSteps').mockReturnValue([node('setTimeout(() => {}, 20000)')])
  const { results: timedOut } = await run('main.py', [sample('a')], 100)
  expect(timedOut[0]).toMatchObject({ code: null, status: 'timeout' })
  const { results: stopped } = await run('main.py', [sample('a'), sample('b')], 10_000, (event, controller) => {
    if (event.kind === 'running') setTimeout(() => controller.abort(), 100)
  })
  expect(stopped).toHaveLength(1)
  expect(stopped[0]).toMatchObject({ code: null, status: 'stopped' })
}, 30_000)

it.skipIf(spawnSync('javac', ['-version']).status !== 0)('compiles a packaged Java assignment once and isolates files and JVMs across cases', async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'java samples '))
  try {
    const file = path.join(folder, 'lab', 'Main.java')
    await fs.mkdir(path.dirname(file))
    await fs.writeFile(file, 'package lab; class A { public static void main(String[] a) {} } class Main { static int n; public static void main(String[] a) throws Exception { Helper.write(++n); } }')
    await fs.writeFile(path.join(folder, 'lab', 'Helper.java'), 'package lab; import java.nio.file.*; class Helper { static void write(int n) throws Exception { Files.writeString(Path.of("out.txt"), ""+n, StandardOpenOption.CREATE_NEW); } }')
    const events: SampleEvent[] = []
    const chooseMain = vi.fn(async () => 'Main')
    await runSamples({ token: 'run', path: 'lab/Main.java', set: { version: 1, timeoutMs: 10000,
      cases: ['a', 'b'].map((id) => sample(id, { outputs: [{ path: 'out.txt', content: '1' }] })) } }, {
      file, chooseMain, settings: DEFAULT_SETTINGS, signal: new AbortController().signal, send: (e) => events.push(e)
    })
    expect(chooseMain).toHaveBeenCalledOnce()
    expect(events.filter((e) => e.kind === 'compiling')).toHaveLength(1)
    expect(events.filter((e) => e.kind === 'result').map((e) => e.result.status)).toEqual(['passed', 'passed'])
    expect(await fs.readdir(path.dirname(file))).toHaveLength(2)
  } finally {
    await fs.rm(folder, { recursive: true, force: true })
  }
}, 60000)
