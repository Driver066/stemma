import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, launch, modifier, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** A Python that can start Jupyter kernels, by its full path, or null. */
function jupyterPython(): string | null {
  for (const command of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    try {
      return execFileSync(command, ['-c', 'import ipykernel, jupyter_client, sys; print(sys.executable)'], {
        encoding: 'utf8',
        timeout: 30000
      }).trim()
    } catch {
      // Not this one.
    }
  }
  return null
}

const python = jupyterPython()

const NOTEBOOK = {
  cells: [
    {
      cell_type: 'markdown',
      id: 'intro',
      metadata: {},
      source: ['# Falling\n', '\n', 'Distance $d = \\frac{1}{2} g t^2$.']
    },
    {
      cell_type: 'code',
      execution_count: 7,
      id: 'old',
      metadata: {},
      outputs: [{ name: 'stdout', output_type: 'stream', text: ['from before\n'] }],
      source: ['g = 9.8\n', 'print("from before")']
    },
    {
      cell_type: 'code',
      execution_count: null,
      id: 'calc',
      metadata: {},
      outputs: [],
      source: ['t = 2\n', 'print("falls", 0.5 * g * t**2)\n', 'g * t']
    }
  ],
  metadata: {
    kernelspec: { display_name: 'Python 3 (ipykernel)', language: 'python', name: 'python3' },
    language_info: { name: 'python' }
  },
  nbformat: 4,
  nbformat_minor: 5
}

const cell = (id: string) => page.locator(`.nb-cell[data-cell="${id}"]`)
const cellAt = (index: number) => page.locator('.nb-cell').nth(index)
const stored = async (): Promise<typeof NOTEBOOK> =>
  JSON.parse(await fs.readFile(path.join(workspace, 'falling.ipynb'), 'utf8'))

async function openNotebook(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'falling.ipynb'), JSON.stringify(NOTEBOOK, null, 1))
  if (python) {
    await page.evaluate((pythonPath) => window.stemma.settings.update({ pythonPath }), python)
    await expect.poll(async () => (await storedSettings()).pythonPath).toBe(python)
  }
  await treeItem('falling.ipynb').click()
  await expect(page.locator('.notebook-panel')).toBeVisible()
}

test('shows the cells of a notebook, with math and the outputs it was saved with', async () => {
  await openNotebook()
  await expect(cell('intro').locator('h1')).toHaveText('Falling')
  await expect(cell('intro').locator('.katex')).toBeVisible()
  await expect(cell('old').locator('.nb-count')).toHaveText('[7]')
  await expect(cell('old').locator('.nb-stream')).toHaveText('from before')
  await expect(cell('calc').locator('.cm-content')).toContainText('print("falls", 0.5 * g * t**2)')
  await expect(page.locator('.nb-kernel-state')).toHaveText('Starts when a cell runs')
})

test('wraps notebook actions without splitting labels or losing the kernel picker', async () => {
  await openNotebook()
  const toolbar = page.locator('.nb-toolbar')
  await toolbar.evaluate((row) => { row.style.width = '440px' })
  const sizes = await toolbar.evaluate((row) => ({
    fits: row.scrollWidth <= row.clientWidth,
    heights: Array.from(row.querySelectorAll('button'), (button) => button.offsetHeight)
  }))
  expect(sizes.fits).toBe(true)
  expect(new Set(sizes.heights).size).toBe(1)
  await toolbar.getByRole('button', { name: 'Insert Code Cell Below' }).click()
  await expect(page.locator('.nb-cell')).toHaveCount(4)
})

test('marks saved output on edit, keeps it intact on disk and removes the warning on undo', async () => {
  await openNotebook()
  const old = cell('old')
  const warning = old.locator('.nb-output-warning')
  await expect(warning).toHaveCount(0)
  await old.locator('.cm-line').last().click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' # edited')
  await expect(warning).toContainText('before your edit')
  await expect(old.locator('.nb-stream')).toHaveText('from before')
  await expect.poll(async () => (await stored()).cells[1], { timeout: 10_000 })
    .toEqual({ ...NOTEBOOK.cells[1], source: ['g = 9.8\n', 'print("from before") # edited'] })
  await page.keyboard.press(`${modifier}+z`)
  await expect(warning).toHaveCount(0)
  await expect(old.locator('.nb-stream')).toHaveText('from before')
})

