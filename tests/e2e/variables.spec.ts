import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, showPanel, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const NOTE = [
  'A cart of mass $m = 2\\,\\mathrm{kg}$, with $g = 9.81\\,\\mathrm{m/s^2}$.',
  '',
  '# Problem 1',
  '',
  '> [!given] Given',
  '> $h = 3\\,\\mathrm{m}$ and $x > 0$',
  '',
  '$U = m g h$',
  '',
  '$f(x) = x^2 + 1$',
  '',
  'end of one',
  '',
  '# Problem 2',
  '',
  '$m = 5\\,\\mathrm{kg}$',
  '',
  'end of two'
].join('\n')

const panel = () => page.locator('.variables-panel')
const entry = (name: string) => panel().locator(`.variables-item[data-name="${name}"]`)

async function openNote(text = NOTE): Promise<void> {
  await fs.writeFile(path.join(workspace, 'work.md'), text)
  await treeItem('work.md').click()
  await editor('work.md').locator('.cm-content').click()
}

/** Puts the cursor at the end of the line that has `text`. */
async function cursorAfter(text: string): Promise<void> {
  await editor('work.md').locator('.cm-line', { hasText: text }).click()
  await page.keyboard.press('End')
}

test('lists the values, functions and conditions the math at the cursor can use', async () => {
  await openNote()
  await showPanel('variables')
  await expect(panel()).toBeVisible()

  await cursorAfter('end of one')
  await expect(panel().locator('.variables-scope')).toContainText('This section: Problem 1')
  await expect(entry('m')).toBeVisible()
  await expect(entry('h')).toContainText('Given')
  // The value worked out where the definition does not show it.
  await expect(entry('U').locator('.variables-value')).toContainText('58.86')
  await expect(entry('f')).toBeVisible()
  await expect(entry('x > 0')).toContainText('Symbolic math takes it as positive')

  // Another section: what Problem 1 gave is not there, and m is given again.
  await cursorAfter('end of two')
  await expect(panel().locator('.variables-scope')).toContainText('This section: Problem 2')
  await expect(entry('U')).toHaveCount(0)
  await expect(entry('m')).toContainText('Given 1 time(s) before; the last counts')

  // The whole file, as the setting says.
  await panel().getByRole('combobox', { name: 'Values to use' }).selectOption('file')
  await expect.poll(async () => (await storedSettings()).valueScope).toBe('file')
  await expect(entry('U')).toBeVisible()
  await expect(panel().locator('.variables-scope')).toContainText('The whole file')
})

test('keeps shared values but leaves each exercise’s assumptions and answers behind', async () => {
  await openNote([
    '## Practice', '', '> [!given]', '> $m = 2$', '',
    '> [!exercise] First %%has one%%', '>', '> > [!given]', '> > $x > 0$', '', '$h = 3$', '', 'first answer', '',
    '> [!exercise] Second %%has two%%', '', 'second answer', '', '$y = \\sqrt{x^2} = x$'
  ].join('\n'))
  await showPanel('variables')
  await cursorAfter('first answer')
  await expect(entry('m')).toBeVisible()
  await expect(entry('h')).toBeVisible()
  await expect(entry('x > 0')).toBeVisible()
  await cursorAfter('second answer')
  await expect(entry('h')).toHaveCount(0)
  await expect(entry('x > 0')).toHaveCount(0)
  await expect(entry('m')).toBeVisible()
  await expect(panel().locator('.variables-scope')).toHaveText(/This section: Practice(?! ›)/)
  await panel().getByRole('combobox', { name: 'Values to use' }).selectOption('file')
  await expect(panel().locator('.variables-scope')).toContainText('The whole file')
  await expect(entry('m')).toBeVisible()
  await expect(entry('h')).toHaveCount(0)
  await expect(entry('x > 0')).toHaveCount(0)
  await expect(editor('work.md').locator('.cm-math-flagged')).toHaveCount(1)
})

test('goes to where an entry was written, and puts its symbol in at the cursor', async () => {
  await openNote()
  await showPanel('variables')
  await cursorAfter('end of one')
  await expect(entry('U')).toBeVisible()

  await entry('U').click()
  await expect(page.locator('.status-bar')).toContainText('Ln 8,')

  await cursorAfter('end of one')
  await entry('U').hover()
  await entry('U').getByRole('button', { name: 'Put in at the cursor: U' }).click()
  await expect.poll(() => readFile('work.md')).toContain('end of one$U$')
})

test('asks for a note when the file is not one', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  await showPanel('variables')
  await expect(panel().locator('.panel-empty')).toHaveText('No note open.')
  await page.keyboard.press(`${modifier}+W`)
})

