import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, showPanel, readFile, treeItem, useWorkspace, workspace } from './harness'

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
  const tooltip = page.locator('.cm-tooltip-lint')
  // Over the first species in the source, keep its composition with the warning.
  await mark.hover({ position: { x: 5, y: 6 } })
  await expect(tooltip.locator('.cm-chem-mass')).toContainText('44.097 g/mol')
  await page.keyboard.press('Escape')
  await panel().getByText('last line').hover()
  // Reopen the hover tooltip if it closes as the pointer moves to the action.
  await expect(async () => {
    await mark.hover({ timeout: 2000 })
    await expect(tooltip).toContainText('This equation is not balanced: C is 3 on the left and 1 on the right', { timeout: 3000 })
    await tooltip.locator('.cm-diagnosticAction', { hasText: 'Balance' }).click({ timeout: 2000 })
  }).toPass({ timeout: 10_000 })
  await expect.poll(() => readFile('chem.md')).toBe(
    'Burning: $\\ce{C3H8 + 5O2 -> 3CO2 + 4H2O}$ and $\\ce{2H2 + O2 -> 2H2O}$\n\nlast line\n'
  )
  await panel().getByText('last line').click()
  await expect(flagged).toHaveCount(0)
})

test('previews and applies the changed counts from typeset chemistry without repeating the diagnosis', async () => {
  await openNote('$\\ce{H2 + O2 -> H2O}$\n\nlast line\n')
  // A separate mass tooltip could appear a frame before the balance preview.
  const first = await panel().evaluateHandle((editor) => {
    let complete = false
    const observer = new MutationObserver(() => {
      const tip = editor.querySelector('.cm-tooltip-hover')
      if (!tip) return
      complete = !!tip.querySelector('.check-reaction') && !!tip.querySelector('.cm-chem-masses')
      observer.disconnect()
    })
    observer.observe(editor, { childList: true, subtree: true })
    return () => complete
  })
  await panel().locator('.cm-math-flagged .katex-html > .katex-base').first().hover()
  const card = page.locator('.cm-tooltip-hover')
  await expect(card.locator('.check-reaction mark')).toHaveText(['2', '2'])
  expect(await first.evaluate((read) => read())).toBe(true)
  await expect(card.locator('.check-reaction')).toHaveAttribute('aria-label', '2H2 + O2 -> 2H2O')
  await expect(card.locator('.cm-chem-status')).toHaveCount(0)
  await card.getByText('Molar masses').click()
  await expect(card.locator('.cm-chem-card')).toContainText('18.015 g/mol')
  await card.getByRole('button', { name: 'Balance', exact: true }).click()
  await expect.poll(() => readFile('chem.md')).toBe('$\\ce{2H2 + O2 -> 2H2O}$\n\nlast line\n')
})

test('keeps an unmarked first species with a later balance warning in the same formula', async () => {
  await openNote('$\\ce{NaCl}\\quad\\ce{H2 + O2 -> H2O}$\n\nlast line\n')
  await panel().locator('.cm-math-flagged .katex-html > .katex-base').first().hover()
  const card = panel().locator('.cm-tooltip-lint')
  await expect(card.locator('.check-reaction mark')).toHaveText(['2', '2'])
  const salt = card.locator('.cm-chem-card:has(.cm-chem-mass)')
  await expect(salt).toContainText('58.440 g/mol')
  await expect(salt.locator('tr')).toHaveCount(2)
  await card.getByText('Molar masses').click()
  await expect(card.locator('.cm-chem-masses')).toContainText('18.015 g/mol')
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
  await showPanel('chemistry')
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

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, command)
}

const saved = async (): Promise<string | null> => {
  await expect(panel()).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  return readFile('chem.md')
}

test('counts significant figures in a note that turns them on', async () => {
  const body = 'Given $m = 12.0\\,\\mathrm{g}$ and $M = 24.31\\,\\mathrm{g/mol}$.\n\n$n = \\frac{m}{M} =$'
  await fs.writeFile(path.join(workspace, 'chem.md'), body)
  await treeItem('chem.md').click()
  await panel().locator('.cm-content').click()
  await expect(page.locator('.status-sigfigs')).toHaveCount(0)
  await menuCommand('toggle-sigfigs')
  await expect(page.locator('.status-sigfigs')).toBeVisible()
  expect(await saved()).toBe(`---\nsigfigs: true\n---\n${body}`)

  // Inside the last formula, before its closing dollar.
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('ArrowLeft')
  await menuCommand('evaluate-math')
  await expect.poll(() => readFile('chem.md')).toContain('$n = \\frac{m}{M} = 0.494\\,\\mathrm{mol}$')

  // The status bar turns it off again.
  await page.locator('.status-sigfigs').click()
  await expect(page.locator('.status-sigfigs')).toHaveCount(0)
  await expect.poll(() => readFile('chem.md')).not.toContain('sigfigs')
})

test('works out ICE tables, reagent tables, calibration curves and TLC plates in a note', async () => {
  await openNote(
    [
      '```ice',
      'HA(aq) <=> H+(aq) + A-(aq)',
      'I: 0.10, 0, 0',
      'Ka = 1.8e-5',
      '```',
      '',
      '```reagents',
      'benzoic acid | C7H6O2 | 1.22 g | 1 equiv',
      'methanol | CH3OH | 3 equiv | d 0.792',
      'product: methyl benzoate | C8H8O2 | 1.05 g',
      '```',
      '',
      '```calibration',
      '0, 0.002',
      '1.0, 0.101',
      '2.0, 0.198',
      'unknown: 0.150',
      '```',
      '',
      '```tlc',
      'solvent: 3:1 hexanes/EtOAc',
      'front: 5.0 cm',
      'SM: 2.1',
      'co: 2.1, 3.4',
      'product: 3.4',
      '```',
      '',
      'last line',
      ''
    ].join('\n')
  )
  const ice = panel().locator('.cm-chem-block .chem-ice')
  await expect(ice.locator('.chem-ice-table tbody tr')).toHaveCount(3)
  await expect(ice).toContainText(/pH\s*=\s*2\.88/)
  const reagents = panel().locator('.cm-chem-block .chem-reagents')
  await expect(reagents.locator('tbody tr')).toHaveCount(3)
  await expect(reagents.locator('.chem-worked').first()).toBeVisible()
  await expect(reagents).toContainText('77.2 %')
  const curve = panel().locator('.cm-chem-block .chem-calibration')
  await expect(curve.locator('svg')).toBeVisible()
  await expect(curve).toContainText(/R2\s*=\s*0\.99/)
  const tlc = panel().locator('.cm-chem-block .chem-tlc')
  await expect(tlc.locator('svg ellipse')).toHaveCount(4)
  await expect(tlc.locator('tbody tr').nth(1)).toContainText('0.68')

  // A click shows the block's source, and what it works out to stays below while it is edited.
  await ice.click()
  await expect(panel().getByText('Ka = 1.8e-5')).toBeVisible()
  await expect(panel().locator('.cm-chem-block-below .chem-ice')).toBeVisible()
  // From the reaction to the constant: Ka ten times larger lowers the pH.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('End')
  await page.keyboard.press('Backspace')
  await page.keyboard.type('4')
  await expect(panel().locator('.cm-chem-block-below .chem-ice')).toContainText(/pH\s*=\s*2\.38/)
})