test('keeps an edit to imported output across a restart without claiming a local execution', async () => {
  test.setTimeout(60_000)
  await openNotebook()
  await expect(cell('old').locator('.nb-output-unknown')).toContainText('No local run record')
  await cell('old').locator('.cm-line').last().click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' # changed')
  await expect(cell('old').locator('.nb-output-warning')).toContainText('before your edit')
  await page.keyboard.press(`${modifier}+s`)
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 10_000 })
  await app.close()
  await launch()
  await treeItem('falling.ipynb').click()
  await expect(cell('old').locator('.nb-output-warning')).toContainText('before your edit')
  await expect(cell('old').locator('.nb-stream')).toHaveText('from before')
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
  await cell('old').locator('.cm-line').last().click()
  await page.keyboard.press('End')
  for (const _ of ' # changed') await page.keyboard.press('Backspace')
  await expect(cell('old').locator('.nb-output-warning')).toHaveCount(0)
  await expect(cell('old').locator('.nb-output-unknown')).toBeVisible()
})

test('retains upstream changes on reopen and orders a new run after all restored runs', async () => {
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  await openNotebook()
  const reopen = async () => {
    await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 10_000 })
    await page.locator('.dv-tab', { hasText: 'falling.ipynb' }).locator('.editor-tab-close').click()
    await expect(page.locator('.notebook-panel')).toHaveCount(0)
    await treeItem('falling.ipynb').click()
    await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
  }
  await expect(cell('old').locator('.nb-stream')).toHaveText('from before')
  await page.locator('.nb-toolbar').getByRole('button', { name: 'Run all' }).click()
  await expect(cell('calc').locator('.nb-stream')).toHaveText('falls 19.6', { timeout: 60_000 })
  await cell('old').locator('.cm-line').first().click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' * 2')
  await expect(cell('calc').locator('.nb-output-warning')).toContainText('Code above has changed')
  await reopen()
  await expect(cell('old').locator('.nb-output-warning')).toContainText('before your edit')
  await expect(cell('calc').locator('.nb-output-warning')).toContainText('Code above has changed')
  await expect(cell('calc').locator('.nb-stream')).toHaveText('falls 19.6')
  await cell('old').locator('.nb-run').click()
  await expect(cell('calc').locator('.nb-output-warning')).toContainText('A cell above ran later', { timeout: 60_000 })
  await expect(cell('old').locator('.nb-count')).toHaveText('[1]')
  await reopen()
  await expect(cell('calc').locator('.nb-output-warning')).toContainText('A cell above ran later')
  await cell('calc').locator('.nb-output-warning button').click()
  await expect(cell('calc').locator('.nb-stream')).toHaveText('falls 39.2', { timeout: 60_000 })
  await reopen()
  await expect(cell('calc').locator('.nb-stream')).toHaveText('falls 39.2')
  await expect(page.locator('.nb-output-warning, .nb-output-unknown')).toHaveCount(0)
})

test('runs cells in a kernel and saves their outputs as Jupyter does', async () => {
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  await openNotebook()
  await cell('old').locator('.cm-content').click()
  await page.keyboard.press('Shift+Enter')
  // The kernel starts, runs the cell, and the next cell is the selected one.
  await expect(cell('old').locator('.nb-count')).toHaveText('[1]', { timeout: 60_000 })
  await expect(cell('old').locator('.nb-stream')).toHaveText('from before')
  await expect(cell('calc')).toHaveAttribute('data-selected', 'true')
  await expect(page.locator('.nb-kernel-state')).toHaveText('Idle')

  // From the cell itself, Shift+Enter runs it and adds a cell after the last.
  await page.keyboard.press('Shift+Enter')
  await expect(cell('calc').locator('.nb-count')).toHaveText('[2]')
  await expect(cell('calc').locator('.nb-stream')).toHaveText('falls 19.6')
  await expect(cell('calc').locator('.nb-output[data-type="execute_result"]')).toHaveText('19.6')
  await expect(page.locator('.nb-cell')).toHaveCount(4)
  // Insert the sample together so Enter cannot accept a completion for "math".
  await page.keyboard.insertText('import math\nmath.sqrt(-1)')
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(cellAt(3).locator('.nb-error')).toContainText('ValueError: math domain error')

  // The fourth cell is saved empty as soon as it is added, before the outputs
  // of the cell above arrive, so wait for what was typed into it.
  await expect
    .poll(async () => (await stored()).cells[3]?.source, { timeout: 10_000 })
    .toEqual(['import math\n', 'math.sqrt(-1)'])
  const saved = await stored()
  const calc = saved.cells[2] as (typeof NOTEBOOK.cells)[2]
  expect(calc.execution_count).toBe(2)
  expect(calc.outputs).toEqual([
    { name: 'stdout', output_type: 'stream', text: ['falls 19.6\n'] },
    { data: { 'text/plain': ['19.6'] }, execution_count: 2, metadata: {}, output_type: 'execute_result' }
  ])
  expect(saved.cells[3].source).toEqual(['import math\n', 'math.sqrt(-1)'])
  const text = await fs.readFile(path.join(workspace, 'falling.ipynb'), 'utf8')
  // As Jupyter writes it: keys in order, one space of indent.
  expect(text.startsWith('{\n "cells": [\n  {\n   "cell_type": "markdown",')).toBe(true)
})