test('tells equations, checks and solutions from values and conditions', async () => {
  const well = [
    '# A double well',
    '',
    '> [!given] Given',
    '> $V_0 = 4.00\\,\\mathrm{J}$, $a = 2.00\\,\\mathrm{m}$, $x_0 = 2.00\\,\\mathrm{m}$, $E = 1.00\\,\\mathrm{J}$',
    '',
    '$V(x) = V_0 \\left[\\left(\\frac{x}{a}\\right)^2 - 1\\right]^2$',
    '',
    '$V(x_0) = 4\\,\\mathrm{J} \\cdot (0)^2 = 0\\,\\mathrm{J}$',
    '',
    'Since $V(x_0) \\le E$, it can be reached.',
    '',
    '$E = V(x)$',
    '',
    '$\\left(\\frac{x}{a}\\right)^2 = \\frac{1}{2} \\implies x = \\pm\\sqrt{2}\\,\\mathrm{m}$',
    '',
    '$\\left(\\frac{x}{a}\\right)^2 = \\frac{3}{2} \\implies x = \\pm\\sqrt{6}\\,\\mathrm{m}$',
    '',
    '$x > 0$',
    '',
    'end of the well'
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'well.md'), well)
  await treeItem('well.md').click()
  await editor('well.md').locator('.cm-line', { hasText: 'end of the well' }).click()
  await page.keyboard.press('End')
  await showPanel('variables')
  await panel().getByRole('combobox', { name: 'Values to use' }).selectOption('section')

  // E stays the value given; E = V(x) is an equation to solve.
  await expect(entry('E')).toContainText('1.00')
  await expect(entry('E')).not.toContainText('before')
  await expect(panel().locator('[data-group="equations"] .variables-item')).toHaveCount(1)
  await expect(panel().locator('[data-group="equations"]')).toContainText('an equation to solve')
  // V(x_0) ≤ E is a check, which holds; x > 0 is a condition.
  await expect(panel().locator('[data-group="checks"] .variables-verdict')).toHaveAttribute('data-verdict', 'holds')
  await expect(panel().locator('[data-group="assumptions"] .variables-item')).toHaveCount(1)
  // Both cases' solutions are listed, neither as a value of x.
  await expect(panel().locator('[data-group="results"] .variables-item')).toHaveCount(2)
  await expect(entry('x')).toHaveCount(0)
  if (process.env.STEMMA_SHOTS) await page.screenshot({ path: process.env.STEMMA_SHOTS })
})

test('shows a long formula whole and the line of a long heading in a narrow panel', async () => {
  const orbit = [
    '# 4. An inverse-square orbit with inward launch velocity and a heading too long for the panel',
    '',
    '> [!given] Given',
    '> $m = 2.00\\,\\mathrm{kg}$, $\\kappa = 36.0\\,\\mathrm{J \\cdot m}$, $r_0 = 4.00\\,\\mathrm{m}$, $v_{r,0} = -1.50\\,\\mathrm{m/s}$, $v_{\\theta,0} = 1.50\\,\\mathrm{m/s}$',
    '',
    '$V = -\\frac{\\kappa}{r}$',
    '',
    '$E = \\frac{1}{2} m \\cdot (v_{r,0}^2 + v_{\\theta,0}^2) - \\frac{\\kappa}{r_0} = 1\\,\\mathrm{kg} \\cdot 4.5\\,\\mathrm{m^2/s^2} - 9\\,\\mathrm{J} = -4.5\\,\\mathrm{J}$',
    '',
    'end of the orbit'
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'orbit.md'), orbit)
  await treeItem('orbit.md').click()
  await editor('orbit.md').locator('.cm-line', { hasText: 'end of the orbit' }).click()
  await page.keyboard.press('End')
  await showPanel('variables')
  await panel().getByRole('combobox', { name: 'Values to use' }).selectOption('section')
  await expect(entry('E')).toBeVisible()

  // The formula breaks over lines rather than running out of the panel.
  const math = entry('E').locator('.variables-math')
  const fits = await math.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)
  expect(fits).toBe(true)
  const tall = await math.evaluate((element) => element.getBoundingClientRect().height)
  expect(tall).toBeGreaterThan(30)
  // The heading loses its start; the line of the cursor stays.
  const scope = panel().locator('.variables-scope')
  await expect(scope.locator('.variables-scope-fixed').last()).toBeVisible()
  const clipped = await scope.locator('.variables-scope-heading').evaluate((element) => element.scrollWidth > element.clientWidth)
  expect(clipped).toBe(true)
  const line = await scope.locator('.variables-scope-fixed').last().evaluate((element) => {
    const box = element.getBoundingClientRect()
    const outer = (element.parentElement as HTMLElement).getBoundingClientRect()
    return box.right <= outer.right + 1
  })
  expect(line).toBe(true)
  if (process.env.STEMMA_SHOTS) await panel().screenshot({ path: process.env.STEMMA_SHOTS.replace(/\.png$/, '-narrow.png') })
})
