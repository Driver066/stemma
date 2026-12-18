import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, showPanel, treeItem, useWorkspace, workspace } from './harness'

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

test('lists the functions of the file being edited, as they are typed', async () => {
  await write('calc.py', 'def first():\n    pass\n')
  await treeItem('calc.py').click()
  await showPanel('functions')
  await panel().getByRole('combobox', { name: 'Where to look' }).selectOption('file')
  await expect(panel().locator('.function-item')).toHaveText([/first/])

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

  // Replacing this tab waits for the edited file to save. Let the file
  // switch finish before sending the menu command to reopen Functions.
  await expect.poll(() => readFile('calc.py')).toContain('return 2 * x')
  await page.getByRole('tab', { name: 'Files' }).click()
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()
  await showPanel('functions')
  await expect(panel()).toContainText('Open a Python, notebook, C or C++ file to list its functions.')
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
