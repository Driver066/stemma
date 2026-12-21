import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, showPanel, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const content = (name = 'work.md') => editor(name).locator('.cm-content')
const constants = () => page.locator('.constant-panel')
const search = () => constants().getByRole('searchbox')
const result = (id: string) => constants().locator(`[data-constant="${id}"]`)
const saved = async (name = 'work.md'): Promise<string | null> => {
  await expect(editor(name)).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  return readFile(name)
}

async function openFile(name: string, text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, name), text)
  await page.getByRole('tab', { name: 'Files' }).click()
  await treeItem(name).click()
  await content(name).click()
  await page.keyboard.press(`${modifier}+End`)
}

async function showConstants(): Promise<void> {
  await showPanel('constants')
  await expect(search()).toBeVisible()
}

test('lists the constants by group and finds them by name, symbol and pinyin initials', async () => {
  await showConstants()
  await expect(constants().locator('.constant-group h4').first()).toHaveText('Universal')
  await expect(result('planck')).toContainText('6.626')
  await expect(result('planck')).toContainText('exact')

  for (const query of ['planck constant', '普朗克', 'plkcs']) {
    await search().fill(query)
    await expect(constants().locator('.constant-item').first()).toHaveAttribute('data-constant', 'planck')
  }
  await search().fill('hbar')
  await expect(constants().locator('.constant-item').first()).toHaveAttribute('data-constant', 'reduced-planck')
  await search().fill('G')
  await expect(constants().locator('.constant-item').first()).toHaveAttribute('data-constant', 'gravitation')
  await search().fill('nothing like this')
  await expect(constants()).toContainText('No constant matches.')
})

test('inserts a constant with its unit, which Work Out Result then uses', async () => {
  // Both the inserted constants and the calculated result must reach disk.
  test.setTimeout(60_000)
  await openFile('work.md', 'Photon\n\nGiven ')
  await showConstants()
  await search().fill('planck')
  await result('planck')
    .getByRole('button', { name: /^Insert/ })
    .click()
  await search().fill('speed of light')
  await search().press('Enter')
  expect(await saved()).toBe(
    'Photon\n\nGiven $h = 6.62607015 \\times 10^{-34}\\,\\mathrm{J\\,s}$ $c = 299792458\\,\\mathrm{m/s}$'
  )

  // In math only the value goes in.
  await content().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\n\n$E = \\frac{h c}{500\\,\\mathrm{nm}} =$')
  await page.keyboard.press('ArrowLeft')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  await expect
    .poll(() => readFile('work.md'), { timeout: 15_000 })
    .toMatch(/\\mathrm\{nm\}\} \\approx 3\.97\d* \\times 10\^\{-19\}\\,\\mathrm\{J\}\$/)
})

test('rounds to the figures chosen, shows other units, and puts plain numbers into code', async () => {
  await openFile('work.md', 'Mass: $m = $')
  await page.keyboard.press('ArrowLeft')
  await showConstants()
  await constants().getByRole('combobox').selectOption({ label: '4 significant figures' })
  await search().fill('m_e')
  await result('electron-mass')
    .getByRole('button', { name: /^Insert/ })
    .click()
  expect(await saved()).toBe('Mass: $m = 9.109 \\times 10^{-31}\\,\\mathrm{kg}$')

  // The details give the energy equivalent too.
  await result('electron-mass').click()
  await expect(result('electron-mass').locator('.constant-row')).toHaveCount(2)
  await expect(result('electron-mass').locator('.constant-row[data-unit="MeV"]')).toBeVisible()

  await constants().getByRole('combobox').selectOption({ label: 'All' })
  await openFile('work.py', 'h = ')
  await showConstants()
  await search().fill('planck')
  await result('planck')
    .getByRole('button', { name: /^Insert/ })
    .click()
  expect(await saved('work.py')).toBe('h = 6.62607015e-34')
})

test('puts a plain number into a code block of a note, and keeps inline math apart from a digit after it', async () => {
  // Wait for both saves, including the first write while the Python server starts.
  test.setTimeout(60_000)
  await openFile('work.md', '```python\nh = \n```\n\n2 photons')
  // The end of `h = ` in the code block.
  await page.keyboard.press(`${modifier}+Home`)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('End')
  await showConstants()
  await search().fill('planck')
  await search().press('Enter')
  await expect(content()).toContainText('h = 6.62607015e-34')
  expect(await saved()).toContain('h = 6.62607015e-34\n```')

  await content().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('Home')
  await search().fill('speed of light')
  await search().press('Enter')
  expect(await saved()).toBe('```python\nh = 6.62607015e-34\n```\n\n$c = 299792458\\,\\mathrm{m/s}$ 2 photons')
})