test('times execution separately from waiting, keeps the full run on a rerun and forgets times on close', async () => {
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  await openNotebook()
  const first = cell('old')
  const second = cell('calc')
  const timer = page.locator('.status-nb-time')
  const details = timer.getByRole('tooltip')
  await expect(page.locator('.nb-duration')).toHaveCount(0)
  await expect(timer).toHaveCount(0)

  // Hold the first cell open long enough to check the two live clocks without assuming kernel startup speed.
  await first.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.insertText('g = float(input("g? "))')
  await page.locator('.nb-toolbar').getByRole('button', { name: 'Run all' }).click()
  const input = first.locator('.nb-input input')
  await expect(input).toBeVisible({ timeout: 60_000 })
  const time = first.locator('.nb-duration')
  await expect(time).toContainText('Running')
  await expect(second.locator('.nb-duration')).toHaveText('Queued')
  await expect(timer).toContainText('Run all')
  await expect(time).not.toHaveText(await time.innerText())
  await input.fill('9.8')
  await input.press('Enter')
  await expect(second.locator('.nb-count')).toHaveText('[2]')
  await expect(first.locator('.nb-output')).toHaveCount(0)
  await expect(time).toHaveAttribute('data-state', 'ok')
  await expect(time).toHaveAttribute('title', /Started at .*\nFinished at .*\nDuration \d+ ms/)
  await expect(second.locator('.nb-duration')).toHaveAttribute('data-state', 'ok')
  await expect(cell('intro').locator('.nb-duration')).toHaveCount(0)
  await timer.hover()
  await expect(details).toBeVisible()
  await expect(details.locator('b')).toHaveCount(3)
  const [full, latest, session] = await details.locator('b').allTextContents()
  expect(full).toMatch(/\d+ (ms|s)$/)
  expect(latest).toBe(session)

  await second.locator('.nb-run').click()
  await expect(second.locator('.nb-count')).toHaveText('[3]')
  await timer.focus()
  await expect(details).toBeVisible()
  await expect(details.locator('b').first()).toHaveText(full)
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 10_000 })
  const saved = await stored()
  expect(saved.metadata).toEqual(NOTEBOOK.metadata)
  expect(saved.cells.map((c) => c.metadata)).toEqual([{}, {}, {}])
  expect(Object.keys(saved.cells[1]).sort()).toEqual(Object.keys(NOTEBOOK.cells[1]).sort())

  await first.locator('.cm-content').click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' # changed')
  await expect(time).toContainText('Previous run')
  await menu('lang:nb:clear-cell')
  await expect(time).toHaveCount(0)
  await expect(second.locator('.nb-duration')).toHaveCount(1)
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 10_000 })
  await page.locator('.dv-tab', { hasText: 'falling.ipynb' }).locator('.editor-tab-close').click()
  await expect(page.locator('.notebook-panel')).toHaveCount(0)
  await treeItem('falling.ipynb').click()
  await expect(second.locator('.nb-count')).toHaveText('[3]')
  await expect(page.locator('.nb-duration')).toHaveCount(0)
  await expect(timer).toHaveCount(0)
})

test('undoes a new cell above or below without losing the original selection or text', async () => {
  await openNotebook()
  await cell('old').locator('.cm-content').click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('a')
  await expect(cellAt(1).locator('.cm-content')).toBeFocused()
  await expect.poll(async () => (await stored()).cells.length, { timeout: 10_000 }).toBe(4)

  await page.keyboard.press(`${modifier}+z`)
  await expect(page.locator('.nb-cell')).toHaveCount(3)
  await expect(cell('old')).toBeFocused()
  await expect.poll(async () => (await stored()).cells, { timeout: 10_000 }).toEqual(NOTEBOOK.cells)

  await page.keyboard.press('b')
  const editor = cellAt(2).locator('.cm-content')
  await expect(editor).toBeFocused()
  await page.keyboard.type('x')
  await expect(editor).toHaveText('x')
  await page.keyboard.press(`${modifier}+z`)
  await expect(editor.locator('.cm-placeholder')).toBeVisible()
  await expect(page.locator('.nb-cell')).toHaveCount(4)
  await page.keyboard.press('Escape')
  await expect(cellAt(2)).toBeFocused()
  await page.keyboard.press(`${modifier}+z`)
  await expect(page.locator('.nb-cell')).toHaveCount(3)
  await expect(cell('old')).toBeFocused()
})

