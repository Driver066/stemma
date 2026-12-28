import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** Opens a file with `text` and puts the cursor at its end. */
async function open(file: string, text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, file), text)
  await treeItem(file).click()
  await editor(file).locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
}

/** Rests the pointer on `name`, which starts the last line of `file` that has it. */
async function hover(file: string, name: string): Promise<void> {
  const line = editor(file).locator('.cm-line', { hasText: name }).last()
  const box = await line.boundingBox()
  const text = (await line.textContent()) ?? ''
  if (!box) throw new Error(`No line with ${name}`)
  // Roughly over the name, in a monospace line.
  if (!text.startsWith(name)) throw new Error(`${name} does not start its line`)
  await page.mouse.move(box.x + 20, box.y + box.height / 2)
}

const HELPERS = 'def kinetic_energy(mass, speed):\n    """The kinetic energy of a moving mass."""\n    return mass * speed ** 2 / 2\n'

test('underlines names pyright does not know in a code block, and goes to a definition with F12', async () => {
  test.setTimeout(90000)
  await open('work.md', 'Work\n\n```python\n' + HELPERS + '\nprint(kinetic_energy(2, 3))\n')
  await page.keyboard.type('print(undefined_speed)')
  // What pyright finds wrong is underlined, and says what it is.
  const problem = editor('work.md').locator('.cm-lintRange-warning, .cm-lintRange-error').first()
  await expect(problem).toBeVisible({ timeout: 40000 })
  await expect(problem).toHaveText('undefined_speed')

  // The parameters of a call show while it is typed.
  await page.keyboard.press('Enter')
  await page.keyboard.type('kinetic_energy(')
  await expect(page.locator('.cm-code-signature')).toContainText('mass', { timeout: 15000 })
  await expect(page.locator('.cm-code-signature .cm-lsp-active-parameter')).toHaveText(/mass/)
  await page.keyboard.type('1, ')
  await expect(page.locator('.cm-code-signature .cm-lsp-active-parameter')).toHaveText(/speed/)
  await page.keyboard.type('2)')
  await expect(page.locator('.cm-code-signature')).toHaveCount(0)

  // F12 on the call goes to the definition, in the block above.
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('F12')
  // The cursor is at the name in the definition: what is typed goes there.
  await expect(async () => {
    await page.keyboard.type('X')
    await expect(editor('work.md').locator('.cm-content')).toContainText('def Xkinetic_energy', { timeout: 1000 })
  }).toPass({ timeout: 15000 })
})

test('says where a name is defined when the pointer rests on it, and goes there', async () => {
  test.setTimeout(90000)
  await fs.writeFile(path.join(workspace, 'helpers.py'), HELPERS)
  await open('main.py', 'from helpers import kinetic_energy\n\nkinetic_energy(2, 3)\n')
  const tooltip = page.locator('.cm-lsp-hover-tooltip')
  // A server that has only just started may have nothing to say yet: the pointer moves away and back, as a person's would.
  await expect(async () => {
    await page.mouse.move(0, 0)
    await hover('main.py', 'kinetic_energy(2, 3)')
    await expect(tooltip).toContainText('kinetic energy of a moving mass', { timeout: 3000 })
  }).toPass({ timeout: 40000 })
  await expect(tooltip.locator('.cm-hover-signature')).toHaveText('def kinetic_energy(mass, speed)')
  await expect(tooltip.locator('.cm-hover-summary')).toContainText('kinetic energy of a moving mass')
  await tooltip.locator('.cm-hover-toggle').click()
  await expect(tooltip.locator('.cm-hover-details')).toContainText(/mass: (Any|Unknown)/)
  const link = tooltip.locator('.cm-code-definition-link')
  await expect(link).toHaveText('Defined in helpers.py, line 1')
  await link.dispatchEvent('mousedown')
  await expect(editor('helpers.py')).toBeVisible()
})

