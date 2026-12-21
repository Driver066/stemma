import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function open(kind: 'series' | 'secant') {
  await fs.writeFile(path.join(workspace, 'limits.md'), 'Limits\n\n```lab ' + kind + '\n```\n\nEnd\n')
  await treeItem('limits.md').click()
  const lab = editor('limits.md').locator('.lab-' + kind)
  await expect(lab).toBeVisible()
  return lab
}

test('compares opposite secants, restores a hole and samples a custom expression', async () => {
  const lab = await open('secant')
  const step = lab.getByLabel('Step h')
  const results = lab.locator('.secant-results')
  const model = lab.getByLabel('Function', { exact: true })
  await lab.getByText('h ÷ 10').click()
  await expect(step).toHaveValue('0.1')
  await expect(results).toContainText('1.9')
  await expect(results).toContainText('2.1')
  await expect(results).toContainText('f′(a) = 2')
  const point = lab.locator('.secant-probe').last()
  await point.scrollIntoViewIfNeeded()
  const rect = (await point.boundingBox())!
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 24, y, { steps: 4 })
  await page.mouse.up()
  await expect(step).not.toHaveValue('0.1')
  await model.selectOption('hole')
  await expect(results).toContainText('f(a) = —')
  await expect(lab.locator('.lab-bottom')).toContainText('lim f(a−h) = 2')
  await lab.getByRole('button', { name: 'Record', exact: true }).click()
  await model.selectOption('custom')
  const formula = lab.getByLabel('Expression in x')
  await formula.fill('y+1')
  await formula.press('Enter')
  await expect(lab.getByRole('alert')).toBeVisible()
  await formula.fill('x^3+2')
  await formula.press('Enter')
  await expect(results).toContainText('f(a) = 2')
  await expect(results).not.toContainText('f′(a)')
  await lab.getByLabel('Restore setup').click()
  await expect(model).toHaveValue('hole')
  await lab.getByText('Insert Markdown table').click()
  await expect.poll(() => readFile('limits.md')).toContain('| (x² - 1)/(x - 1) | 1 | 1 | 1 | — | 3 | — | — | 2 | 2 | Does not exist |')
})

test('compares the harmonic and alternating series with the same index', async () => {
  const lab = await open('series')
  const model = lab.getByLabel('Sequence', { exact: true })
  const index = lab.getByLabel('Index n')
  const summary = lab.locator('.series-limits')
  await expect(lab.locator('.series-sum')).toContainText('1.9375')
  await model.selectOption('power')
  await index.fill('100')
  await index.press('Enter')
  await expect(lab.getByLabel('Plot range')).toHaveValue('100')
  await expect(summary).toContainText('Divergent')
  await model.selectOption('alternating')
  await expect(summary).toContainText('Conditionally convergent')
  await expect(summary).toContainText('ln 2')
  await lab.getByRole('button', { name: 'Record', exact: true }).click()
  await lab.getByLabel('Previous term').click()
  await expect(index).toHaveValue('99')
  await lab.getByLabel('Restore setup').click()
  await expect(index).toHaveValue('100')
  await expect.poll(() => readFile('limits.md')).toContain('"records":[{"kind":"series","model":"alternating"')
})