test('counts undo in the notebook shortcut exercise even after Escape leaves the new cell', async () => {
  await fs.writeFile(
    path.join(workspace, 'practice.md'),
    'Practice\n\n> [!exercise] Insert and undo %%key cell-above in falling.ipynb%% %%key undo in falling.ipynb%% %%key cell-below in falling.ipynb%%\n'
  )
  await openNotebook()
  await cell('old').locator('.cm-content').click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('a')
  await expect(cellAt(1).locator('.cm-content')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(cellAt(1)).toBeFocused()
  await page.keyboard.press(`${modifier}+z`)
  await expect(cell('old')).toBeFocused()
  await page.keyboard.press('b')
  await expect(cellAt(2).locator('.cm-content')).toBeFocused()
  await treeItem('practice.md').click()
  await expect(page.locator('.cm-exercise-badge')).toHaveText('✓ Done')
})

test('keeps insertion history separate from deleted cells and protects nonempty cells', async () => {
  await openNotebook()
  await cell('calc').locator('.cm-content').click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('d')
  await page.keyboard.press('d')
  await expect(cell('old')).toBeFocused()
  await page.keyboard.press('a')
  const editor = cellAt(1).locator('.cm-content')
  await expect(editor).toBeFocused()
  await page.keyboard.press(`${modifier}+z`)
  await expect(cell('old')).toBeFocused()
  await page.keyboard.press(`${modifier}+Shift+z`)
  await expect(editor).toBeFocused()
  await page.keyboard.insertText('42')
  await expect(editor).toHaveText('42')
  await page.keyboard.press('Escape')
  await expect(cellAt(1)).toBeFocused()
  await page.keyboard.press(`${modifier}+z`)
  await expect(editor).toHaveText('42')
  await page.keyboard.press('z')
  await expect(cell('calc')).toBeFocused()
  await expect(page.locator('.nb-cell')).toHaveCount(4)
})

test('edits cells with the keys of Jupyter', async () => {
  await openNotebook()
  await cell('calc').locator('.cm-content').click()
  await page.keyboard.press('Escape')
  await expect(cell('calc')).toBeFocused()
  // B adds a cell below, M makes it Markdown, Shift+Enter shows it.
  await page.keyboard.press('b')
  await page.keyboard.type('Speed is $v = g t$.')
  await page.keyboard.press('Escape')
  await page.keyboard.press('m')
  await expect(cellAt(3)).toHaveAttribute('data-type', 'markdown')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Shift+Enter')
  await expect(cellAt(3).locator('.nb-markdown .katex')).toBeVisible()
  // Going on from the last cell adds a code cell to type in.
  await expect(page.locator('.nb-cell')).toHaveCount(5)
  await expect(cellAt(4).locator('.cm-content')).toBeFocused()
  // Select by the gutter (a click in the text edits it). D D deletes a cell, Z brings it back.
  await cellAt(3).locator('.nb-gutter').click()
  await page.keyboard.press('d')
  await page.keyboard.press('d')
  await expect(page.locator('.nb-cell')).toHaveCount(4)
  await expect(cellAt(3)).toHaveAttribute('data-type', 'code')
  await page.keyboard.press('z')
  await expect(page.locator('.nb-cell')).toHaveCount(5)
  // A double-click shows the source of a Markdown cell again.
  await cellAt(3).locator('.nb-markdown').dblclick()
  await expect(cellAt(3).locator('.cm-math-inline annotation')).toHaveText('v = g t')
  await cellAt(3).locator('.cm-math-inline .katex-html').click()
  await expect(cellAt(3).locator('.cm-content')).toHaveText('Speed is $v = g t$.')
  await page.keyboard.press('Escape')

  await expect
    .poll(async () => (await stored()).cells.map((value) => [value.cell_type, value.id === undefined]), {
      timeout: 10_000
    })
    .toEqual([
      ['markdown', false],
      ['code', false],
      ['code', false],
      ['markdown', false],
      ['code', false]
    ])
  expect((await stored()).cells[3].source).toEqual(['Speed is $v = g t$.'])
})

test('answers input() and interrupts a cell that runs too long', async () => {
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  await openNotebook()
  await cell('calc').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.type('name = input("Name? ")\nprint("Hello", name)')
  await page.keyboard.press(`${modifier}+Enter`)
  const field = cell('calc').getByRole('textbox', { name: 'Input for the running cell' })
  await expect(field).toBeVisible({ timeout: 60_000 })
  await expect(cell('calc').locator('.nb-input')).toContainText('Name?')
  await field.fill('Ada')
  await field.press('Enter')
  await expect(cell('calc').locator('.nb-stream')).toHaveText('Hello Ada')

  await cell('calc').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+a`)
  // A loop rather than time.sleep: on Windows an interrupt reaches Python between steps of its code, and a sleep is one step.
  await page.keyboard.type('while True: pass')
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(page.locator('.nb-kernel-state')).toHaveText('Busy')
  await page.locator('.nb-toolbar').getByRole('button', { name: 'Interrupt' }).click()
  await expect(cell('calc').locator('.nb-error')).toContainText('KeyboardInterrupt', { timeout: 20_000 })
  await expect(cell('calc').locator('.nb-duration')).toContainText('Interrupted')
  await expect(page.locator('.nb-kernel-state')).toHaveText('Idle')
})

test('shows what a thread prints after its cell is done, and restarts while a cell waits for input', async () => {
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  await openNotebook()
  await cell('calc').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.insertText('import threading\nthreading.Timer(1, lambda: print("later")).start()\nprint("now")')
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(cell('calc').locator('.nb-count')).not.toHaveText('[*]', { timeout: 60_000 })
  await expect(cell('calc').locator('.nb-stream')).toHaveText(/^now\s+later\s*$/, { timeout: 10_000 })

  await cell('calc').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.insertText('input("Name? ")')
  await page.keyboard.press(`${modifier}+Enter`)
  const field = cell('calc').getByRole('textbox', { name: 'Input for the running cell' })
  await expect(field).toBeVisible()
  // Restart before the next queued cell can execute. Its old result should survive.
  await cell('old').locator('.nb-run').click()
  await expect(cell('old')).toHaveAttribute('data-run', 'queued')
  await expect(cell('old').locator('.nb-stream')).toHaveText('from before')
  await page.locator('.nb-toolbar').getByRole('button', { name: 'Restart' }).click()
  await expect(field).toHaveCount(0)
  await expect(cell('old').locator('.nb-count')).toHaveText('[7]')
  await expect(cell('old').locator('.nb-stream')).toHaveText('from before')
  await expect(cell('calc').locator('.nb-count')).not.toHaveText('[*]')
  await expect(page.locator('.nb-kernel-state')).toHaveText('Idle', { timeout: 60_000 })
})

test('stops running the rest of the notebook at an error', async () => {
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  await openNotebook()
  await cell('old').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.type('undefined_name')
  await page.locator('.nb-toolbar').getByRole('button', { name: 'Run all' }).click()
  await expect(cell('old').locator('.nb-error')).toContainText("NameError: name 'undefined_name' is not defined", {
    timeout: 60_000
  })
  await expect(page.locator('.nb-kernel-state')).toHaveText('Idle')
  await expect(cell('calc').locator('.nb-count')).toHaveText('[ ]')
  await expect(cell('calc').locator('.nb-output')).toHaveCount(0)
  await expect(cell('old').locator('.nb-duration')).toContainText('Failed')
  await expect(cell('calc').locator('.nb-duration')).toHaveCount(0)
  await expect(page.locator('.status-nb-time')).toContainText('Run all · Failed')
})

test('keeps old output and its warning when Run Up to This Cell stops at an earlier error', async () => {
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  await openNotebook()
  await page.locator('.nb-toolbar').getByRole('button', { name: 'Run all' }).click()
  const result = cell('calc')
  await expect(result.locator('.nb-count')).toHaveText('[2]', { timeout: 60_000 })
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 10_000 })
  const saved = (await stored()).cells[2]
  const previousTime = await result.locator('.nb-duration').innerText()
  await cell('old').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.insertText('1 / 0')
  const warning = result.locator('.nb-output-warning')
  await warning.getByRole('button', { name: 'Run Up to This Cell' }).click()
  await expect(cell('old').locator('.nb-error')).toContainText('ZeroDivisionError')
  await expect(result.locator('.nb-count')).toHaveText('[2]')
  await expect(warning).toBeVisible()
  await expect(result.locator('.nb-stream')).toHaveText('falls 19.6')
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 10_000 })
  expect((await stored()).cells[2]).toEqual(saved)
  await expect(result.locator('.nb-duration')).toHaveText(previousTime)
})

test('shows the colors a program prints, and errors in the colors of IPython', async () => {
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  await openNotebook()
  await cell('old').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+a`)
  // The kernel's own setup leaves no names behind and takes no count.
  await page.keyboard.type(
    'print("\\033[1;32mok\\033[0m plain \\033[38;5;196mred\\033[0m", sorted(n for n in dir() if "stemma" in n)); ' +
      'print("10%\\r100%")'
  )
  await page.keyboard.press(`${modifier}+Enter`)
  const stream = cell('old').locator('.nb-stream')
  await expect(stream).toHaveText('ok plain red []\n100%', { timeout: 60_000 })
  await expect(cell('old').locator('.nb-count')).toHaveText('[1]')
  const ok = stream.locator('span.ansi-bold', { hasText: 'ok' })
  await expect(ok).toHaveAttribute('style', /var\(--ansi-2\)/)
  await expect(stream.locator('span', { hasText: 'red' })).toHaveCSS('color', 'rgb(255, 0, 0)')

  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.type('1 / 0')
  await page.keyboard.press(`${modifier}+Enter`)
  const error = cell('old').locator('.nb-error')
  await expect(error).toContainText('ZeroDivisionError')
  expect(await error.locator('span[style*="--ansi-"]').count()).toBeGreaterThan(0)
  expect(await error.textContent()).not.toContain('\u001b')
  // The traceback can paint before the kernel finishes and the output is saved.
  // Let both finish before closing Electron in the test teardown.
  await expect(page.locator('.nb-kernel-state')).toHaveText('Idle')
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 10_000 })
  expect((await stored()).cells[1].outputs).toMatchObject([{ output_type: 'error', ename: 'ZeroDivisionError' }])
})