test('adds the import a suggestion needs, in a file and at the top of a code block', async () => {
  test.setTimeout(120000)
  await fs.writeFile(path.join(workspace, 'helpers.py'), HELPERS)
  await open('uses.py', 'x = 1\n')
  const option = (file: string) => editor(file).locator('.cm-tooltip-autocomplete').getByRole('option', { name: /kinetic_energy/ }).first()
  /** Types `kinetic_e` and takes the suggestion from helpers, asking again while pyright reads the folder. */
  const take = async (file: string): Promise<void> => {
    await page.keyboard.type('kinetic_e')
    await expect(async () => {
      if (!(await option(file).isVisible())) await page.keyboard.press('Control+Space')
      await expect(option(file)).toBeVisible({ timeout: 3000 })
    }).toPass({ timeout: 60000 })
    await page.waitForTimeout(150)
    await page.keyboard.press('Enter')
  }
  await take('uses.py')
  await expect(editor('uses.py').locator('.cm-content')).toContainText('from helpers import kinetic_energy', { timeout: 5000 })

  await open('uses.md', 'Notes\n\n```python\nx = 1\n')
  await take('uses.md')
  await expect.poll(async () => (await fs.readFile(path.join(workspace, 'uses.md'), 'utf8')).replace(/\n+/g, '\n'), { timeout: 10000 }).toBe(
    'Notes\n```python\nfrom helpers import kinetic_energy\nx = 1\nkinetic_energy'
  )

  // In a callout, the import keeps the quote marks of the block.
  await open('quoted.md', '> [!example]\n> ```python\n> x = 1\n> ')
  await take('quoted.md')
  await expect
    .poll(async () => (await fs.readFile(path.join(workspace, 'quoted.md'), 'utf8')).replace(/\n(?:> \n)+/g, '\n'), { timeout: 10000 })
    .toBe('> [!example]\n> ```python\n> from helpers import kinetic_energy\n> x = 1\n> kinetic_energy')
})

test("underlines what is wrong in a notebook as soon as it opens, and keeps it in place as an earlier cell grows", async () => {
  test.setTimeout(90000)
  const notebook = {
    cells: [
      { cell_type: 'code', execution_count: null, id: 'first', metadata: {}, outputs: [], source: ['x = 1\n'] },
      { cell_type: 'code', execution_count: null, id: 'second', metadata: {}, outputs: [], source: ['print(undefined_speed)\n'] },
      { cell_type: 'code', execution_count: null, id: 'third', metadata: {}, outputs: [], source: ['print(x)\n'] }
    ],
    metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
    nbformat: 4,
    nbformat_minor: 5
  }
  await fs.writeFile(path.join(workspace, 'wrong.ipynb'), JSON.stringify(notebook))
  await treeItem('wrong.ipynb').click()
  const problem = page.locator('.nb-cell[data-cell="second"]').locator('.cm-lintRange-warning, .cm-lintRange-error')
  await expect(problem).toHaveText('undefined_speed', { timeout: 40000 })

  const first = page.locator('.nb-cell[data-cell="first"]')
  await first.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\ny = 2\nz = 3')
  await page.waitForTimeout(2500)
  await expect(problem).toHaveText('undefined_speed', { timeout: 20000 })
  const third = page.locator('.nb-cell[data-cell="third"]').locator('.cm-lintRange-warning, .cm-lintRange-error')
  await expect(third).toHaveCount(0)

  // Deleting the cell that defines x makes x unknown where it is used, without typing.
  await page.keyboard.press('Escape')
  await page.keyboard.press('d')
  await page.keyboard.press('d')
  await expect(page.locator('.nb-cell')).toHaveCount(2)
  await expect(third).toHaveText('x', { timeout: 20000 })
})

test('takes the underlines away when the code they were in is gone', async () => {
  test.setTimeout(90000)
  await open('gone.md', 'Notes\n\n```python\nprint(undefined_speed)\n```\n')
  const problem = editor('gone.md').locator('.cm-lintRange-warning, .cm-lintRange-error')
  await expect(problem.first()).toBeVisible({ timeout: 40000 })
  // The block becomes prose of about the same length.
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.type('Notes\n\nNo code here any more, only words written out.\n')
  // Long enough for the code to be sent and the linter to run again.
  await page.waitForTimeout(2500)
  expect(await problem.count()).toBe(0)
})

