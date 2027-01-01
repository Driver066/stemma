import { promises as fs } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { calculate, equationLatex } from '../../src/shared/calculator'
import { EXERCISE_EVENTS, LINK_EVENTS, RUN_EVENTS, exerciseDone, findExercises } from '../../src/shared/exercises'
import type { Exercise, ExerciseFacts } from '../../src/shared/exercises'
import { blocksOf, lineOfSubpath } from '../../src/shared/links'
import { plotSourceFromMath } from '../../src/shared/plot/fromMath'
import { readPlot } from '../../src/shared/plot/read'
import { fitLines, tableFit } from '../../src/shared/tableFit'
import { parseSampleSet } from '../../src/shared/samples'
import { newCell, parseNotebook, serializeNotebook } from '../../src/shared/notebook'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'
import { SHORTCUTS } from '../../src/shared/shortcuts'
import { isNotebookAction } from '../../src/shared/languageMenu'
import { preset } from '../../src/shared/lab/circuit'
import { secant } from '../../src/shared/lab/secant'
import { pendulum } from '../../src/shared/lab/pendulum'
import { titration } from '../../src/shared/lab/titration'
import { initial, writeLab } from '../../src/shared/lab/session'
import type { Setup } from '../../src/shared/lab/session'
import { labMarkdown } from '../../src/shared/lab/report'
import { rolling, rollingRace } from '../../src/shared/lab/rolling'
import { projectile, projectileFlight } from '../../src/shared/lab/projectile'
import { phasor } from '../../src/shared/lab/phasor'
import { field } from '../../src/shared/lab/field'
import { induction } from '../../src/shared/lab/induction'
import { standing } from '../../src/shared/lab/standing'
import { photoelectric } from '../../src/shared/lab/photoelectric'
import { series } from '../../src/shared/lab/series'
import { createTranslator } from '../../src/shared/i18n'

/**
 * The exercises of the sandbox: every check can be read and names
 * something that exists, none is done before the user does anything, both
 * languages have the same exercises, and the shortcut exercises press every
 * shortcut of the table.
 */

const SOURCE = path.join(__dirname, '../../sandbox')
const LANGUAGES = ['en', 'zh-CN'] as const