test('says how to get Jupyter when the Python of the settings lacks it', async () => {
  test.skip(!python || process.platform === 'win32', 'needs a Python and a shell script to stand for another one')
  test.setTimeout(60_000)
  // The same Python without its installed packages, as a Python without Jupyter is.
  const bare = path.join(workspace, '..', 'bare-python')
  await fs.writeFile(bare, `#!/bin/sh\nexec "${python}" -S "$@"\n`, { mode: 0o755 })
  await openNotebook()
  await page.evaluate((pythonPath) => window.stemma.settings.update({ pythonPath }), bare)
  await expect.poll(async () => (await storedSettings()).pythonPath).toBe(bare)
  await page.locator('.nb-toolbar').getByRole('button', { name: 'Run all' }).click()
  await expect(page.locator('.nb-failure')).toContainText('cannot run notebooks', { timeout: 30_000 })
  await expect(cell('old').locator('.nb-count')).toHaveText('[7]')
  await expect(cell('old').locator('.nb-stream')).toHaveText('from before')
  await expect(page.locator('.nb-failure')).toContainText('-m pip install ipykernel jupyter_client')
  await expect(cell('calc').locator('.nb-count')).toHaveText('[ ]')
  await expect(page.locator('.nb-kernel-state')).toHaveText('Starts when a cell runs')
  const help = page.locator('.nb-help')
  await expect(help.getByRole('button', { name: 'Choose Python' })).toBeVisible()
  await help.getByRole('button', { name: 'Copy install command' }).click()
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toContain(bare + ' -m pip install')
  // Restore the packages at the selected path. Rechecking starts only the kernel.
  await fs.writeFile(bare, '#!/bin/sh\nexec "' + python + '" "$@"\n')
  await help.getByRole('button', { name: 'Check Again', exact: false }).click()
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'idle', { timeout: 30000 })
  await expect(help).toBeHidden()
  await expect(cell('old').locator('.nb-stream')).toHaveText('from before')
  await expect(cell('calc').locator('.nb-count')).toHaveText('[ ]')
})