test("completes the scratchpad's cells through pyright, and goes to a definition in another cell", async () => {
  test.setTimeout(90000)
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  const bar = page.locator('.drafts')
  await bar.getByRole('tab', { name: 'Code Draft' }).click()
  await bar.locator('.nb-cell').first().locator('.cm-content').click()
  await page.keyboard.type('def kinetic_energy(mass, speed):\nreturn mass * speed ** 2 / 2')
  // Alt+Enter adds a cell below.
  await page.keyboard.press('Alt+Enter')
  const second = bar.locator('.nb-cell').nth(1)
  await expect(second.locator('.cm-content')).toBeFocused()
  await page.keyboard.type('kinetic_e')
  const option = second.locator('.cm-tooltip-autocomplete').getByRole('option').first()
  await expect(async () => {
    if (!(await option.textContent({ timeout: 2000 }).catch(() => null))?.match(/^kinetic_energy/)) await page.keyboard.press('Control+Space')
    await expect(option).toContainText(/^kinetic_energy/, { timeout: 3000 })
  }).toPass({ timeout: 40000 })
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('F12')
  // The first cell has the cursor at the name: what is typed goes there.
  await expect(async () => {
    await page.keyboard.type('X')
    await expect(bar.locator('.nb-cell').first().locator('.cm-content')).toContainText('def Xkinetic_energy', { timeout: 1000 })
  }).toPass({ timeout: 15000 })
})

test('leaves no list open in a cell that was left before it came', async () => {
  test.setTimeout(60000)
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  const bar = page.locator('.drafts')
  await bar.getByRole('tab', { name: 'Code Draft' }).click()
  await bar.locator('.nb-cell').last().locator('.cm-content').click()
  await page.keyboard.type('def kinetic_energy(mass, speed):\nreturn mass * speed ** 2 / 2')
  await page.keyboard.press('Alt+Enter')
  // The list is still being asked for when the cell is left.
  await page.keyboard.type('kinetic')
  await page.keyboard.press('Alt+Enter')
  const last = bar.locator('.nb-cell').last()
  await expect(last.locator('.cm-content')).toBeFocused()
  await page.waitForTimeout(3000)
  await expect(bar.locator('.cm-tooltip-autocomplete')).toHaveCount(0)
})

test('adds a name to an import in another cell of a notebook', async () => {
  test.setTimeout(120000)
  await fs.writeFile(path.join(workspace, 'helpers.py'), HELPERS + '\ndef potential_energy(mass, height):\n    return mass * 9.8 * height\n')
  const notebook = {
    cells: [
      { cell_type: 'code', execution_count: null, id: 'imports', metadata: {}, outputs: [], source: ['from helpers import potential_energy\n'] },
      { cell_type: 'code', execution_count: null, id: 'use', metadata: {}, outputs: [], source: ['x = 1\n'] }
    ],
    metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
    nbformat: 4,
    nbformat_minor: 5
  }
  await fs.writeFile(path.join(workspace, 'energy.ipynb'), JSON.stringify(notebook))
  await treeItem('energy.ipynb').click()
  const cell = page.locator('.nb-cell[data-cell="use"]')
  await cell.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\nkinetic_e')
  const option = cell.locator('.cm-tooltip-autocomplete').getByRole('option', { name: /kinetic_energy/ }).first()
  await expect(async () => {
    if (!(await option.isVisible())) await page.keyboard.press('Control+Space')
    await expect(option).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 60000 })
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  const imports = page.locator('.nb-cell[data-cell="imports"] .cm-content')
  await expect(imports).toContainText('kinetic_energy', { timeout: 5000 })
  await expect(imports).toContainText(/^from helpers import [\w, ]+$/)
  await expect(cell.locator('.cm-content')).not.toContainText('import')
})

test('finds semantic references, filters them and jumps to the correct call with Shift+F12', async () => {
  test.setTimeout(90000)
  await open('locations.py', 'def area(x):\n    return x*x\nprint(area(2), area(3))\n# area(4)\nunknown_marker\n')
  await expect(editor('locations.py').locator('.cm-lintRange-warning, .cm-lintRange-error').first()).toBeVisible({ timeout: 40000 })
  await page.keyboard.press(`${modifier}+Home`)
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+F12')
  const picker = page.getByRole('dialog', { name: 'Find references' })
  await expect(picker.locator('div button')).toHaveCount(3, { timeout: 15000 })
  await picker.getByRole('searchbox').fill('3:16')
  await expect(picker.locator('div button')).toHaveCount(1)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(picker).toHaveCount(0)
  await page.keyboard.type('X')
  await expect(editor('locations.py').locator('.cm-content')).toContainText('print(area(2), Xarea(3))')
})
