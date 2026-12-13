import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Locator, Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createTranslator } from '../../src/shared/i18n'
import type { Locale } from '../../src/shared/i18n'
import { Film, HEIGHT, SCALE, WIDTH } from './film'
import { TEXTS } from './texts'

/**
 * Records the scenes of the product video, in English and in Chinese, into
 * video-out/<locale>/<scene>. Each scene starts the app afresh on a small
 * folder of coursework. scripts/video/compose.py then makes the video of them.
 * Run with `npm run video` after `npm run build`.
 */

const ROOT = path.resolve(__dirname, '../..')
const OUT = path.join(ROOT, 'video-out')
const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'
const LOCALES = (process.env.STEMMA_VIDEO_LOCALES ?? 'zh-CN,en').split(',') as Locale[]

/** A Python with SymPy, ipykernel and Matplotlib, if there is one. */
function python(): string {
  for (const command of ['python3', 'python']) {
    try {
      return execFileSync(command, ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).trim()
    } catch {
      // Not this one.
    }
  }
  return 'python3'
}

const PYTHON = python()

let base: string
let workspace: string
let app: ElectronApplication
let page: Page
let film: Film

async function write(relPath: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), text)
}

/** Starts the app on a folder with `files` in it, and a film of the scene `scene`. */
async function start(locale: Locale, scene: string, files: Array<[string, string]>, settings: Record<string, unknown> = {}): Promise<void> {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-video-'))
  workspace = path.join(base, TEXTS[locale].folder)
  await fs.mkdir(workspace, { recursive: true })
  for (const [file, text] of files) await write(file, text)
  await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
  await fs.writeFile(
    path.join(base, 'user-data', 'settings.json'),
    // Saved as it is typed: an unsaved note would ask about saving when the app closes.
    JSON.stringify({ theme: 'light', language: locale, pythonPath: PYTHON, formatBar: false, autoSave: true, fontSize: 19, ...settings })
  )
  app = await electron.launch({
    args: ['.', `--force-device-scale-factor=${SCALE}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    cwd: ROOT,
    env: {
      ...process.env,
      STEMMA_WORKSPACE: workspace,
      STEMMA_USER_DATA: path.join(base, 'user-data'),
      STEMMA_LOCALE: locale
    }
  })
  page = await app.firstWindow()
  await page.emulateMedia({ colorScheme: (settings.theme as 'light' | 'dark' | undefined) ?? 'light' })
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [WIDTH, HEIGHT] as const)
  await page.waitForSelector('.file-tree')
  film = await Film.start(page, path.join(OUT, locale, scene))
}

async function stop(): Promise<void> {
  if (app) {
    const child = app.process()
    // A window that asks something on closing would wait for an answer for ever.
    await Promise.race([app.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 4000))])
    if (child.exitCode === null) child.kill('SIGKILL')
  }
  if (base) await fs.rm(base, { recursive: true, force: true })
}

async function command(name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, name)
}

async function openFile(...parts: string[]): Promise<void> {
  for (const part of parts) await page.getByRole('treeitem', { name: part, exact: true }).click()
}

function editor(file: string): Locator {
  return page.locator(`.editor-panel[data-path="${file}"]`)
}

/** Puts the cursor in `file` at `back` characters before the end of line `line` (counted from 0). */
async function placeCursor(file: string, line: number, back = 0): Promise<void> {
  await editor(file)
    .locator('.cm-content')
    .evaluate(
      (content, [line, back]) => {
        // The editor view, as EditorView.findFromDOM finds it.
        const view = (content as unknown as { cmTile: { root: { view: import('@codemirror/view').EditorView } } }).cmTile.root.view
        const at = view.state.doc.line(line + 1).to - back
        view.dispatch({ selection: { anchor: at }, scrollIntoView: true })
        view.focus()
      },
      [line, back] as const
    )
}

/** The line of the file `file` that contains `part`, counted from 0, as the file is now. */
async function lineOf(file: string, part: string): Promise<number> {
  const text = await editor(file)
    .locator('.cm-content')
    .evaluate((content) => (content as unknown as { cmTile: { root: { view: import('@codemirror/view').EditorView } } }).cmTile.root.view.state.doc.toString())
  const index = text.split('\n').findIndex((line) => line.includes(part))
  if (index < 0) throw new Error(`No line with ${part}`)
  return index
}

/** The box around what all of `targets` find. */
async function around(...targets: Locator[]): Promise<{ x: number; y: number; width: number; height: number }> {
  const boxes = []
  for (const target of targets) {
    const box = await target.boundingBox()
    if (box) boxes.push(box)
  }
  if (!boxes.length) throw new Error('Nothing found')
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y }
}

/** The text of `file` as the editor has it. */
async function docText(file: string): Promise<string> {
  return editor(file)
    .locator('.cm-content')
    .evaluate((content) => (content as unknown as { cmTile: { root: { view: import('@codemirror/view').EditorView } } }).cmTile.root.view.state.doc.toString())
}

/** Shows `second`, a file already open in a tab, to the right of the others. */
async function beside(second: string): Promise<void> {
  const tab = page.locator('.dv-tab', { hasText: second })
  const group = page.locator('.dv-groupview').first()
  const box = (await group.boundingBox())!
  await tab.dragTo(group, { targetPosition: { x: box.width - 20, y: box.height / 2 } })
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
}

/** Scrolls `file` back to its top, where its title is. */
async function toTop(file: string): Promise<void> {
  await editor(file).locator('.cm-scroller').evaluate((scroller) => scroller.scrollTo(0, 0))
}

/** The last line of `file`, counted from 0. */
async function lastLine(file: string): Promise<number> {
  return editor(file)
    .locator('.cm-content')
    .evaluate((content) => (content as unknown as { cmTile: { root: { view: import('@codemirror/view').EditorView } } }).cmTile.root.view.state.doc.lines - 1)
}

for (const locale of LOCALES) {
  const t = createTranslator(locale)
  const text = TEXTS[locale]
  /** The homework with its mistake put right. */
  const solved = text.homework.replace('= \\frac{v_0^2 \\sin\\theta}{g}', '= \\frac{v_0^2 \\sin 2\\theta}{g}')

  test.describe(locale, () => {
    test.afterEach(async () => {
      await film?.save()
      await stop()
    })

    test('snippets', async () => {
      await start(locale, '1-snippets', [[text.snippetsFile, text.snippets]])
      await openFile(text.snippetsFile)
      const file = text.snippetsFile
      const panel = editor(file)
      await command('toggle-sidebar')
      await placeCursor(file, 0)
      await film.place(WIDTH * 0.8, HEIGHT * 0.7)
      film.showPointer(false)
      film.caption(text.captions.snippets)
      const first = (await panel.locator('.cm-line').first().boundingBox())!
      await film.cut({ x: first.x - 70, y: first.y - 120, width: 800, height: 450 }, { zoom: 1.6, pad: 0 })
      await film.hold(1.0)
      // mk opens a formula, 1/2 is a fraction at once, sr squares, Tab leaves.
      await film.press(['m', 'k'], { per: 4 })
      await film.type('K = 1/2', { per: 4 })
      await film.press(['Tab'], { per: 5 })
      await film.type('m vsr', { per: 4 })
      await film.press(['Tab'], { per: 14 })
      await film.press(['Enter', 'Enter'], { per: 3 })
      // A formula on lines of its own: the work–energy theorem.
      await film.press(['d', 'm'], { per: 4 })
      await film.type('W = dint', { per: 4 })
      await film.type('a', { per: 4 })
      await film.press(['Tab'], { per: 3 })
      await film.type('b', { per: 4 })
      await film.press(['Tab'], { per: 3 })
      await film.type('F', { per: 4 })
      await film.press(['Tab', 'Tab'], { per: 3 })
      await film.type('= @D K', { per: 4 })
      await film.hold(0.7)
      // Out of the formula, which is then typeset in its place.
      await page.keyboard.press(`${modifier}+End`)
      await page.keyboard.press('Enter')
      await film.hold(1.8)
    })

    test('checking', async () => {
      await start(locale, '2-checking', [[text.homeworkFile, text.homework]])
      await openFile(text.homeworkFile)
      const file = text.homeworkFile
      const panel = editor(file)
      await placeCursor(file, await lastLine(file))
      const flagged = panel.locator('.cm-math-flagged')
      await expect(flagged).toHaveCount(1, { timeout: 30_000 })
      const line = await lineOf(file, 'R = v_0')
      await toTop(file)
      await film.place(WIDTH * 0.7, HEIGHT * 0.8)
      film.caption(text.captions.checking)
      await film.hold(1.0)
      await film.camera(flagged, { zoom: 1.45, pad: 90 })
      film.rest(0.5)
      // The source shows, with the step that is wrong underlined; the pointer on it says why.
      await placeCursor(file, line)
      await film.hold(0.5)
      const mark = panel.locator('.cm-lintRange-error, .cm-lintRange-warning')
      await expect(mark.first()).toBeVisible()
      await film.hover(mark.first())
      const tooltip = page.locator('.cm-tooltip-lint')
      await expect(tooltip).toBeVisible()
      await film.hold(0.3)
      await film.camera(await around(tooltip, mark.first(), panel.locator('.cm-math-preview').last()), { zoom: 1.45, pad: 24, seconds: 0.6 })
      film.rest(2.3)
      // sin θ was meant to be sin 2θ: fixed, the mark goes.
      await placeCursor(file, line, '\\theta}{g}'.length)
      await film.glide(WIDTH * 0.8, HEIGHT * 0.5)
      await film.hold(0.4)
      await film.type(' 2', { per: 7 })
      await expect(mark).toHaveCount(0, { timeout: 20_000 })
      await film.hold(0.7)
      await placeCursor(file, await lastLine(file))
      await expect(flagged).toHaveCount(0)
      await film.hold(1.0)
      await film.camera(null)
      film.rest(0.8)
    })

    test('formulas', async () => {
      await start(locale, '3-formulas', [[text.homeworkFile, solved]])
      const file = text.homeworkFile
      await openFile(file)
      await placeCursor(file, await lastLine(file))
      await toTop(file)
      await film.place(WIDTH * 0.55, HEIGHT * 0.75)
      film.caption(text.captions.formulas)
      await film.hold(0.8)
      // The library is the first panel of the right side bar.
      await film.click(page.getByRole('button', { name: t('titleBar.showDrafts') }))
      const library = page.locator('.formula-panel')
      await expect(library).toBeVisible()
      const close = { x: WIDTH - 800, y: 0, width: 800, height: 450 }
      await film.camera(close, { zoom: 1.6, pad: 0, seconds: 0.7 })
      await film.click(library.getByRole('searchbox'), { after: 0.2 })
      await film.type(text.formulaSearch, { per: 6 })
      const item = library.locator('[data-formula="physics-1/projectile-motion"]')
      await film.hold(0.3)
      await film.click(item, { after: 0.7 })
      // The values go in at the bottom of the entry.
      const calculate = item.getByRole('button', { name: t('formulas.calculate') })
      await calculate.scrollIntoViewIfNeeded()
      await film.hold(0.1)
      await film.camera({ x: WIDTH - 800, y: HEIGHT - 450, width: 800, height: 450 }, { zoom: 1.6, pad: 0, seconds: 0.6 })
      await film.click(calculate)
      await item.getByRole('combobox').selectOption({ index: 2 })
      await film.hold(0.3)
      const v0 = item.getByRole('textbox', { name: t('formulas.calculate.value', { symbol: 'v_{0}' }) })
      const theta = item.getByRole('textbox', { name: t('formulas.calculate.value', { symbol: '\\theta' }) })
      await film.click(v0, { after: 0.15 })
      await film.type('20', { per: 5 })
      await film.click(theta, { after: 0.15 })
      await film.type('0.785', { per: 4 })
      await expect(item.getByRole('status')).toContainText('R')
      await item.getByRole('status').scrollIntoViewIfNeeded()
      await film.hold(1.3)
      // The working goes into the note.
      const insert = item.getByRole('button', { name: t('formulas.calculate.insert') })
      await film.click(insert, { after: 0.2 })
      await placeCursor(file, await lastLine(file))
      await page.keyboard.press('Enter')
      await page.keyboard.press('Enter')
      await film.hold(0.3)
      await film.camera(null, { seconds: 0.8 })
      await film.glide(WIDTH * 0.5, HEIGHT * 0.93)
      film.rest(1.6)
    })

    test('plotting', async () => {
      await start(locale, '4-plotting', [[text.tangentFile, text.tangent]], { inlineTitle: false })
      const file = text.tangentFile
      await openFile(file)
      await command('toggle-sidebar')
      const panel = editor(file)
      await placeCursor(file, await lastLine(file))
      const plot = panel.locator('.cm-plot:not(.cm-plot-preview)')
      const svg = plot.locator('svg').first()
      await expect(svg).toBeVisible({ timeout: 30_000 })
      await page.waitForTimeout(800)
      const box = (await svg.boundingBox())!
      // The plot shows x from 0 to 2π and y from -1.5 to 1.5.
      const at = (a: number): [number, number] => [box.x + (a / (2 * Math.PI)) * box.width, box.y + ((1.5 - Math.sin(a)) / 3) * box.height]
      await film.place(box.x + box.width * 0.7, box.y + box.height * 0.92)
      film.caption(text.captions.plotting)
      await film.cut(await around(panel.locator('.cm-line').first(), plot), { zoom: 1.5, pad: 24 })
      await film.hold(1.0)
      await film.glide(...at(0.6), { live: true, seconds: 0.7 })
      film.rest(0.2)
      await film.down()
      for (let a = 0.6; a <= 5.4; a += 0.05) await film.step(...at(a))
      film.rest(0.3)
      for (let a = 5.4; a >= 2.2; a -= 0.06) await film.step(...at(a))
      await film.up()
      await film.hold(1.2)
    })

    test('symbolic', async () => {
      await start(locale, '5-symbolic', [[text.symbolicFile, text.symbolic]], { inlineTitle: false, fontSize: 22 })
      const file = text.symbolicFile
      await openFile(file)
      await command('toggle-sidebar')
      const panel = editor(file)
      await placeCursor(file, await lastLine(file))
      await expect(panel.locator('.katex').first()).toBeVisible({ timeout: 30_000 })
      await film.place(WIDTH * 0.85, HEIGHT * 0.8)
      film.showPointer(false)
      film.caption(text.captions.symbolic)
      await film.cut(await around(panel.locator('.cm-line').first(), panel.locator('.cm-line').last()), { zoom: 1.3, pad: 60 })
      await film.hold(1.0)
      for (const part of ['e^{-x}', '\\sum_', 'A^{-1}']) {
        const before = await docText(file)
        const line = await lineOf(file, part)
        await placeCursor(file, line, part === 'A^{-1}' ? 1 : 0)
        await film.hold(0.5)
        film.keys('⇧⌘E')
        await film.hold(0.35)
        await command('evaluate-math')
        await expect.poll(() => docText(file), { timeout: 40_000 }).not.toBe(before)
        await film.hold(0.5)
        film.keys('')
        await film.hold(0.5)
        await placeCursor(file, await lastLine(file))
        await film.hold(0.8)
      }
      await film.hold(0.6)
    })

    test('balance', async () => {
      await start(locale, '6-balance', [[text.balanceFile, text.balance]])
      const file = text.balanceFile
      await openFile(file)
      await command('toggle-sidebar')
      const panel = editor(file)
      await placeCursor(file, await lastLine(file))
      const flagged = panel.locator('.cm-math-flagged')
      await expect(flagged).toHaveCount(1, { timeout: 30_000 })
      await film.place(WIDTH * 0.75, HEIGHT * 0.7)
      film.caption(text.captions.balance)
      await film.cut(await around(panel.locator('.cm-line').first(), flagged), { zoom: 1.6, pad: 60 })
      await film.hold(1.2)
      await placeCursor(file, await lineOf(file, 'C3H8'), 2)
      await film.hold(0.4)
      const mark = panel.locator('.cm-lintRange-warning, .cm-lintRange-error').first()
      await expect(mark).toBeVisible()
      await film.hover(mark)
      const tooltip = page.locator('.cm-tooltip-lint')
      await expect(tooltip).toBeVisible()
      await film.hold(0.2)
      await film.camera(await around(tooltip, mark, panel.locator('.cm-line').first()), { zoom: 1.6, pad: 40, seconds: 0.5 })
      film.rest(1.6)
      const action = tooltip.locator('.cm-diagnosticAction').first()
      await film.hover(action, { live: true, seconds: 0.5 })
      await expect(tooltip).toBeVisible()
      film.rest(0.2)
      await film.down()
      await film.up()
      await film.hold(0.4)
      await placeCursor(file, await lastLine(file))
      await expect(flagged).toHaveCount(0)
      await film.glide(WIDTH * 0.62, HEIGHT * 0.6, { live: true, seconds: 0.5 })
      await film.hold(1.6)
    })

    test('mechanism', async () => {
      await start(locale, '7-mechanism', [[text.mechanismFile, text.mechanism]])
      await fs.copyFile(path.join(ROOT, 'sandbox', 'en', '19 Chemistry', 'SN2.ket'), path.join(workspace, 'SN2.ket'))
      const file = text.mechanismFile
      await openFile(file)
      await command('toggle-sidebar')
      const panel = editor(file)
      await placeCursor(file, await lastLine(file))
      const embed = panel.locator('.cm-embed-structure')
      await expect(embed.locator('img')).toHaveAttribute('src', /^data:/, { timeout: 40_000 })
      await film.place(WIDTH * 0.7, HEIGHT * 0.8)
      film.caption(text.captions.mechanism)
      await film.hold(1.2)
      await film.hover(embed, { live: true })
      await film.click(embed.getByRole('button', { name: t('structure.edit') }), { after: 0.1 })
      const structure = page.locator('.structure-panel[data-path="SN2.ket"]')
      await expect(structure.getByRole('toolbar', { name: t('electrons.toolbar') })).toBeVisible({ timeout: 40_000 })
      await expect(structure.locator('.stemma-electrons [data-arrow]')).toHaveCount(2)
      // Closer, so that the lone pairs can be seen.
      const canvas = (await structure.locator('[data-canvasmode="molecules-mode"]').boundingBox())!
      await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
      await page.keyboard.down('Control')
      for (let i = 0; i < 9; i++) await page.mouse.wheel(0, -100)
      await page.keyboard.up('Control')
      await film.place(canvas.x + canvas.width * 0.8, canvas.y + canvas.height * 0.85)
      await film.hold(0.9, 700)
      await film.camera(structure, { zoom: 1.25, pad: 0, seconds: 2.0 })
      film.rest(0.5)
    })

    test('code', async () => {
      await start(locale, '8-code', [
        [text.homeworkFile, solved],
        ['projectile.py', text.code]
      ], { fontSize: 16 })
      await openFile(text.homeworkFile)
      await placeCursor(text.homeworkFile, await lastLine(text.homeworkFile))
      await toTop(text.homeworkFile)
      await page.getByRole('treeitem', { name: 'projectile.py', exact: true }).click({ modifiers: [modifier] })
      await beside('projectile.py')
      await command('toggle-sidebar')
      const code = editor('projectile.py')
      await code.locator('.cm-content').click()
      await page.keyboard.press(`${modifier}+Home`)
      await film.place(WIDTH * 0.6, HEIGHT * 0.6)
      film.caption(text.captions.code)
      await film.hold(1.2)
      await film.click(page.getByRole('button', { name: t('run.run'), exact: true }).first(), { after: 0.1 })
      const output = page.locator('.output-panel .output-body')
      await expect(output).toContainText('75°', { timeout: 30_000 })
      await film.hold(0.5)
      // The numbers under the formula they come from.
      await film.camera({ x: 0, y: HEIGHT - 450, width: 800, height: 450 }, { zoom: 1.6, pad: 0, seconds: 0.8 })
      film.rest(1.6)
      // Every function of the folder, with the formula of its docstring typeset.
      film.caption(text.captions.functions)
      await film.camera(null, { seconds: 0.6 })
      await film.click(page.getByRole('button', { name: t('titleBar.showDrafts') }))
      await film.click(page.getByRole('tab', { name: t('functions.title') }))
      const item = page.locator('.function-item', { hasText: 'projectile_range' }).first()
      await expect(item).toBeVisible({ timeout: 30_000 })
      await film.click(item, { after: 0.3 })
      await expect(item.locator('.function-card')).toBeVisible()
      await film.camera(await around(page.locator('.function-item').first(), item.locator('.function-card')), { zoom: 1.6, pad: 40, seconds: 0.7 })
      film.rest(2.0)
    })

    test('pdf', async () => {
      await start(locale, '9-pdf', [[text.homeworkFile, solved]])
      const file = text.homeworkFile
      await openFile(file)
      await placeCursor(file, await lastLine(file))
      await expect(editor(file).locator('.katex').first()).toBeVisible({ timeout: 30_000 })
      await toTop(file)
      await film.place(WIDTH * 0.7, HEIGHT * 0.85)
      film.caption(text.captions.pdf)
      await film.hold(1.0)
      await command('export-pdf')
      const dialog = page.getByRole('dialog')
      await expect(dialog.locator('.pdf-export-pages canvas').first()).toBeVisible({ timeout: 40_000 })
      await film.hold(1.0, 800)
      await film.camera(dialog, { zoom: 1.4, pad: 12, seconds: 1.6 })
      film.rest(1.2)
    })
  })
}