async function filesIn(root: string): Promise<string[]> {
  const entries = await fs.readdir(root, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort()
}

/** The commands of the menus, as `shared/api.ts` names them. */
async function menuCommands(): Promise<Set<string>> {
  const api = await fs.readFile(path.join(__dirname, '../../src/shared/api.ts'), 'utf8')
  const start = api.indexOf('export type MenuCommand')
  const block = api.slice(start, api.indexOf('\n\n', start))
  return new Set([...block.matchAll(/\|\s*'([^']+)'/g)].map((match) => match[1]))
}

async function exercisesOf(language: string): Promise<{ note: string; text: string; exercises: Exercise[] }[]> {
  const root = path.join(SOURCE, language)
  const notes = (await filesIn(root)).filter((file) => file.endsWith('.md'))
  const found = []
  for (const note of notes) {
    const text = await fs.readFile(path.join(root, note), 'utf8')
    const exercises = findExercises(text)
    if (exercises.length > 0) found.push({ note, text, exercises })
  }
  return found
}

describe.each(LANGUAGES)('the exercises in %s', (language) => {
  const root = path.join(SOURCE, language)

  /** Read the distributed exercise and insert an answer in its actual answer area. */
  async function practice(folder: string, name = /\/(Exercises|练习) - .*\.md$/) {
    const note = (await filesIn(root)).find((file) => file.split('/')[1]?.startsWith(folder + ' ') && name.test(file))!
    // Match CodeMirror's document offsets even when Git checks out the notes with CRLF.
    const text = (await fs.readFile(path.join(root, note), 'utf8')).replace(/\r\n?/g, '\n')
    const exercises = findExercises(text)
    function check(index: number, facts: Partial<ExerciseFacts>, answer?: string) {
      const exercise = exercises[index]
      const doc = answer === undefined ? text : text.slice(0, exercise.answerFrom) + answer + text.slice(exercise.answerTo)
      const parsed = findExercises(doc)
      expect(parsed.map((e) => e.title)).toEqual(exercises.map((e) => e.title))
      return exerciseDone(parsed[index], doc, note, {
        keys: [], commands: [], opened: [], events: [], files: [],
        file: () => null,
        setting: () => undefined,
        ...facts
      })
    }
    function indexOf(en: string, zh: string): number {
      const title = language === 'en' ? en : zh
      const index = exercises.findIndex((exercise) => exercise.title === title)
      expect(index, title).toBeGreaterThanOrEqual(0)
      return index
    }
    return { note, text, exercises, check, indexOf }
  }

  it('checks the updated voltage in the refreshed table plot', async () => {
    const { check, indexOf } = await practice('06')
    const index = indexOf('Fit a line and refresh the plot', '拟合直线并刷新图表')
    for (const voltage of ['3.0', '3.2']) {
      const result = tableFit({
        prefix: '', hasDelimiter: true, aligns: [null, null],
        rows: [['I (mA)', 'U (V)'], ['10', '1.0'], ['20', '2000 mV'], ['30', voltage]]
      }, { x: 0, y: 1, first: 1, last: null })
      if ('problem' in result) throw new Error(result.problem)
      const answer = ['```plot local', ...fitLines(result), '```'].join('\n')
      expect(check(index, {}, answer)).toBe(voltage === '3.2')
    }
  })

  it('checks the saved Markdown work in the actual notebook sample without running a kernel', async () => {
    const { note, check, indexOf } = await practice('09')
    const format = indexOf('Keep the formatting and undo one edit', '加粗并撤销一次修改')
    const distance = indexOf('Complete the table and check the distance', '填表并核对距离')
    const plot = indexOf('Compare equations and a plot across cells', '对照两格公式和曲线')
    const image = indexOf('Save a screenshot', '保存截图')
    const file = language === 'en' ? 'sample.ipynb' : '示例.ipynb'
    const sample = path.posix.join(path.posix.dirname(note), file)
    const original = await fs.readFile(path.join(root, sample), 'utf8')
    const facts = (content: string) => ({
      files: [sample], file: () => content, keys: ['undo', 'find'].map((id) => ({ id, file }))
    })
    for (const index of [format, distance, plot, image]) expect(check(index, facts(original))).toBe(false)
    const text = language === 'en' ? 'Lab results' : '实验结论'
    const bold = original.replace(text, `**${text}**`)
    expect(check(format, facts(bold.replace('+ 1 = 0', '+ 1 = 2')))).toBe(false)
    expect(check(format, facts(bold))).toBe(true)
    const measured = original.replace('| 2 | ? |', '| 2 | 19.6 |')
    expect(check(distance, facts(measured))).toBe(false)
    expect(check(distance, facts(measured.replace('- [ ]', '- [x]')))).toBe(true)
    expect(check(plot, facts(original.replace('g = 9.8', 'g = 1.6')))).toBe(false)
    expect(check(plot, facts(original.replace('g = 9.8$ ', 'g = 1.6$ ')))).toBe(true)
    const pasted = original.replace(text, '![plot](attachment:plot.png)')
    expect(check(image, facts(pasted))).toBe(false)
    expect(check(image, facts(pasted.replace('"metadata": {}', '"attachments": {"plot.png":{"image/png":"AAAA"}}')))).toBe(true)
  })

  it('requires finding a saved output in addition to opening Find and changing views', async () => {
    const { check, note, indexOf } = await practice('09')
    const index = indexOf('Find a result in Reading View', '在阅读模式中找到运行结果')
    const file = 'Memory.ipynb'
    const memory = parseNotebook(await fs.readFile(path.join(root, path.dirname(note), file), 'utf8'))
    expect(memory.cells.some((cell) => cell.source.includes('42'))).toBe(false)
    expect(memory.cells.flatMap((cell) => cell.outputs)).toContainEqual(expect.objectContaining({ text: '42\n' }))
    const events = ['mode:source-highlight', 'mode:read', 'notebook-find-output']
    const keys = [{ id: 'find', file }]
    expect(check(index, { keys, events: events.slice(0, 2) })).toBe(false)
    expect(check(index, { keys, events: ['notebook-find-output'] })).toBe(false)
    expect(check(index, { keys: [{ id: 'find', file: 'other.ipynb' }], events })).toBe(false)
    expect(check(index, { keys, events })).toBe(true)
  })

  it('checks the example in its new cell and leaves the original Markdown intact', async () => {
    const { note, check, indexOf } = await practice('09')
    const index = indexOf('Copy an example into a code cell', '把示例复制到代码格')
    const file = language === 'en' ? 'energy.ipynb' : '动能.ipynb'
    const sample = path.posix.join(path.posix.dirname(note), file)
    const notebook = parseNotebook(await fs.readFile(path.join(root, sample), 'utf8'))
    const code = /```python\n([^\n]+)\n```/.exec(notebook.cells[0].source)![1]
    const done = () => check(index, { files: [sample], file: () => serializeNotebook(notebook) })
    expect(done()).toBe(false)
    notebook.cells.splice(1, 0, newCell('markdown', code))
    expect(done()).toBe(false)
    notebook.cells[1] = newCell('code', code)
    expect(done()).toBe(true)
    notebook.cells.shift()
    expect(done()).toBe(false)
  })

  it('checks which line was commented in the context menu exercise', async () => {
    const { check, indexOf } = await practice('18')
    const index = indexOf('Comment out just one line', '只注释一行')
    const block = (source: string) => check(index, {}, '```python\n' + source + '\n```\n')
    expect(block('print(6 * 7)\n# print(42)')).toBe(false)
    expect(block('# print(6 * 7)\n# print(42)')).toBe(false)
    expect(block('# print(6 * 7)\nprint(42)')).toBe(true)
  })

  it('waits for the requested program, input or error location in running-code exercises', async () => {
    const { check } = await practice('08')
    const commands = ['greet.py', 'error_demo.py', 'primes.c', 'stats.cpp'].map((file) => ({ id: 'run', file }))
    for (const index of [0, 1, 3, 4]) expect(check(index, { commands })).toBe(false)
    expect(check(0, { events: ['run:with-input greet.py'] })).toBe(true)
    expect(check(1, { events: ['run:location error_demo.py'] })).toBe(true)
    expect(check(3, { events: ['run:success primes.c'] })).toBe(true)
    expect(check(4, { events: ['run:success stats.cpp', 'run:with-input greet.py'] })).toBe(false)
    expect(check(4, { events: ['run:with-input stats.cpp'] })).toBe(true)
  })

  it('records Java input, following a helper and sending to JShell separately', async () => {
    const { check, exercises } = await practice('08')
    for (const event of ['run:with-input Main.java', 'run:location Stats.java', 'run:jshell Steps.java']) {
      const index = exercises.findIndex((ex) => ex.checks.some((rule) => rule.kind === 'event' && rule.name === event))
      expect(index).toBeGreaterThanOrEqual(0)
      expect(check(index, { commands: [{ id: 'run', file: 'Main.java' }], opened: ['Steps.java'], events: ['run:success Main.java'] })).toBe(false)
      expect(check(index, { events: [event] })).toBe(true)
    }
  })

  it('ships three file-based samples and credits a passing set for the named program', async () => {
    const { check, note, exercises } = await practice('08')
    const index = exercises.findIndex((exercise) => exercise.checks.some((rule) =>
      rule.kind === 'event' && rule.name === 'samples:passed sum_files.py'
    ))
    expect(index).toBeGreaterThanOrEqual(0)
    expect(check(index, { events: ['run:success sum_files.py', 'samples:passed greet.py'] })).toBe(false)
    expect(check(index, { events: ['samples:passed sum_files.py'] })).toBe(true)

    const file = path.join(root, path.dirname(note), 'sum_files.py.samples.json')
    for (const name of ['sum_files.cpp', 'SumFiles.java']) {
      const item = exercises.findIndex((e) => e.checks.some((c) => c.kind === 'event' && c.name === 'samples:passed ' + name))
      expect(item).toBeGreaterThanOrEqual(0)
      expect(check(item, { events: ['samples:passed sum_files.py'] })).toBe(false)
      expect(check(item, { events: ['samples:passed ' + name] })).toBe(true)
      expect(await fs.readFile(path.join(root, path.dirname(note), name + '.samples.json'), 'utf8')).toBe(await fs.readFile(file, 'utf8'))
    }
    const { cases } = parseSampleSet(JSON.parse(await fs.readFile(file, 'utf8')))
    expect(cases).toHaveLength(3)
    for (const [i, [data, answer]] of [['1 2 3\n', '6'], ['3 -2 1\n', '6'], ['', '0']].entries()) {
      expect(cases[i]).toMatchObject({
        stdout: null,
        inputs: [{ path: 'data.in', content: data }],
        outputs: [{ path: 'sum.txt', content: answer }]
      })
    }
  })

  it('recognizes actual lab records and the exported readings', async () => {
    const { check } = await practice('31')
    const circuit = preset('simple')
    circuit.parts[3].value = 200
    for (const [i, setup] of [pendulum, circuit, { ...titration, added: 25 }].entries()) {
      expect(check(i, {}, writeLab({ setup, records: [] }))).toBe(false)
      expect(check(i, {}, writeLab({ setup, records: [setup] }))).toBe(true)
    }
    expect(check(3, {}, labMarkdown([pendulum], createTranslator(language)))).toBe(true)
  })

  it('requires both secant spacings recorded at the same base point', async () => {
    const { check } = await practice('31')
    const near = { ...secant, h: 0.1 }
    expect(check(6, {}, writeLab({ setup: near, records: [secant, { ...near, a: 2 }] }))).toBe(false)
    expect(check(6, {}, writeLab({ setup: secant, records: [near, { ...secant, curve: 'hole' }] }))).toBe(false)
    expect(check(6, {}, writeLab({ setup: near, records: [near, secant] }))).toBe(true)
  })

  it('requires a resized board and a pinned route in the same recorded setup', async () => {
    const { check } = await practice('31')
    const wide = { ...preset('simple'), width: 880 }
    const pinned = { ...preset('simple'), vias: [null, [{ x: 145, y: 95 }]] }
    const setup = { ...pinned, width: 880 }
    expect(check(4, {}, writeLab({ setup, records: [] }))).toBe(false)
    expect(check(4, {}, writeLab({ setup, records: [wide, pinned] }))).toBe(false)
    expect(check(4, {}, writeLab({ setup, records: [setup] }))).toBe(true)
    expect(check(4, {}, writeLab({ setup: wide, records: [wide, setup] }))).toBe(true)
  })

  it('checks a recorded trial for each physics bench, including a retry', async () => {
    const { check, exercises } = await practice('32')
    const attempts = [
      ['collision', { restitution: 0, time: 2 }], ['incline', { angle: 30, time: 1 }],
      ['rc', { time: 1 }], ['spring', { vertical: false }],
      ['slits', { mode: 'single' }], ['piston', { end: 3 }]
    ] as const
    expect(exercises).toHaveLength(attempts.length)
    for (const [i, [kind, values]] of attempts.entries()) {
      const setup = initial(kind)
      const correct = { ...setup, ...values } as Setup
      expect(check(i, {}, writeLab({ setup: correct, records: [setup] }))).toBe(false)
      expect(check(i, {}, writeLab({ setup, records: [correct] }))).toBe(true)
      expect(check(i, {}, writeLab({ setup, records: [setup, correct] }))).toBe(true)
    }
  })

  it('requires a pair of recorded trials for each comparison in motion, fields and waves', async () => {
    const { check, exercises } = await practice('33')
    function launch(angle: number) {
      const shot = { ...projectile, angle, height: 0 }
      return { ...shot, time: projectileFlight(shot).duration }
    }
    function race(muS: number) {
      const run = { ...rolling, muS }
      return { ...run, time: rollingRace(run).duration }
    }
    const frame = { ...induction, scene: 'frame' as const, x: 0 }
    const wave = { ...phasor, amplitude: 2, phase: 0 }
    const pairs: [Setup, Setup][] = [
      [launch(30), launch(60)],
      [race(0.4), race(0.2)],
      [field, { ...field, qb: 1 }],
      [frame, { ...frame, open: true }],
      [{ ...standing, frequency: 5 }, { ...standing, free: true, frequency: 2.5 }],
      [photoelectric, { ...photoelectric, power: 20 }],
      [wave, { ...wave, multiply: true }]
    ]
    expect(exercises).toHaveLength(pairs.length)
    for (const [i, [a, b]] of pairs.entries()) {
      // Editing an apparatus, or duplicating one reading, cannot fill the other slot.
      expect(check(i, {}, writeLab({ setup: a, records: [b, b] }))).toBe(false)
      expect(check(i, {}, writeLab({ setup: b, records: [a, a] }))).toBe(false)
      expect(check(i, {}, writeLab({ setup: b, records: [a, b] }))).toBe(true)
      expect(check(i, {}, writeLab({ setup: a, records: [b, b, a] }))).toBe(true)
    }
  })

  it('checks the titrant, base, indicator and volume together, including retries', async () => {
    const { check } = await practice('31')
    const setup = { ...titration, baseType: 'NH3' as const, acidInBurette: true, indicator: 'methylRed' as const, added: 25 }
    const early = { ...setup, added: 24.95 }
    expect(check(5, {}, writeLab({ setup, records: [] }))).toBe(false)
    expect(check(5, {}, writeLab({ setup, records: [
      early, { ...setup, acidInBurette: false }, { ...setup, baseType: 'KOH' }, { ...setup, indicator: 'methylOrange' },
      { ...setup, acid: 'HNO3' }, { ...setup, added: 25.05 }
    ] }))).toBe(false)
    expect(check(5, {}, writeLab({ setup, records: [setup] }))).toBe(true)
    expect(check(5, {}, writeLab({ setup: early, records: [early, setup] }))).toBe(true)
  })

  it('accepts both plain and raw docstrings for the rectangle exercises', async () => {
    const { check, note, exercises } = await practice('10')
    const rectangles = exercises.flatMap(({ checks }, index) =>
      checks.some((rule) => rule.kind === 'file' && rule.pattern?.source.includes('rectangle_area')) ? [index] : []
    )
    expect(rectangles).toHaveLength(2)
    const files = [path.posix.join(path.posix.dirname(note), 'geometry.py')]
    for (const prefix of ['', 'r']) {
      const file = () => `def rectangle_area(w, h):\n    ${prefix}"""$A = w \\cdot h$\n\n    Args:\n        w: width\n    """`
      for (const index of rectangles) expect(check(index, { file, files })).toBe(true)
    }
  })

  it('leaves a middle line for block answers outside the exercise callout', async () => {
    for (const [folder, en, zh, block] of [
      ['07', 'A formula of your own', '自己的公式', '> [!formula] Energy\n> $E = mc^2$'],
      ['18', 'Insert a callout', '插入 callout', '> [!note]\n> Text'],
      ['20', 'A theorem from the formula library', '公式库里的定理', '> [!theorem] Lagrange\n> Statement'],
      ['20', 'The ∎ at the end of a proof', '证明结尾的 ∎', '> [!proof]\n> Proof'],
      ['28', 'Fix it, then insert it', '改好再插入', '$$\nE_n = -13.6\n$$']
    ] as const) {
      const { text, exercises, check, indexOf } = await practice(folder)
      const index = indexOf(en, zh)
      const { answerFrom, answerTo } = exercises[index]
      expect(text.slice(answerFrom, answerTo), folder).toBe('\n\n')
      expect(check(index, { events: ['formula-ocr-insert'] }, '\n' + block + '\n'), folder).toBe(true)
    }
  })

  it('compares recorded composition orders at the same negative input', async () => {
    const { check, exercises } = await practice('17')
    const index = exercises.length - 1
    const setup = initial('transform')
    if (setup.kind !== 'transform') throw new Error('Expected a function bench')
    const a = { ...setup, mode: 'compose' as const, u: -2 }
    const b = { ...a, family: a.inner, inner: a.family }
    expect(check(index, {}, writeLab({ setup: b, records: [a] }))).toBe(false)
    expect(check(index, {}, writeLab({ setup, records: [b, { ...a, u: 2 }] }))).toBe(false)
    expect(check(index, {}, writeLab({ setup, records: [a, b] }))).toBe(true)
  })

  it('accepts compact plot lines and the powers and inequalities written by snippets', async () => {
    const { check, indexOf } = await practice('17')
    const intersection = indexOf('Two lines and where they meet', '两条线和交点')
    const block = (body: string) => '```plot\n' + body + '\n```\n'
    expect(check(0, {}, block('y=\\sin x'))).toBe(true)
    expect(check(0, {}, block('y='))).toBe(false)
    expect(check(1, {}, block('y = \\cos x\nx\\in[0,2\\pi]'))).toBe(true)
    expect(check(intersection, {}, block('y = x^2\ny = x + 2'))).toBe(true)
    expect(check(intersection, {}, block('y=x+2\ny=x^{2}'))).toBe(true)
    expect(check(intersection, {}, block('y=x+2\ny=x^{3}'))).toBe(false)
    expect(check(6, {}, block('x^2 + y^2 \\le 4'))).toBe(true)
    expect(check(6, {}, block('x^{2}+y^{2}\\leq 4'))).toBe(true)
    expect(check(6, {}, block('x^{2}+y^{2}<4'))).toBe(false)
    expect(check(7, {}, block('\\ddot{\\theta}=-\\sin\\theta'))).toBe(true)
    expect(check(9, {}, block('z = x^2 - y^2'))).toBe(true)
    expect(check(9, {}, block('z=x^{2}-y^{2}'))).toBe(true)
  })

  it('starts the sphere with equal bounds and accepts adding the requested plane', async () => {
    const { check, text, exercises } = await practice('17')
    const { answerFrom, answerTo } = exercises[11]
    const original = text.slice(answerFrom, answerTo)
    for (const name of ['x', 'y', 'z']) expect(original).toContain(name + ' \\in [-2.5, 2.5]')
    const answer = original.replace('z^2 = 4', 'z^2 = 4\nz = 1')
    const source = /```plot3d\n([^`]*)\n```/.exec(answer)![1]
    const spec = readPlot(source, new Map(), { dimension: 3, local: false })
    expect(spec.problems).toEqual([])
    expect(spec.solids.map((item) => item.kind)).toEqual(['level', 'surface'])
    expect(check(11, {}, answer)).toBe(true)
    expect(check(11, {}, answer.replaceAll('^2', '^{2}'))).toBe(true)
    expect(check(11, {}, answer.replace('z = 1', 'z = 2'))).toBe(false)
  })

  it('lets the plane touch the paraboloid at zero height with or without SymPy', async () => {
    const { check, text, exercises } = await practice('17')
    const { answerFrom, answerTo } = exercises[12]
    const original = text.slice(answerFrom, answerTo)
    const source = /```plot3d\n([^`]*)\n```/.exec(original)![1]
    const spec = readPlot(source, new Map(), { dimension: 3, local: false })
    expect(spec.problems).toEqual([])
    expect(spec.solids.map((item) => item.kind)).toEqual(['surface', 'surface'])
    expect(spec.params).toMatchObject([{ name: 'h', value: 1, min: -0.5, max: 1.5 }])
    expect(check(12, {}, original.replace('h = 1', 'h = 0'))).toBe(true)
    expect(check(12, {}, original.replace('h = 1', 'h=0.0').replaceAll('^2', '^{2}'))).toBe(true)
    expect(check(12, {}, original.replace('h = 1', 'h = 0.1'))).toBe(false)
    expect(check(12, {}, original.replace('h = 1', 'h = 0').replace(/^z = .*x.*$/m, ''))).toBe(false)
  })

  it('counts Plot Math only in this practice note with the requested block in this answer', async () => {
    const { note, check, exercises } = await practice('17')
    const index = exercises.findIndex((exercise) => exercise.checks.some((rule) => rule.kind === 'did' && rule.command === 'plot-math'))
    const formula = 'x(t) = \\cos(\\omega t)'
    const answer = '$' + formula + '$\n\n```plot\n' + plotSourceFromMath(formula) + '\n```\n'
    const commands = [{ id: 'plot-math', file: path.basename(note) }]
    const elsewhere = [{ id: 'plot-math', file: 'example.md' }]
    expect(check(index, {}, answer)).toBe(false)
    expect(check(index, { commands: elsewhere })).toBe(false)
    expect(check(index, { commands })).toBe(false)
    expect(check(index, { keys: elsewhere }, answer)).toBe(false)
    expect(check(index, { commands }, '```plot\ny = \\sin x\n```')).toBe(false)
    expect(check(index, { commands }, answer)).toBe(true)
    expect(check(index, { keys: commands }, answer.replace('omega = 1', 'omega = -0.5'))).toBe(true)
  })

  it('requires the plot shortcut in the editing practice and the actual formula, not the starter block', async () => {
    const { note, text, check, exercises } = await practice('24', /\/(Exercises - Editing and math shortcuts|练习 - 编辑和公式快捷键)\.md$/)
    const index = exercises.findIndex((exercise) => exercise.checks.some((rule) => rule.kind === 'key' && rule.shortcut === 'plot-math'))
    const { answerFrom, answerTo } = exercises[index]
    const formula = text.slice(answerFrom, answerTo).trim().slice(1, -1)
    const answer = '$' + formula + '$\n\n```plot\n' + plotSourceFromMath(formula) + '\n```\n'
    const keys = [{ id: 'plot-math', file: path.basename(note) }]
    expect(check(index, { keys }, '```plot\ny = \\sin x\n```\n')).toBe(false)
    expect(check(index, { keys: [{ id: 'plot-math', file: 'example.md' }] }, answer)).toBe(false)
    expect(check(index, { commands: keys }, answer)).toBe(false)
    expect(check(index, { keys }, answer)).toBe(true)
  })

  it('checks both the edited formula and Escape in the practice note', async () => {
    const { note, check } = await practice('07')
    const answer = '$U = 5 g h$'
    const keys = [{ id: 'leave-formula', file: path.basename(note) }]
    expect(check(2, {}, answer)).toBe(false)
    expect(check(2, { keys: [{ id: 'leave-formula', file: 'other.md' }] }, answer)).toBe(false)
    expect(check(2, { keys }, '$U = m g h$')).toBe(false)
    expect(check(2, { keys }, answer)).toBe(true)
  })

  it('offers the block from the previous exercise and accepts a link without a note name', async () => {
    const { text, exercises, check } = await practice('05')
    const index = exercises.findIndex((e) => e.title === (language === 'en' ? 'A block id' : '块 ID'))
    const { answerFrom, answerTo } = exercises[index]
    const answer = text.slice(answerFrom, answerTo).trimEnd() + ' ^my-id'
    expect(check(index, {}, answer)).toBe(true)
    expect(check(index, {}, answer.replace('my-id', 'my_id'))).toBe(false)
    const doc = text.slice(0, answerFrom) + answer + '\n' + text.slice(answerTo)
    const line = doc.slice(0, doc.indexOf('^my-id')).split('\n').length
    expect(blocksOf(doc)).toContainEqual({ id: 'my-id', line })
    expect(lineOfSubpath(doc, '^my-id')).toBe(line)
    expect(check(index + 1, {}, '[[#^my-id]]')).toBe(true)
  })

  it('keeps the preset exercise complete after restoring the original fonts', async () => {
    const { check, indexOf } = await practice('01')
    const index = indexOf('Compare two font presets', '比较两套字体')
    expect(check(index, { events: ['settings:wenkai-stroke'] })).toBe(false)
    expect(check(index, { events: ['settings:font-preset'] })).toBe(true)
  })

  it('checks the WenKai exercise when the slider moves, even if the font is later restored', async () => {
    const { exercises, check } = await practice('01')
    const index = exercises.findIndex((e) => e.checks.some((c) => c.kind === 'event' && c.name === 'settings:wenkai-stroke'))
    expect(check(index, { events: ['settings:latex-color'] })).toBe(false)
    expect(check(index, { events: ['settings:wenkai-stroke'] })).toBe(true)
  })

  it('requires both the example and a LaTeX color change for the source color exercise', async () => {
    const { check, indexOf } = await practice('11')
    const color = indexOf('Try a source color', '试调源码颜色')
    const opened = ['example.tex']
    expect(check(color, { opened })).toBe(false)
    expect(check(color, { opened, events: ['settings:latex'] })).toBe(false)
    expect(check(color, { opened, events: ['settings:latex-color'] })).toBe(true)
  })

  it('accepts the comment the editor inserts and the error made by deleting just the percent sign', async () => {
    const note = await practice('05')
    const comment = language === 'en' ? '<!-- Not needed for now -->' : '<!-- 这一行先不要了 -->'
    expect(note.check(2, {}, comment)).toBe(false)
    expect(note.check(2, { keys: [{ id: 'toggle-comment', file: path.basename(note.note) }] }, comment)).toBe(true)

    const tex = await practice('11')
    const file = path.posix.join(path.posix.dirname(tex.note), 'example.tex')
    const source = await fs.readFile(path.join(root, file), 'utf8')
    expect(tex.check(tex.indexOf('Errors on their lines', '错误标在行上'), { files: [file], file: () => source.replace('% The range', ' The range') })).toBe(true)
  })

  it('counts a new note at the root and distinguishes the route to each link target', async () => {
    const { check, indexOf } = await practice('04')
    const name = language === 'en' ? 'A note made here.md' : '练习新建的笔记.md'
    const laws = language === 'en' ? "Newton's laws.md" : '牛顿运动定律.md'
    const momentum = language === 'en' ? 'Momentum.md' : '动量.md'
    const insert = indexOf('Insert an anchor', '插入锚点')
    expect(check(insert, {})).toBe(false)
    expect(check(insert, {}, '<a id="cart"></a>\nBody\n\n')).toBe(true)
    const anchor = indexOf('Link to a custom anchor', '链接到自定义锚点')
    const target = momentum.slice(0, -3)
    expect(check(anchor, {}, `[[${target}]]\n\n`)).toBe(false)
    expect(check(anchor, {}, `[[${target}#impulse]]\n\n`)).toBe(true)
    const create = indexOf('Make a note by clicking', '点链接新建笔记')
    expect(check(create, { files: [name] })).toBe(true)
    const opened = [laws, momentum]
    const follow = indexOf('Follow a link', '单击跳过去')
    expect(check(follow, { opened })).toBe(false)
    expect(check(follow, { events: ['link:tab ' + laws] })).toBe(false)
    expect(check(follow, { events: ['link:here ' + laws] })).toBe(true)
    const lastEdit = indexOf('Go to Last Edit', '回到上次编辑处')
    const keys = [{ id: 'navigate-last-edit', file: laws }]
    const answer = language === 'en' ? 'Answer = 6\n\n' : '答案为6\n\n'
    expect(check(lastEdit, { keys })).toBe(false)
    expect(check(lastEdit, {}, answer)).toBe(false)
    expect(check(lastEdit, { keys }, answer)).toBe(true)
    const newTab = indexOf('Open in a new tab', '在新标签页打开')
    expect(check(newTab, { events: ['link:tab ' + momentum] })).toBe(true)
    const tabPreview = indexOf('Preview a file tab', '预览文件标签页')
    expect(check(tabPreview, { events: ['link-preview:note', 'tab:preview ' + laws, 'tree:preview ' + momentum] })).toBe(false)
    expect(check(tabPreview, { events: ['tab:preview ' + momentum] })).toBe(true)
    const treePreview = indexOf('Preview a note from the file tree', '从文件树预览笔记')
    expect(check(treePreview, { events: ['tab:preview ' + momentum, 'links:preview ' + momentum, 'tree:preview ' + laws] })).toBe(false)
    expect(check(treePreview, { events: ['tree:preview ' + momentum] })).toBe(true)
    const linkPreview = indexOf('Preview a note', '预览一篇笔记')
    expect(check(linkPreview, { events: ['tab:preview ' + momentum, 'tree:preview ' + momentum] })).toBe(false)
    const panelPreview = indexOf('Preview a note in the Links panel', '在链接面板里预览笔记')
    expect(check(panelPreview, { opened, events: ['tab:preview ' + momentum, 'tree:preview ' + momentum, 'links:preview ' + laws, 'link:backlink ' + momentum] })).toBe(false)
    expect(check(panelPreview, { opened, events: ['links:preview ' + momentum] })).toBe(true)
    const backlink = indexOf('Go there from a backlink', '从反向链接跳过去')
    expect(check(backlink, { opened, events: ['links:preview ' + momentum] })).toBe(false)
    expect(check(backlink, { opened, events: ['link:backlink ' + momentum] })).toBe(true)
    const split = indexOf('Split a pane at the edge', '拖到边缘分屏')
    expect(check(split, { opened, events: ['tree:tab ' + momentum] })).toBe(false)
    expect(check(split, { events: ['tree:split ' + momentum] })).toBe(true)
    const center = indexOf('Open a tab in the center', '拖到中间打开标签页')
    expect(check(center, { opened, events: ['tree:split ' + laws] })).toBe(false)
    expect(check(center, { events: ['tree:tab ' + laws] })).toBe(true)
  })

  it('checks the actual expansion in Fix a step, in any term order', async () => {
    const { check, text, exercises } = await practice('15')
    const { answerFrom, answerTo } = exercises[0]
    const original = text.slice(answerFrom, answerTo)
    const fix = (rhs: string) => check(0, {}, original.replace('b^2 + c^2', rhs))
    expect(fix('b^2 + 2bc + c^2')).toBe(true)
    expect(fix('b^2 + c^2 + 2bc')).toBe(true)
    expect(fix('2\\cdot c\\cdot b+c^{2}+b^{2}')).toBe(true)
    expect(fix('b^2 + bc + cb + c^2')).toBe(true)
    expect(fix('b^2 + c^2 - 2bc')).toBe(false)
    expect(fix('b^2 + 2bc + c^2 + 1')).toBe(false)
    expect(fix('b^2 + c^2 = b^2 + 2bc + c^2')).toBe(false)
    expect(fix('')).toBe(false)
    expect(check(0, {}, original.replace(' = b^2 + c^2', ''))).toBe(false)
    expect(check(0, {}, original + '\nb^2 + 2bc + c^2')).toBe(false)
  })

  it('accepts equivalent corrections to other steps and still requires resuming the check', async () => {
    const working = await practice('15')
    expect(working.check(4, {}, '%%nocheck%%\n$$r = 3t + t = 4t$$')).toBe(false)
    expect(working.check(4, {}, '$$r = 3t + t = t \\cdot 4$$')).toBe(true)
    expect(working.check(4, {}, '$$r = 3t + t = 4t + t$$')).toBe(false)
    const complex = await practice('20')
    const fix = (rhs: string) => complex.check(3, {}, '$$C = (2+i)^2 = 4+4i+i^2 = ' + rhs + '$$')
    expect(fix('3 + 4i')).toBe(true)
    expect(fix('4i + 3')).toBe(true)
    expect(fix('4i + 3.1')).toBe(false)
  })

  it('pairs two recorded series at the prescribed common index', async () => {
    const { check, exercises } = await practice('20')
    const trials = [
      { ...series, model: 'power', n: 19 }, { ...series, model: 'alternating', n: 19 },
      { ...series, n: 10 }, { ...series, model: 'affine', n: 10 }
    ] as const
    for (const i of [0, 2]) {
      const index = exercises.length - 2 + i / 2
      const setup = trials[i], other = trials[i + 1]
      expect(check(index, {}, writeLab({ setup, records: [other] }))).toBe(false)
      expect(check(index, {}, writeLab({ setup, records: [setup, { ...other, n: 0 }] }))).toBe(false)
      expect(check(index, {}, writeLab({ setup, records: [series, other, setup] }))).toBe(true)
    }
  })

  it('checks the sum, the bound and the verb in mixed text', async () => {
    const { check, exercises } = await practice('15')
    expect(check(exercises.length - 3, {}, '$a = 0.1 + 0.2 = 0.3$')).toBe(true)
    expect(check(exercises.length - 1, {}, 'We have two names for the same place.')).toBe(true)
    expect(check(exercises.length - 2, {}, '$y = \\sqrt{t^2} = t$')).toBe(true)
  })

  it('checks numerical results rather than accepting an arbitrary number', async () => {
    const math = await practice('07')
    const commands = [{ id: 'evaluate-math', file: path.basename(math.note) }]
    expect(math.check(5, { commands }, 'U = m g h = 58.86')).toBe(true)
    expect(math.check(5, { commands }, 'U = m g h = 9999')).toBe(false)
    expect(math.check(6, { commands }, 'v = \\sqrt{2 g h} \\approx 7.672')).toBe(true)
    const conversion = (input: string) => equationLatex(calculate(input, { angle: 'deg', ans: null, variables: new Map() }))
    expect(math.check(13, {}, '29.1 m/s')).toBe(true)
    expect(math.check(13, {}, '29.06 m/s')).toBe(false)
    expect(math.check(13, {}, '29.1')).toBe(false)
    expect(math.check(14, {}, conversion('10 deltaF to deltaC'))).toBe(true)
    expect(math.check(14, {}, conversion('10 degF to degC'))).toBe(false)
    expect(math.check(17, {}, 'E = \\frac{h c}{\\lambda} \\approx 3.973 \\times 10^{-19}')).toBe(true)
    expect(math.check(17, {}, 'E = \\frac{h c}{\\lambda} \\approx 3.973 \\times 10^{19}')).toBe(false)
    const step = await practice('15')
    expect(step.check(1, {}, 'v = 2.309')).toBe(true)
    expect(step.check(1, {}, 'v = 2.399')).toBe(false)
  })

  it('distinguishes cropping a picture from sending a region for recognition', async () => {
    const links = await practice('04')
    const crop = links.indexOf('Crop only the second picture', '只裁第二张图')
    expect(links.check(crop, { events: ['image-pick-formula'] })).toBe(false)
    expect(links.check(crop, { events: ['image-crop'] })).toBe(true)
    const ocr = await practice('28')
    const region = ocr.indexOf('Send just the selection to the recognizer', '只把选区送去识别')
    expect(ocr.check(region, { events: ['image-crop', 'formula-ocr'] })).toBe(false)
    expect(ocr.check(region, { events: ['image-pick-formula'] })).toBe(true)
  })

  it('credits a whole page clipped to any folder, but not a selection or an existing note', async () => {
    const { check, indexOf } = await practice('28')
    const index = indexOf('Clip a whole page', '剪藏整篇')
    for (const path of ['Clippings/page.md', 'Reading/Physics/page.md', 'page.md']) {
      expect(check(index, { files: [path], events: ['web-clip'] }), path).toBe(true)
      expect(check(index, { files: [path], events: ['web-clip-selection'] }), path).toBe(false)
      expect(check(index, { files: [path] }), path).toBe(false)
    }
  })

  it('requires a recognized screenshot even after a different picture was read', async () => {
    const { check } = await practice('28')
    const keys = [{ id: 'ocr-screenshot', file: null }]
    expect(check(3, { keys, events: ['formula-ocr'] })).toBe(false)
    expect(check(3, { keys, events: ['formula-ocr-screenshot'] })).toBe(true)
  })

  it('lets an essay exclude its own footnotes without changing preferences', async () => {
    const { note, check, indexOf } = await practice('29')
    const index = indexOf('Count just the main text', '只统计正文字数')
    const file = language === 'en' ? 'Footnote sample.md' : '脚注样例.md'
    const sample = path.posix.join(path.posix.dirname(note), file)
    const original = (await fs.readFile(path.join(root, sample), 'utf8')).replace(/\r\n?/g, '\n')
    const changed = original.replace('skip: []', 'skip: [footnotes]')
    expect(check(index, { files: [sample], file: () => original })).toBe(false)
    expect(check(index, { files: [sample], file: () => changed })).toBe(true)
  })

  it('requires a successful export with the file name in the header', async () => {
    const { check, exercises } = await practice('12')
    const index = exercises.findIndex((e) => e.checks.some((c) => c.kind === 'event' && c.name === 'pdf-exported')) + 1
    expect(check(index, { setting: () => ({ header: '{title}' }) })).toBe(false)
    expect(check(index, { setting: () => ({ footer: '{title}' }), events: ['pdf-exported'] })).toBe(false)
    expect(check(index, { events: ['pdf-exported', 'pdf-title-header'] })).toBe(true)
  })

  it('does not count unrelated actions in the same session', async () => {
    const browser = await practice('14')
    expect(browser.check(1, { events: ['browser-address'] })).toBe(true)
    expect(browser.check(2, { events: ['browser-address', 'browser-page'] })).toBe(false)
    expect(browser.check(2, { events: ['link:web'] })).toBe(true)
    const panels = await practice('21')
    expect(panels.check(9, { events: ['panel-hidden:functions'] })).toBe(true)
    expect(panels.check(10, { commands: [{ id: 'settings', file: null }] })).toBe(false)
    expect(panels.check(10, { events: ['panels:reset'] })).toBe(false)
    expect(panels.check(10, { events: ['panels:restore'] })).toBe(true)
    expect(panels.check(11, { events: ['panel:draft-markdown'] })).toBe(false)
    expect(panels.check(11, { events: ['panels:overflow'] })).toBe(true)
    expect(panels.check(12, { events: ['panel:tasks'] })).toBe(false)
    expect(panels.check(12, { events: ['panels:help'] })).toBe(true)
    expect(panels.check(13, { events: ['panel:draft-plot'] })).toBe(false)
    expect(panels.check(13, { events: ['panels:expand'] })).toBe(true)
    const palette = await practice('23')
    const last = palette.exercises.findIndex((item) => item.checks.some((rule) => rule.kind === 'event' && rule.name === 'manual:last-result'))
    expect(last).toBeGreaterThanOrEqual(0)
    expect(palette.check(last, { events: ['palette:manual'] })).toBe(false)
    expect(palette.check(last, { events: ['manual:last-result'] })).toBe(true)
    const commands = [{ id: 'command-palette', file: 'other.md' }]
    expect(palette.check(5, { commands, opened: ['cmd_demo.py'] })).toBe(false)
    expect(palette.check(5, { commands: [{ id: 'command-palette', file: 'cmd_demo.py' }] })).toBe(true)
  })

  it('can all be read, with titles of their own in each note', async () => {
    for (const { note, exercises } of await exercisesOf(language)) {
      for (const exercise of exercises) expect(exercise.broken, `${note}: ${exercise.title}`).toEqual([])
      const titles = exercises.map((exercise) => exercise.title)
      expect(new Set(titles).size, note).toBe(titles.length)
      for (const title of titles) expect(title, note).not.toBe('')
    }
  })

  it('name shortcuts, commands and events that exist', async () => {
    const files = (await filesIn(root)).map((file) => path.basename(file))
    const shortcuts = new Set(SHORTCUTS.map((shortcut) => shortcut.id))
    const commands = await menuCommands()
    const settings = new Set(Object.keys(DEFAULT_SETTINGS))
    for (const { note, exercises } of await exercisesOf(language)) {
      for (const exercise of exercises) {
        for (const check of exercise.checks) {
          const where = `${note}: ${exercise.title}`
          if (check.kind === 'key') expect(shortcuts.has(check.shortcut), `${where}: ${check.shortcut}`).toBe(true)
          if (check.kind === 'did') {
            const notebook = /^lang:nb:(.+)$/.exec(check.command)
            const known = notebook
              ? isNotebookAction(notebook[1])
              : commands.has(check.command) || /^(lang:|show-draft-)/.test(check.command)
            expect(known, `${where}: ${check.command}`).toBe(true)
          }
          if (check.kind === 'event') {
            const target = [...LINK_EVENTS, ...RUN_EVENTS].find((name) => check.name.startsWith(`${name} `))
            if (target) expect(files, where).toContain(check.name.slice(target.length + 1))
            else expect(EXERCISE_EVENTS, where).toContain(check.name)
          }
          if (check.kind === 'setting' || check.kind === 'setting-has') expect(settings.has(check.key), `${where}: ${check.key}`).toBe(true)
        }
      }
    }
  })

  it('are none of them done before anything is done', async () => {
    const files = await filesIn(root)
    const texts = new Map<string, string>()
    for (const file of files) texts.set(file, await fs.readFile(path.join(root, file), 'utf8'))
    const facts: ExerciseFacts = {
      keys: [],
      commands: [],
      opened: [],
      events: [],
      files,
      file: (file) => texts.get(file) ?? null,
      setting: (key) => (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[key]
    }
    const done: string[] = []
    for (const { note, text, exercises } of await exercisesOf(language)) {
      for (const exercise of exercises) if (exerciseDone(exercise, text, note, facts) !== false) done.push(`${note}: ${exercise.title}`)
    }
    expect(done).toEqual([])
  })

  it('have a practice note in every folder of a feature', async () => {
    const notes = new Set((await exercisesOf(language)).map(({ note }) => path.posix.dirname(note)))
    for (const group of (await fs.readdir(root)).filter((name) => /^[A-Z] /.test(name))) {
      const topics = await fs.readdir(path.join(root, group))
      for (const topic of topics) expect(notes).toContain(group + '/' + topic)
    }
  })

  it('start with a short lesson followed by optional work, with shortcuts entirely optional', async () => {
    for (const { note, exercises } of await exercisesOf(language)) {
      const start = exercises.findIndex((exercise) => exercise.optional)
      if (path.basename(path.dirname(note)).startsWith('24 ')) expect(start, note).toBe(0)
      else expect(start, note).toBeGreaterThan(0)
      expect(exercises.slice(start).every((exercise) => exercise.optional), note).toBe(true)
    }
  })

  it('press every shortcut of the table', async () => {
    const pressed = new Set<string>()
    for (const { exercises } of await exercisesOf(language)) {
      for (const exercise of exercises) for (const check of exercise.checks) if (check.kind === 'key') pressed.add(check.shortcut)
    }
    const missing = SHORTCUTS.map((shortcut) => shortcut.id).filter((id) => !pressed.has(id))
    expect(missing).toEqual([])
  })
})

describe('the exercises in both languages', () => {
  it('have matching basic and optional counts, folder by folder', async () => {
    const counts = async (language: string): Promise<Record<string, string[]>> => {
      const byFolder: Record<string, string[]> = {}
      for (const { note, exercises } of await exercisesOf(language)) {
        const folder = path.basename(path.dirname(note)).slice(0, 2)
        const basic = exercises.filter((item) => !item.optional).length
        ;(byFolder[folder] ??= []).push(`${basic}/${exercises.length}`)
      }
      for (const folder of Object.keys(byFolder)) byFolder[folder].sort()
      return byFolder
    }
    expect(await counts('zh-CN')).toEqual(await counts('en'))
  })

  it('check the same things', async () => {
    const kinds = async (language: string): Promise<string[]> =>
      (await exercisesOf(language))
        .flatMap(({ exercises }) => exercises.flatMap((exercise) => exercise.checks.map((check) => (check.kind === 'key' ? `key ${check.shortcut}` : check.kind))))
        .sort()
    expect(await kinds('zh-CN')).toEqual(await kinds('en'))
  })
})