test('switches the kernel to a Python picked from the kernel name, keeping the choice out of the notebook', async () => {
  test.skip(!python, 'needs a Python with Jupyter')
  test.setTimeout(150_000)
  await openNotebook()
  // A kernel already runs, and the new one replaces it.
  const toolbar = page.locator('.nb-toolbar')
  const runAll = toolbar.getByRole('button', { name: 'Run all' })
  const output = cell('calc').locator('.nb-stream')
  await runAll.click()
  await expect(output).toHaveText('falls 19.6', { timeout: 60000 })
  await expect(cell('calc').locator('.nb-count')).toHaveText('[2]')
  const choice = await page.evaluate(async (wanted) => {
    const choices = await window.stemma.run.choices('python')
    const found = choices.find((candidate) => candidate.path === wanted || candidate.aliases.includes(wanted)) ?? choices[0]
    return found && { path: found.path, label: `${[found.label, found.version].filter(Boolean).join(' · ')} — ${found.path}` }
  }, python as string)
  expect(choice).toBeTruthy()
  await chooseFromNextMenu(choice!.label)
  await page.locator('.nb-kernel').click()
  // The IPython kernel of that Python, whatever kernel specs are installed.
  await expect(page.locator('.nb-kernel-name')).toHaveText(/^Python \d+\.\d+\.\d+$/, { timeout: 60000 })
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'idle', { timeout: 60000 })
  // Both kernels print the same text. The previous output can still be visible while queued.
  await toolbar.getByRole('button', { name: 'Clear outputs' }).click()
  await expect(output).toHaveCount(0)
  await runAll.click()
  await expect(output).toHaveText('falls 19.6', { timeout: 60000 })
  await expect(cell('calc').locator('.nb-count')).toHaveText('[2]')
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'idle')
  // Kept for this folder's notebook, not for every notebook of that name.
  const picked = JSON.parse((await page.evaluate(() => localStorage.getItem('stemma.notebookPythons'))) ?? '{}') as Record<string, string>
  expect(Object.keys(picked)).toEqual([expect.stringMatching(/.\u0000falling\.ipynb$/)])
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 10_000 })
  expect((await stored()).metadata.kernelspec.name).toBe('python3')
})

