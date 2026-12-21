import { expect, test } from '@playwright/test'
import type { Locator } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function openPhasor() {
  await fs.writeFile(path.join(workspace, 'wave.md'), 'Rotation\n\n```lab phasor\n```\n')
  await treeItem('wave.md').click()
  const lab = editor('wave.md').locator('.lab-phasor')
  await expect(lab).toBeVisible()
  return lab
}

async function enter(input: Locator, value: string) {
  await input.fill(value)
  await input.press('Enter')
}

test('multiplies a rotating phasor by i, advances a quarter period and restores a recorded reading', async () => {
  const lab = await openPhasor()
  await enter(lab.getByLabel('Amplitude A'), '2')
  await enter(lab.getByLabel('Initial phase φ'), '0')
  const multiply = lab.getByLabel('Complex multiplication')
  const record = lab.getByRole('button', { name: 'Record', exact: true })
  await record.click()
  await multiply.check()
  await lab.getByRole('button', { name: 'i', exact: true }).click()
  await record.click()

  const rows = lab.locator('.lab-log tbody tr')
  await expect(rows.nth(1).locator('td')).toHaveText([
    '2', '2', '3.14159', '0', '0', '0', '1', '0', '2 + 0i', '0 + 1i', '0 + 2i', ''
  ])
  await lab.getByRole('button', { name: /quarter period/ }).click()
  await expect(lab.getByLabel('Time t')).toHaveValue('0.5')
  await record.click()
  await expect(rows.nth(2).locator('td')).toHaveText([
    '3', '2', '3.14159', '0', '0.5', '1.5708', '0', '1', '0 + 2i', '0 + 1i', '-2 + 0i', ''
  ])
  await lab.getByLabel('Restore setup').first().click()
  await expect(multiply).not.toBeChecked()
  await expect(lab.getByLabel('Time t')).toHaveValue('0')
  await lab.getByText('Insert Markdown table').click()
  await expect.poll(() => readFile('wave.md')).toContain('| 2 + 0i | 0 + 1i | 0 + 2i |')
})

test('converts exact radian input and links the unit circle and wave to distinct controls', async () => {
  const lab = await openPhasor()
  const phase = lab.getByLabel('Initial phase φ')
  const time = lab.getByLabel('Time t')
  await lab.getByRole('button', { name: 'rad', exact: true }).click()
  await phase.fill('π/0')
  await expect(phase).toHaveAttribute('aria-invalid', 'true')
  await phase.press('Enter')
  await expect(phase).toHaveValue('π/6')
  await enter(phase, '-π/2')
  await lab.getByRole('button', { name: '°', exact: true }).click()
  await expect(phase).toHaveValue('-90')
  await expect(lab).toContainText('z = Aeiθ = 0 - 1i')
  const omega = lab.getByLabel('Angular velocity ω')
  const step = lab.getByRole('button', { name: /quarter period/ })
  await enter(omega, '0')
  await expect(step).toBeDisabled()
  await enter(omega, '-pi')
  await expect(step).toBeEnabled()

  async function dragAcross(graph: Locator) {
    await graph.scrollIntoViewIfNeeded()
    const { x, y, width, height } = (await graph.boundingBox())!
    await page.mouse.move(x + width * 0.45, y + height * 0.35)
    await page.mouse.down()
    await page.mouse.move(x + width * 0.6, y + height * 0.35, { steps: 5 })
    await page.mouse.up()
  }
  await dragAcross(lab.locator('.phasor-circle'))
  await expect(phase).not.toHaveValue('-90')
  await expect(time).toHaveValue('0')
  const moved = await phase.inputValue()
  await dragAcross(lab.locator('.phasor-wave'))
  await expect(time).not.toHaveValue('0')
  await expect(phase).toHaveValue(moved)
})
