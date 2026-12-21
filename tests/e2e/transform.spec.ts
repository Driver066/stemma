import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('traces a point, changes composition order and restores the negative inverse branch', async () => {
  await fs.writeFile(path.join(workspace, 'functions.md'), 'Before\n\n```lab transform\n```\n\nAfter\n')
  await treeItem('functions.md').click()
  const lab = editor('functions.md').locator('.lab-transform')
  const value = (name: string) => lab.getByRole('spinbutton', { name, exact: true })
  const pair = lab.locator('.transform-pair')
  const record = lab.getByRole('button', { name: 'Record', exact: true })
  await expect(pair).toContainText('P (1, 1) → Q (3, 0)')
  const graph = lab.locator('.lab-board')
  await graph.scrollIntoViewIfNeeded()
  const box = (await graph.boundingBox())!
  const q = (await lab.locator('[data-shift]').boundingBox())!
  const x = q.x + q.width / 2, y = q.y + q.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - box.width * 32 / 656, y, { steps: 8 })
  await page.mouse.up()
  expect(Math.abs(Number(await value('c').inputValue()) - 1)).toBeLessThan(0.05)
  await value('b').fill('0')
  await value('b').press('Enter')
  await expect(lab.getByRole('alert')).toBeVisible()
  await expect(value('b')).toHaveValue('1')
  const slider = lab.getByRole('slider', { name: 'a', exact: true })
  await slider.click({ position: { x: 10, y: 6 } })
  await expect.poll(() => readFile('functions.md')).toContain('"a":-')
  await lab.getByText('Compose', { exact: true }).click()
  await value('u').fill('-2')
  await value('u').press('Enter')
  await expect(pair).toContainText('undefined')
  await lab.getByTitle('Swap composition order').click()
  await expect(pair).toContainText('P (-2, 4) → Q (-2, 2)')
  await record.click()
  await lab.getByLabel('Function f').selectOption('square')
  await lab.getByText('Inverse', { exact: true }).click()
  await expect(pair).toContainText('Q (4, 2)')
  await lab.getByLabel('Domain of f').selectOption('negative')
  await expect(pair).toContainText('Q (4, -2)')
  await record.click()
  await lab.getByLabel('Reset setup').click()
  await lab.getByLabel('Restore setup').last().click()
  await expect(pair).toContainText('Q (4, -2)')
  await lab.getByText('Insert Markdown table').click()
  await expect.poll(() => readFile('functions.md')).toContain('| (4, −2) |')
})
