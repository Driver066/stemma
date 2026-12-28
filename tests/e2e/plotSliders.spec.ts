import { test, expect } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()
const plot = () => editor('sliders.md').locator('.cm-plot')

async function openPlot(source: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'sliders.md'), 'Plot\n\n```plot\n' + source + '\n```\n')
  await treeItem('sliders.md').click()
  await expect(plot()).toBeVisible()
}

test('preserves a typed number off the slider steps and continuous keyboard control', async () => {
  await openPlot('a = 0.01, 0 \\le a \\le 10\ny = a x')
  const slider = plot().getByRole('slider', { name: 'a', exact: true })
  const display = plot().locator('.cm-plot-slider-value')
  await expect(display).toHaveText('0.01')
  await expect(slider).toHaveValue('0.01')
  await display.click()
  const field = plot().getByRole('spinbutton')
  await field.fill('0.123456789')
  await field.press('Enter')
  await expect(display).toHaveText('0.123456789')
  await expect.poll(() => readFile('sliders.md')).toContain('a = 0.123456789,')
  await display.click()
  await field.fill('11')
  await field.press('Enter')
  await expect(field).toBeVisible()
  await field.press('Escape')
  await expect(display).toHaveText('0.123456789')
  await display.click()
  await field.fill('1')
  await field.press('Enter')
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(slider).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveValue('1.1')
  await expect.poll(() => readFile('sliders.md')).toContain('a = 1.1,')
  // Exercise a real mouse adjustment, independent of the keyboard events.
  const box = (await slider.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const value = await slider.inputValue()
  expect(Number(value)).toBeCloseTo(5, 0)
  await expect.poll(() => readFile('sliders.md')).toContain('a = ' + value + ',')
})

test('plays once to the exact endpoint while another bouncing slider keeps running', async () => {
  await openPlot('y = a x + b\na = 1\nb = 2')
  const a = plot().locator('.cm-plot-slider').first()
  const b = plot().locator('.cm-plot-slider').last()
  await a.getByRole('combobox', { name: 'Playback mode for a' }).selectOption('once')
  await a.getByRole('combobox', { name: 'Playback speed for a' }).selectOption('4')
  await b.locator('.cm-plot-mode').selectOption('bounce')
  const play = b.getByRole('button', { name: 'Play b', exact: true })
  const pause = b.getByRole('button', { name: 'Pause b', exact: true })
  // Font fallback used to show a color emoji for play and wrap pause onto two lines.
  await expect(play).toHaveText('')
  await expect(play.locator('svg[aria-hidden=true]')).toBeVisible()
  const height = (await play.boundingBox())!.height
  await play.click()
  await expect(pause).toHaveText('')
  await expect(pause.locator('svg[aria-hidden=true]')).toBeVisible()
  expect((await pause.boundingBox())!.height).toBe(height)
  await a.getByRole('button', { name: 'Play a', exact: true }).click()
  await expect(a.getByRole('slider')).toHaveValue('10')
  await expect(a.getByRole('button', { name: 'Play a', exact: true })).toBeVisible()
  await expect(a.getByRole('slider')).toHaveAttribute('max', '10')
  await expect(a.locator('.cm-plot-speed')).toHaveValue('4')
  await expect(a.locator('.cm-plot-mode')).toHaveValue('once')
  await expect.poll(() => readFile('sliders.md')).toContain('a = 10\n')
  await expect(b.locator('.cm-plot-mode')).toHaveValue('bounce')
  const value = await b.getByRole('slider').inputValue()
  await expect(b.getByRole('slider')).not.toHaveValue(value)
  await pause.click()
  await expect(play.locator('svg')).toBeVisible()
})
