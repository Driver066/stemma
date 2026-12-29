import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, modifier, page, readFile, showPanel, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function write(relPath: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), text)
}

const PYTHON = [
  'import math',
  '',
  'def kinetic_energy(m: float, v: float) -> float:',
  '    r"""Kinetic energy $E = \\frac{1}{2} m v^2$.',
  '',
  '    Args:',
  '        m (float): mass in kg',
  '        v: speed in m/s',
  '',
  '    Returns:',
  '        float: the energy in J',
  '',
  '    >>> kinetic_energy(2, 3)',
  '    9.0',
  '    """',
  '    return m * v ** 2 / 2',
  '',
  'class Pendulum:',
  '    def period(self, length):',
  '        return 2 * math.pi * math.sqrt(length / 9.8)',
  ''
].join('\n')

const C = ['#include <math.h>', '', '/** Distance fallen after `t` seconds. */', 'double fallen(double t) {', '  return 4.9 * t * t;', '}', ''].join('\n')

const NOTEBOOK = {
  cells: [
    { cell_type: 'markdown', id: 'intro', metadata: {}, source: ['# Work'] },
    { cell_type: 'code', execution_count: null, id: 'setup', metadata: {}, outputs: [], source: ['g = 9.8'] },
    {
      cell_type: 'code',
      execution_count: null,
      id: 'helpers',
      metadata: {},
      outputs: [],
      source: ['x = 1\n', '\n', 'def drop_time(height):\n', '    """Time to fall from `height` metres."""\n', '    return (2 * height / g) ** 0.5']
    }
  ],
  metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
  nbformat: 4,
  nbformat_minor: 5
}

const panel = () => page.locator('.function-panel')
const search = () => panel().getByRole('searchbox', { name: 'Search functions' })
const item = (name: string) => panel().locator(`.function-item[data-function="${name}"]`)

test('lists overloads with their own Javadoc cards without a Java language server', async () => {
  await page.evaluate(() => window.stemma.settings.update({ codeCompletion: false }))
  await write('Stats.java', [
    'public class Stats {',
    '    public int twice(int x) { return 2*x; }',
    '    /** Double a length $2x$.',
    '     * @param x length in metres',
    '     * @return twice the length',
    '     */',
    '    public double twice(double x) { return 2*x; }',
    '}'
  ].join('\n'))
  await treeItem('Stats.java').click()
  await showPanel('functions')
  await expect(item('Stats.twice')).toHaveCount(2)
  await search().fill('metres')
  await expect(item('Stats.twice')).toHaveCount(1)
  await item('Stats.twice').click()
  const card = item('Stats.twice').locator('.function-card')
  await expect(card.locator('.function-card-signature')).toContainText('double twice(double x)')
  await expect(card.locator('.katex')).toHaveCount(1)
  await expect(card).toContainText('length in metres')
})