/** Chooses an item of the menu bar, by the command it sends. */
async function menu(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name), command)
}

test('the Jupyter menu splits, merges and exports cells', async () => {
  await openNotebook()
  // The menu bar has the Jupyter menu while the notebook is in front.
  await expect
    .poll(() => app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((item) => item.label) ?? []))
    .toContain('Jupyter')

  // Split the third cell after its first line, then merge the parts again.
  const editorOf = cell('calc').locator('.cm-content')
  await editorOf.click()
  await page.keyboard.press(`${modifier}+Home`)
  await page.keyboard.press('End')
  await page.keyboard.press('Control+Shift+Minus')
  await expect(page.locator('.nb-cell')).toHaveCount(4)
  await expect(cellAt(2).locator('.cm-content')).toHaveText('t = 2')
  await expect(cellAt(3).locator('.cm-content')).toContainText('print("falls"')
  await expect(cellAt(3).locator('.cm-content')).toBeFocused()
  await cellAt(2).click()
  await menu('lang:nb:merge-below')
  await expect(page.locator('.nb-cell')).toHaveCount(3)
  await expect(cellAt(2).locator('.cm-content')).toContainText('t = 2')
  await expect(cellAt(2).locator('.cm-content')).toContainText('g * t')

  // Clear one cell's output, and change a cell's kind from the Cell submenu.
  await cell('old').click()
  await menu('lang:nb:clear-cell')
  await expect(cell('old').locator('.nb-stream')).toHaveCount(0)
  await menu('lang:nb:insert-markdown-above')
  await expect(page.locator('.nb-cell')).toHaveCount(4)
  await expect(cellAt(1)).toHaveAttribute('data-type', 'markdown')
  await page.keyboard.type('Notes')
  await page.keyboard.press('Escape')
  await menu('lang:nb:to-raw')
  await expect(cellAt(1)).toHaveAttribute('data-type', 'raw')

  // Export as a script beside it, with # %% cells, and open it.
  await menu('lang:nb:export-python')
  await expect.poll(() => readFile('falling.py'), { timeout: 10_000 }).toContain('# %%\ng = 9.8')
  const script = (await readFile('falling.py')) ?? ''
  expect(script).toContain('# %% [markdown]\n# # Falling')
  expect(script).toContain('# %% [raw]\n# Notes')
  await expect(page.locator('.editor-panel[data-path="falling.py"]')).toBeVisible()
  // A file of that name that the menu did not write is left alone.
  await fs.writeFile(path.join(workspace, 'falling.py'), 'mine = True\n')
  await page.getByRole('tab', { name: 'falling.ipynb' }).click()
  await cell('old').click()
  await menu('lang:nb:export-python')
  await expect(page.getByText('falling.py is already there')).toBeVisible()
  expect(await readFile('falling.py')).toBe('mine = True\n')
})

