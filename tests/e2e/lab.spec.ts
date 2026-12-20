import { expect, test } from '@playwright/test'
import type { Locator } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function open(kind: string) {
  await fs.writeFile(path.join(workspace, 'lab.md'), 'Before\n\n```lab ' + kind + '\n```\n\nAfter\n')
  await treeItem('lab.md').click()
  const lab = editor('lab.md').locator('.lab')
  await expect(lab).toBeVisible()
  return lab
}

async function drag(target: Locator, dx: number, dy: number) {
  await target.scrollIntoViewIfNeeded()
  const rect = (await target.boundingBox())!
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 10 })
  await page.mouse.up()
}

test('measures a swing, moves the bob, restores a run and inserts a table', async () => {
  const lab = await open('pendulum')
  const save = lab.getByRole('button', { name: 'Record', exact: true })
  await expect(save).toBeDisabled()
  await lab.getByLabel('Playback speed').selectOption('4')
  await lab.getByRole('button', { name: 'Release both' }).click()
  await save.click()
  await expect(lab.locator('tbody')).toContainText('2.1529')
  await drag(lab.locator('.lab-bob').last(), -48, 32)
  await expect(lab.getByLabel('Angle B')).not.toHaveValue('60')
  await lab.getByLabel('Restore setup').click()
  await expect(lab.getByLabel('Angle B')).toHaveValue('60')
  await lab.getByText('Insert Markdown table').click()
  await expect.poll(() => readFile('lab.md')).toContain('| 9.81 | 5 | 1 | 2.0070 | 60 | 1 | 2.1529 |')
  await expect.poll(() => readFile('lab.md')).toContain('"records":[{"kind":"pendulum"')
  await lab.getByLabel('Edit source').click()
  await expect(editor('lab.md').locator('.cm-line', { hasText: '```lab pendulum' })).toBeVisible()
})

test('switches a circuit, drags parts, and wires a floating meter', async () => {
  const lab = await open('circuit')
  const switchPart = lab.getByLabel('Switch 2')
  await expect(lab.locator('.lab-bottom')).toContainText('-60 mA')
  await switchPart.click()
  await expect(lab.locator('.lab-bottom')).toContainText('No current')
  await switchPart.click()
  await drag(lab.getByLabel('Resistor 4'), 22, 15)
  await lab.getByLabel('Resistance').fill('200')
  await page.keyboard.press('Enter')
  await expect(lab.locator('.lab-bottom')).toContainText('30 mA')
  await lab.getByLabel('Remove wire 6').press('Enter')
  await lab.getByLabel('Voltmeter 5').click()
  await expect(lab.locator('.lab-bottom')).toContainText('Floating')
  await lab.getByLabel('R4 Negative terminal').click()
  await expect(lab.getByLabel('R4 Negative terminal')).toHaveAttribute('aria-pressed', 'true')
  await lab.getByLabel('V5 Negative terminal').click()
  await expect(lab.locator('.lab-wire')).toHaveCount(6)
  await expect(lab.locator('.lab-bottom')).toContainText('U 6 V')
  await lab.getByLabel('Circuit templates').selectOption('empty')
  await lab.getByRole('button', { name: 'Battery', exact: true }).click()
  await expect(lab.locator('.lab-part')).toHaveCount(1)
  await lab.getByLabel('E1 Positive terminal').dragTo(lab.getByLabel('E1 Negative terminal'))
  await expect(lab.locator('.lab-error')).toContainText('Short circuit')
})

test('aligns the flask and judges the indicator before revealing the titration curve', async () => {
  const lab = await open('titration')
  await drag(lab.getByLabel('Conical flask'), 45, 0)
  await expect(lab.getByText('+5 mL')).toBeDisabled()
  await lab.getByText('Align flask').click()
  await lab.getByLabel('Judge by color').check()
  await expect(lab.locator('.lab-curve')).toHaveCount(0)
  for (let i = 0; i < 5; i++) await lab.getByText('+5 mL').click()
  await lab.getByText('One drop', { exact: false }).first().click()
  await lab.getByText('Mark endpoint').click()
  await expect(lab.locator('tbody')).toContainText('25.05')
  await expect(lab.locator('.lab-curve')).toBeVisible()
  await lab.getByText('Undo one drop').click()
  await expect(lab.locator('.lab-tools')).toContainText('pH 7.000')
  await drag(lab.getByLabel('Tap · drag to dispense'), 60, 0)
  await expect(lab.locator('.lab-tools')).not.toContainText('25.00 mL')
  await lab.getByLabel('Restore setup').click()
  await expect.poll(() => readFile('lab.md')).toContain('"added":25.05')
})

test('inserts another lab from the Markdown menu and undoes one gesture without changing its neighbor', async () => {
  await open('titration')
  const panel = editor('lab.md')
  await panel.getByText('After', { exact: true }).click()
  await page.keyboard.press('End')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'lang:insert:md.lab.titration')
  })
  const labs = panel.locator('.lab')
  await expect(labs).toHaveCount(2)
  await labs.last().getByText('+5 mL').click()
  await expect(labs.last().locator('.lab-tools')).toContainText('Added 5.00 mL')
  await expect(labs.first().locator('.lab-tools')).toContainText('Added 0.00 mL')
  await panel.getByText('Before', { exact: true }).click()
  await page.keyboard.press(`${modifier}+z`)
  await expect(labs.last().locator('.lab-tools')).toContainText('Added 0.00 mL')
  await expect(labs).toHaveCount(2)
})
