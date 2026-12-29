import { expect, test } from '@playwright/test'
import { app, page, storedSettings, treeItem, useWorkspace } from './harness'

/** The settings screen: its pages, and the search over all of them. */

useWorkspace()

async function openSettings(): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'settings')
  })
  await expect(page.locator('.settings-nav')).toBeVisible()
}

const search = () => page.getByRole('searchbox', { name: 'Search settings' })
const shown = (name: string) => page.locator('.settings-results .settings-row:not([hidden])', { hasText: name })

test('keeps the scroll position when switching away from the Settings tab and back', async () => {
  await treeItem('README.md').click()
  await openSettings()
  await page.getByRole('tab', { name: 'Appearance', exact: true }).click()
  const content = page.locator('.settings-scroll')
  const settings = page.locator('.dv-tab', { hasText: 'Settings' })
  const note = page.locator('.dv-tab', { hasText: 'README.md' })

  for (const top of [480, 240, 0]) {
    await content.evaluate((element, offset) => {
      element.scrollTop = offset
    }, top)
    await expect(content).toHaveJSProperty('scrollTop', top)
    await note.click()
    await expect(content).toBeHidden()
    await settings.click()
    await expect(content).toHaveJSProperty('scrollTop', top)
  }
})

test('restores the bottom of General after the environment report arrives', async () => {
  await openSettings()
  const content = page.locator('.settings-scroll')
  const general = page.getByRole('tab', { name: 'General', exact: true })
  await general.click()
  await expect(content.locator('.env-check-row').first()).toBeVisible({ timeout: 20000 })
  const top = await content.evaluate((box) => {
    box.scrollTop = box.scrollHeight
    return box.scrollTop
  })
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()

  // Keep the initial empty state long enough for the browser's scroll event.
  const delay = await page.addStyleTag({ content: '.env-check-row { display: none !important }' })
  await general.click()
  await expect(content.locator('.env-check[aria-busy="false"]')).toBeVisible({ timeout: 20000 })
  await expect.poll(() => content.evaluate((box) => box.scrollTop)).toBeLessThan(top)
  await delay.evaluate((el) => el.parentNode?.removeChild(el))
  await expect.poll(() => content.evaluate((box, y) => Math.abs(box.scrollTop - y), top)).toBeLessThanOrEqual(1)
})

test('jumps to a group and keeps separate positions for pages and search results', async () => {
  await openSettings()
  const content = page.locator('.settings-scroll')
  const appearance = page.getByRole('tab', { name: 'Appearance', exact: true })
  const editor = page.getByRole('tab', { name: 'Editor', exact: true })
  await appearance.click()
  const jump = page.getByRole('combobox', { name: 'Jump to group' })
  await jump.selectOption({ label: 'Text' })
  const text = page.getByRole('heading', { name: 'Text', exact: true })
  await expect(text).toBeFocused()
  await expect(text).toBeInViewport()
  await expect(jump).toHaveValue('')
  const top = await content.evaluate((box) => box.scrollTop)
  expect(top).toBeGreaterThan(0)

  await editor.click()
  await expect(content).toHaveJSProperty('scrollTop', 0)
  await content.evaluate((box) => { box.scrollTop = 320 })
  await appearance.click()
  await expect(text).toBeInViewport()
  await expect.poll(() => content.evaluate((box, y) => Math.abs(box.scrollTop - y), top)).toBeLessThanOrEqual(1)
  await search().fill('appearance')
  await expect(content).toHaveJSProperty('scrollTop', 0)
  await content.evaluate((box) => { box.scrollTop = 200 })
  await search().press('Escape')
  await expect(text).toBeInViewport()
  await expect.poll(() => content.evaluate((box, y) => Math.abs(box.scrollTop - y), top)).toBeLessThanOrEqual(1)
  await editor.click()
  await expect(content).toHaveJSProperty('scrollTop', 320)
})

test('keeps what happens on Save together, and spelling on a page of its own', async () => {
  await openSettings()
  await page.getByRole('tab', { name: 'General', exact: true }).click()
  const saving = page.locator('.settings-group', { has: page.getByRole('heading', { name: 'Saving' }) })
  await expect(saving.getByRole('switch', { name: 'Save automatically' })).toBeVisible()
  await expect(saving.getByRole('switch', { name: 'Space Chinese and English when pressing Save' })).toBeVisible()
  await expect(saving.getByRole('switch', { name: 'Format code when pressing Save' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Preview links' })).toBeVisible()

  await page.getByRole('tab', { name: 'Spelling and grammar' }).click()
  await expect(page.getByRole('switch', { name: 'Check spelling' })).toBeVisible()
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  await expect(page.getByRole('switch', { name: 'Check spelling' })).toHaveCount(0)
  await expect(page.getByRole('switch', { name: 'Show the format bar' })).toBeVisible()
})

test('finds settings on every page, and they can be changed right there', async () => {
  await openSettings()
  await search().fill('pressing save')
  await expect(shown('Space Chinese and English when pressing Save')).toHaveCount(1)
  await expect(shown('Format code when pressing Save')).toHaveCount(1)
  await expect(shown('Preview links')).toHaveCount(0)
  // No page is chosen while searching.
  await expect(page.locator('.settings-nav-item[aria-selected="true"]')).toHaveCount(0)

  await page.getByRole('switch', { name: 'Format code when pressing Save' }).check()
  // The switch updates before the queued settings write. Allow for the
  // Windows rename retries, as in the language change test in modes.spec.ts.
  await expect.poll(async () => (await storedSettings()).formatOnSave, { timeout: 15000 }).toBe(true)

  // Words in an explanation count too, and so does the title of the page.
  await search().fill('ruff')
  await expect(shown('Python formatter')).toHaveCount(1)
  await search().fill('browser')
  await expect(page.locator('.settings-result-page:not([hidden])')).toHaveCount(1)
  await expect(page.getByRole('combobox', { name: 'Search engine' })).toBeVisible()

  await search().fill('nothing like this')
  await expect(page.getByText('No setting matches “nothing like this”.')).toBeVisible()

  // Escape clears the search and goes back to the page.
  await search().fill('dark')
  await search().press('Escape')
  await expect(search()).toHaveValue('')
  await expect(page.locator('.settings-nav-item[aria-selected="true"]')).toHaveCount(1)
})

test('opens the page of a result', async () => {
  await openSettings()
  await search().fill('tectonic')
  const latex = page.locator('.settings-result-page[data-page="latex"]')
  await expect(latex).toBeVisible()
  await latex.getByRole('button', { name: 'Open this page' }).click()
  await expect(search()).toHaveValue('')
  await expect(page.getByRole('tab', { name: 'LaTeX', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.settings-page-title')).toHaveText('LaTeX')
})

test('finds Chinese settings by pinyin', async () => {
  await page.evaluate(() => window.stemma.settings.update({ language: 'zh-CN' }))
  await openSettings()
  await page.getByRole('searchbox', { name: '搜索设置' }).fill('zdbc')
  await expect(shown('自动保存')).toHaveCount(1)
  await expect(page.locator('.settings-results .settings-row:not([hidden])')).toHaveCount(1)
})