test('the Jupyter menu runs up to the selected cell, and restarts and runs everything', async () => {
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  await openNotebook()
  await cell('old').click()
  await menu('lang:nb:run-to-here')
  await expect(cell('old').locator('.nb-count')).toHaveText('[1]', { timeout: 60_000 })
  await expect(cell('calc').locator('.nb-count')).toHaveText('[ ]')
  await cell('calc').click()
  await menu('lang:nb:run-below')
  await expect(cell('calc').locator('.nb-stream')).toHaveText('falls 19.6')
  await expect(cell('calc').locator('.nb-count')).toHaveText('[2]')

  // Rerunning the assignment leaves the old result visible until the user reruns through it.
  await cell('old').locator('.nb-run').click()
  const warning = cell('calc').locator('.nb-output-warning')
  await expect(warning).toContainText('A cell above ran later')
  await expect(cell('calc').locator('.nb-stream')).toHaveText('falls 19.6')
  await warning.getByRole('button', { name: 'Run Up to This Cell' }).click()
  await expect(cell('calc').locator('.nb-count')).toHaveText('[5]')
  await expect(page.locator('.nb-output-warning')).toHaveCount(0)

  // Restart and run all: the counts start again at 1.
  await menu('lang:nb:restart-run-all')
  await expect(cell('old').locator('.nb-count')).toHaveText('[1]', { timeout: 60_000 })
  await expect(cell('calc').locator('.nb-count')).toHaveText('[2]')
  await expect(cell('calc').locator('.nb-stream')).toHaveText('falls 19.6')

  const full = page.locator('.nb-time-details b').first()
  await expect(full).toHaveText(/\d+ (ms|s)$/)
  const [elapsed] = await full.allTextContents()

  // Restart and clear: no outputs or cell times are left.
  await menu('lang:nb:restart-clear')
  await expect(page.locator('.nb-output, .nb-stream')).toHaveCount(0)
  await expect(cell('calc').locator('.nb-count')).toHaveText('[ ]')
  await expect(page.locator('.nb-duration')).toHaveCount(0)

  // F5 can queue the selected cell while the kernel is still restarting.
  await cell('old').click()
  await menu('run')
  await expect(cell('old').locator('.nb-count')).toHaveText('[1]', { timeout: 60_000 })
  await expect(cell('old').locator('.nb-duration')).toHaveAttribute('data-state', 'ok')
  await expect(full).toHaveText(elapsed)
})

test('keeps the heading font and previews math while editing a Markdown cell', async () => {
  await page.evaluate(() => window.stemma.settings.update({
    fonts: { latin: 'theme', cjk: 'theme', heading: 'smiley', code: 'theme' }
  }))
  await openNotebook()
  const intro = cell('intro')
  const heading = intro.locator('h1')
  await expect(heading).toHaveCSS('font-family', /Smiley Sans/)
  await heading.dblclick()
  await expect(intro.locator('.cm-math-inline annotation')).toHaveText('d = \\frac{1}{2} g t^2')
  await intro.locator('.cm-math-inline .katex-html').click()
  const tooltip = intro.locator('.cm-math-tooltip annotation')
  await expect(tooltip).toHaveText('d = \\frac{1}{2} g t^2')
  await page.keyboard.type('x')
  await expect(tooltip).toContainText('x')
  await page.keyboard.press(`${modifier}+z`)
  await page.keyboard.press('Shift+Enter')
  await expect(heading).toHaveCSS('font-family', /Smiley Sans/)
  await expect(intro.locator('.nb-markdown .katex')).toBeVisible()
  expect((await stored()).cells[0].source).toEqual(NOTEBOOK.cells[0].source)
})

test('looks up Python aliases in preceding code cells without starting a kernel', async () => {
  const cells = ['import old as np', 'import numpy as np; x = 1', 'from ignored import real as np', 'np.linspace(0,1)', 'import later as np'].map((source, i) => ({
    cell_type: i === 2 ? 'markdown' : 'code', id: 'cell' + i, source, metadata: {}, outputs: [], execution_count: null
  }))
  await fs.writeFile(path.join(workspace, 'lookup.ipynb'), JSON.stringify({ nbformat: 4, nbformat_minor: 5, cells, metadata: {} }))
  await treeItem('lookup.ipynb').click()
  await cellAt(3).locator('.cm-content').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'docs-lookup'))
  await expect(page.locator('.docs-panel').getByRole('searchbox')).toHaveValue('numpy.linspace')
  await treeItem('lookup.ipynb').click()
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
})