test('lists the functions of the folder, finds them by their docs, and shows a usage card', async () => {
  await write('mech/energy.py', PYTHON)
  await write('mech/fall.c', C)
  await write('work/lab.ipynb', JSON.stringify(NOTEBOOK, null, 1))
  await showPanel('functions')

  await expect(item('kinetic_energy')).toBeVisible({ timeout: 10000 })
  await expect(item('Pendulum.period')).toBeVisible()
  await expect(item('fallen')).toContainText('double fallen(double t)')
  await expect(item('drop_time')).toBeVisible()
  await expect(panel().locator('.function-file')).toHaveText(['code/util.py', 'mech/energy.py', 'mech/fall.c', 'work/lab.ipynb'])

  // Words of the docstring find a function.
  await search().fill('metres fall')
  await expect(panel().locator('.function-item')).toHaveCount(1)
  await expect(item('drop_time')).toBeVisible()
  await search().fill('')

  // The card shows the docstring in parts, with its math typeset.
  await item('kinetic_energy').click()
  const card = item('kinetic_energy').locator('.function-card')
  await expect(card.locator('.function-card-signature')).toHaveText('def kinetic_energy(m: float, v: float) -> float')
  await expect(card.locator('.katex')).toHaveCount(1)
  await expect(card.locator('.function-doc-item')).toHaveText([/^mfloat\s*mass in kg\s*$/, /^v\s*speed in m\/s\s*$/, /^float\s*the energy in J\s*$/])
  await expect(card.locator('.function-example')).toHaveText('>>> kinetic_energy(2, 3)\n9.0')

  // Going to a function opens its file at its line.
  await card.getByRole('button', { name: /^Go to mech\/energy\.py:3$/ }).click()
  await expect(editor('mech/energy.py')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 3')

  // In a notebook, it opens the cell and puts the cursor on the line.
  await panel().getByRole('button', { name: 'Go to definition: drop_time' }).click()
  const helpers = page.locator('.nb-cell[data-cell="helpers"]')
  await expect(helpers).toHaveAttribute('data-editing', 'true')
  await expect(helpers.locator('.cm-content')).toBeFocused()
  const cursorLine = () =>
    page.evaluate(() => document.getSelection()?.focusNode?.parentElement?.closest('.cm-line')?.textContent ?? null)
  await expect.poll(cursorLine).toBe('def drop_time(height):')
})

test('pins the current file across tab replacement and follows a rename until unpinned', async () => {
  await write('energy.py', PYTHON)
  await treeItem('energy.py').click()
  await expect(editor('energy.py')).toBeVisible()
  await showPanel('functions')
  await panel().getByRole('button', { name: 'Pin functions to this file' }).click()
  const scope = panel().getByRole('combobox', { name: 'Where to look' })
  await expect(scope).toHaveValue('pinned')
  await expect(panel().locator('.function-name')).toHaveText(['kinetic_energy', 'Pendulum.period'])
  await item('kinetic_energy').click()

  await page.getByRole('tab', { name: 'Files' }).click()
  await treeItem('README.md').click()
  // The replacement editor takes focus when it finishes loading. Let it do
  // that before opening the rename field, which commits on blur.
  await expect(editor('README.md').locator('.cm-content')).toBeFocused()
  await showPanel('functions')
  await expect(item('kinetic_energy').locator('.function-card')).toBeVisible()

  await chooseFromNextMenu('Rename')
  await treeItem('energy.py').click({ button: 'right' })
  const name = page.getByRole('textbox', { name: 'Name' })
  await name.fill('physics.py')
  await name.press('Enter')
  await expect(panel().locator('.outline-pinned-name')).toContainText('physics.py')
  await panel().getByRole('button', { name: 'Go to definition: kinetic_energy' }).click()
  await expect(editor('physics.py')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 3')
  await panel().getByRole('button', { name: 'Unpin functions' }).click()
  await expect(scope).toHaveValue('folder')
  await expect(item('area')).toBeVisible()
})

test('searches for a file to pin from a note, follows disk edits and releases a deleted file', async () => {
  await write('mech/util.py', PYTHON)
  await write('work/lab.ipynb', JSON.stringify(NOTEBOOK))
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()
  await showPanel('functions')
  await expect(panel().getByRole('button', { name: 'Pin functions to this file' })).toBeDisabled()
  const pick = panel().getByRole('button', { name: 'Find a file to pin' })
  const query = panel().getByRole('combobox', { name: 'Find a file to pin' })
  await pick.click()
  await query.fill('README.md')
  await expect(panel()).toContainText('Nothing found')
  await query.fill('util.py')
  await expect(panel().getByRole('option')).toHaveCount(2)
  await query.fill('mech util')
  await expect(panel().getByRole('option')).toHaveCount(1)
  await query.press('Enter')
  await expect(item('kinetic_energy')).toBeVisible()
  await expect(item('area')).toHaveCount(0)
  await expect(editor('README.md')).toBeVisible()
  await expect(editor('mech/util.py')).toHaveCount(0)
  await write('mech/util.py', 'def power():\n    pass\n')
  await expect(panel().locator('.function-name')).toHaveText(['power'])
  await search().fill('pow')
  await pick.click()
  await query.press('Escape')
  await expect(search()).toHaveValue('pow')
  await expect(item('power')).toBeVisible()
  await search().fill('')

  await pick.click()
  await panel().getByRole('option', { name: /lab.ipynb/ }).click()
  await expect(panel().locator('.function-name')).toHaveText(['drop_time'])
  await expect(editor('README.md')).toBeVisible()
  await fs.unlink(path.join(workspace, 'work/lab.ipynb'))
  await expect(panel().getByRole('combobox', { name: 'Where to look' })).toHaveValue('folder')
  await expect(item('area')).toBeVisible()
})

test('lists the functions of the file being edited, as they are typed', async () => {
  await write('calc.py', 'def first():\n    pass\n')
  await treeItem('calc.py').click()
  await showPanel('functions')
  await panel().getByRole('combobox', { name: 'Where to look' }).selectOption('file')
  await expect(panel().locator('.function-item')).toHaveText([/first/])
  await panel().getByRole('button', { name: 'Pin functions to this file' }).click()

  await editor('calc.py').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  // Inserted as it is, without the quotes and indentation the editor would add while typing.
  await page.keyboard.insertText('\ndef second(x):\n    """Doubles x."""\n    return 2 * x\n')
  await expect(panel().locator('.function-name')).toHaveText(['first', 'second'])
  await expect(item('second')).toContainText('Doubles x.')

  // The keyboard moves through the list and goes to a function.
  await search().fill('sec')
  await search().press('Enter')
  await expect(page.locator('.status-bar')).toContainText('Ln 3, Col 1')
  await expect(editor('calc.py').locator('.cm-content')).toBeFocused()

  await panel().getByRole('button', { name: 'Unpin functions' }).click()
  await expect(panel().getByRole('combobox', { name: 'Where to look' })).toHaveValue('file')

  // Replacing this tab waits for the edited file to save. Let the file
  // switch finish before sending the menu command to reopen Functions.
  await expect.poll(() => readFile('calc.py')).toContain('return 2 * x')
  await page.getByRole('tab', { name: 'Files' }).click()
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()
  await showPanel('functions')
  await expect(panel().locator('.panel-empty')).toHaveText('No code file selected.')
  await panel().getByRole('combobox', { name: 'Where to look' }).selectOption('folder')
})

test('highlights the matching text in function results, including hits beyond the summary', async () => {
  await write('maths/geometry.py', [
    'def circle_area(radius):',
    '    """圆的面积。',
    '',
    '    Args:',
    '        radius: ' + '很长的说明'.repeat(30) + '半径必须非负。',
    '    """',
    '    return 3.14 * radius ** 2'
  ].join('\n'))
  await showPanel('functions')
  const circle = item('circle_area')
  await search().fill('面积')
  await expect(circle.locator('.function-summary mark')).toHaveText('面积')
  await expect(circle.locator('.function-summary')).toHaveText('圆的面积。')

  await search().fill('MATHS/ CirCLE RADIUS 半径')
  await expect(circle.locator('.function-name mark')).toHaveText('circle')
  await expect(circle.locator('.function-signature mark')).toHaveText(['circle', 'radius'])
  await expect(circle.locator('.function-path mark')).toHaveText('maths/')
  const summary = circle.locator('.function-summary')
  await expect(summary.locator('mark')).toHaveText(['radius', '半径'])
  await expect(summary).not.toContainText('很长的说明'.repeat(20))
  expect(await summary.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)

  await search().press('Escape')
  await expect(circle.locator('mark')).toHaveCount(0)
  await expect(summary).toHaveText('圆的面积。')
})

test('inserts a Doxygen comment into C++ as one undoable edit', async () => {
  await write('score.cpp', 'int score(int value) { return 2 * value; }')
  await treeItem('score.cpp').click()
  const content = editor('score.cpp').locator('.cm-content')
  await chooseFromNextMenu('Insert Doxygen Comment')
  await content.locator('.cm-line').first().click({ button: 'right', position: { x: 42, y: 7 } })
  await expect(content).toContainText('@param value')
  await expect(content).toContainText('@return')
  await page.keyboard.press(modifier + '+z')
  await expect(content).not.toContainText('@brief')
})
