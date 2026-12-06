import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('work.md')

async function openNote(text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'work.md'), text)
  await treeItem('work.md').click()
  await panel().locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
}

function command(name: string): Promise<void> {
  return app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, name)
}

test('draws a plot block in place, and a slider writes its value into it', async () => {
  await openNote('Plot\n\n```plot\ny = a\\sin x\nx^2 + y^2 = 4\na = 2\n```\n\nlast line')
  const plot = panel().locator('.cm-plot:not(.cm-plot-preview)')
  await expect(plot.locator('svg path[stroke="#2f7fe0"]')).toHaveCount(1)
  await expect(plot.locator('svg path[stroke="#e5484d"]')).toHaveCount(1)
  await expect(plot.locator('.cm-plot-legend-item')).toHaveCount(2)
  const slider = plot.locator('input[type=range]')
  await expect(slider).toHaveValue('2')
  // As a person lets go of the slider: its value changes, then is set.
  await slider.evaluate((input: HTMLInputElement) => {
    input.value = '3.5'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expect.poll(() => readFile('work.md')).toBe('Plot\n\n```plot\ny = a\\sin x\nx^2 + y^2 = 4\na = 3.5\n```\n\nlast line')
})

test('tells what a line of a plot is missing, and adds a slider for it', async () => {
  await openNote('Plot\n\n```plot\ny = k x\n```\n\nlast line')
  const plot = panel().locator('.cm-plot')
  await expect(plot.locator('.cm-plot-problem')).toContainText('Line 1: k has no value.')
  await plot.getByRole('button', { name: 'Add a slider for k' }).dispatchEvent('mousedown')
  await expect.poll(() => readFile('work.md')).toBe('Plot\n\n```plot\ny = k x\nk = 1\n```\n\nlast line')
  await expect(panel().locator('.cm-plot input[type=range]')).toHaveCount(1)
})

test('plots the formula at the cursor', async () => {
  await openNote('Work\n\n$$\nv = v_0 - g t\n$$\n\nlast line')
  await panel().locator('.cm-math-display').first().click()
  await command('plot-math')
  await expect.poll(() => readFile('work.md')).toBe(
    'Work\n\n$$\nv = v_0 - g t\n$$\n\n```plot\nv = v_0 - g t\nv_{0} = 1\ng = 1\nt \\in [0, 10]\n```\n\nlast line'
  )
  await expect(panel().locator('.cm-plot svg')).toHaveCount(1)
})
