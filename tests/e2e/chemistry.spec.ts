import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('chem.md')

async function openNote(text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'chem.md'), text)
  await treeItem('chem.md').click()
  await panel().getByText('last line').click()
}

test('typesets chemistry, marks an unbalanced equation, and balances it', async () => {
  await openNote('Burning: $\\ce{C3H8 + O2 -> CO2 + H2O}$ and $\\ce{2H2 + O2 -> 2H2O}$\n\nlast line\n')
  // mhchem typesets the formulas: the digits are subscripts.
  await expect(panel().locator('.cm-math-inline .katex').first()).toBeVisible()
  await expect(panel().locator('.cm-math-inline .msupsub').first()).toBeVisible()
  const flagged = panel().locator('.cm-math-flagged')
  await expect(flagged).toHaveCount(1)
  await expect(flagged.first()).toContainText('C')

  // The source of the formula shows its mark, which says what is off and balances it.
  await panel().getByText('Burning:').click()
  await page.keyboard.press('Home')
  for (let i = 0; i < 'Burning: $'.length + 2; i++) await page.keyboard.press('ArrowRight')
  const mark = panel().locator('.cm-lintRange-warning').first()
  await expect(mark).toBeVisible()
  await mark.hover()
  const tooltip = page.locator('.cm-tooltip-lint')
  await expect(tooltip).toContainText('This equation is not balanced: C is 3 on the left and 1 on the right')
  await tooltip.locator('.cm-diagnosticAction', { hasText: 'Balance' }).click()
  await expect.poll(() => readFile('chem.md')).toBe(
    'Burning: $\\ce{C3H8 + 5O2 -> 3CO2 + 4H2O}$ and $\\ce{2H2 + O2 -> 2H2O}$\n\nlast line\n'
  )
  await panel().getByText('last line').click()
  await expect(flagged).toHaveCount(0)
})

test('shows the molar mass of a formula it is pointed at', async () => {
  await openNote('Water is $\\ce{H2O}$.\n\nlast line\n')
  const box = await panel().locator('.cm-math-inline .katex').first().boundingBox()
  if (!box) throw new Error('the formula is not shown')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const card = page.locator('.cm-tooltip .cm-chem-card')
  await expect(card).toContainText('M = 18.015 g/mol')
  await expect(card).toContainText('88.81%')
})

test('the chemistry sidebar looks up elements and molar masses and inserts them', async () => {
  await openNote('Mass: \n\nlast line\n')
  await panel().getByText('Mass:').click()
  await page.keyboard.press('End')
  await page.locator('.sidebar-tabs [data-view="chemistry"]').click()
  const view = page.locator('.chemistry-panel')
  await view.locator('.chem-search').fill('iron')
  await expect(view.locator('.element-details')).toContainText('55.845')
  await expect(view.locator('.element-details')).toContainText('Transition metal')
  await expect(view.locator('.periodic-cell[aria-pressed="true"]')).toHaveAttribute('data-symbol', 'Fe')
  await view.getByRole('button', { name: 'Insert Atomic Weight' }).click()
  await expect.poll(() => readFile('chem.md')).toBe('Mass: $55.845\\,\\mathrm{g/mol}$\n\nlast line\n')

  await view.locator('.chem-search').fill('CuSO4*5H2O')
  await expect(view.locator('.molar-mass')).toContainText('M = 249.677 g/mol')
  await panel().getByText('last line').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await view.getByRole('button', { name: 'Insert Molar Mass' }).click()
  await expect
    .poll(() => readFile('chem.md'))
    .toBe('Mass: $55.845\\,\\mathrm{g/mol}$\n\nlast line\n$$\nM(\\ce{CuSO4*5H2O}) = 249.677\\,\\mathrm{g/mol}\n$$\n')

  // The full table opens in a tab.
  await view.getByRole('button', { name: 'Open the Full Table' }).click()
  await expect(page.locator('.periodic-page .periodic-cell')).toHaveCount(118)
})

test('writes chemistry from the format bar and with cee', async () => {
  await openNote('one\n\nlast line\n')
  await panel().getByText('one').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' cee')
  await page.keyboard.type('Zn + Cu^2+')
  await expect.poll(() => readFile('chem.md')).toBe('one $\\ce{Zn + Cu^2+}$\n\nlast line\n')
  // An arrow from the bar goes into the \ce{} the cursor is in.
  await chooseFromNextMenu('Reaction Arrow    ->')
  await panel().locator('.format-bar').getByRole('button', { name: 'Chemistry' }).click()
  await page.keyboard.type('Zn^2+ + Cu')
  await expect.poll(() => readFile('chem.md')).toBe('one $\\ce{Zn + Cu^2+ -> Zn^2+ + Cu}$\n\nlast line\n')
})
