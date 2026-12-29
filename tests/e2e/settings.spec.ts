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

test('locates the chosen result and returns to its query, position and focus', async () => {
  await openSettings()
  await search().fill('appearance')
  const box = page.locator('.settings-scroll')
  const link = shown('Note width').getByRole('button', { name: 'Show in context · Appearance › Text · Note width' })
  await link.evaluate((button) => button.scrollIntoView({ block: 'center' }))
  const top = await box.evaluate((el) => el.scrollTop)
  expect(top).toBeGreaterThan(0)
  await link.click()
  await expect(search()).toHaveValue('')
  const width = page.getByRole('radiogroup', { name: 'Note width' })
  await expect(width).toBeInViewport()
  await expect(width.locator('input:checked')).toBeFocused()
  await page.getByRole('button', { name: 'Back to results for “appearance”' }).click()
  await expect(search()).toHaveValue('appearance')
  await expect(link).toBeFocused()
  await expect.poll(() => box.evaluate((el, y) => Math.abs(el.scrollTop - y), top)).toBeLessThanOrEqual(1)
  await search().press('Escape')
  await expect(search()).toHaveValue('')
  await expect(page.locator('.settings-search-back')).toHaveCount(0)
})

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
  await expect(saving.getByRole('switch')).toHaveCount(1)
  const manual = page.locator('.settings-group', { has: page.getByRole('heading', { name: /Only when pressing Save/ }) })
  await expect(manual.locator('h3')).toContainText(process.platform === 'darwin' ? '⌘S' : 'Ctrl+S')
  await expect(manual.getByRole('switch', { name: 'Space Chinese and English' })).toBeVisible()
  await expect(manual.getByRole('switch', { name: 'Format code' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Preview links' })).toBeVisible()

  await page.getByRole('tab', { name: 'Spelling and grammar' }).click()
  await expect(page.getByRole('switch', { name: 'Check spelling' })).toBeVisible()
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  await expect(page.getByRole('switch', { name: 'Check spelling' })).toHaveCount(0)
  await expect(page.getByRole('switch', { name: 'Show the format bar' })).toBeVisible()
})

test('links to the Python formatter from the saving options and search results', async () => {
  await openSettings()
  await page.getByRole('tab', { name: 'General', exact: true }).click()
  for (const query of ['', 'pressing save']) {
    await search().fill(query)
    await page.getByRole('button', { name: 'Choose Python formatter' }).click()
    await expect(search()).toHaveValue('')
    await expect(page.getByRole('combobox', { name: 'Python formatter' })).toBeFocused()
  }
})

test('finds settings on every page, and they can be changed right there', async () => {
  await openSettings()
  await search().fill('pressing save')
  await expect(shown('Space Chinese and English')).toHaveCount(1)
  await expect(shown('Format code')).toHaveCount(1)
  await expect(shown('Preview links')).toHaveCount(0)
  // No page is chosen while searching.
  await expect(page.locator('.settings-nav-item[aria-selected="true"]')).toHaveCount(0)

  await page.getByRole('switch', { name: 'Format code' }).check()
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
  await expect(page.getByText('No setting or shortcut matches “nothing like this”.')).toBeVisible()

  // Escape clears the search and goes back to the page.
  await search().fill('dark')
  await search().press('Escape')
  await expect(search()).toHaveValue('')
  await expect(page.locator('.settings-nav-item[aria-selected="true"]')).toHaveCount(1)
})

test('looks up commands and local keys without running them', async () => {
  await openSettings()
  const mac = process.platform === 'darwin'
  const key = mac ? '⌘N' : 'Ctrl+N'
  const result = page.locator('.settings-shortcut-results')
  const entry = result.locator('.cheat-row').filter({ hasText: 'New File' })
  for (const query of ['new file', key.toLowerCase(), mac ? 'Cmd+N' : 'ctrl+n']) {
    await search().fill(query)
    await expect(entry.locator('kbd')).toHaveText(key)
    await expect(page.locator('.settings-search-none')).toHaveCount(0)
    await expect(search()).toBeFocused()
  }
  if (!mac) {
    await search().fill('F10')
    await expect(result.getByText('F10', { exact: true })).toBeVisible()
  }
  await search().fill('save')
  await expect(result.getByText('Save', { exact: true })).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Save automatically' })).toBeVisible()
  await search().fill('missing command xyz')
  await expect(result).toHaveCount(0)
  await page.getByRole('button', { name: 'View all shortcuts' }).click()
  await expect(search()).toHaveValue('')
  await expect(page.getByRole('tab', { name: 'Keyboard shortcuts' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.cheat-row').filter({ hasText: 'New File' }).locator('kbd')).toHaveText(key)
})

test('opens the page of a result', async () => {
  await openSettings()
  await search().fill('tectonic')
  const latex = page.locator('.settings-result-page[data-page="latex"]')
  await expect(latex).toBeVisible()
  await latex.getByRole('button', { name: /Show in context/ }).first().click()
  await expect(search()).toHaveValue('')
  await expect(page.getByRole('tab', { name: 'LaTeX', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.settings-page-title')).toHaveText('LaTeX')
})

test('reflows settings in the width left by the file sidebar', async () => {
  await openSettings()
  const panel = page.locator('.settings')
  const picker = panel.locator('.settings-category-picker')
  const nav = panel.getByRole('tablist')
  const content = panel.locator('.settings-scroll')
  const resize = async (width: number) => {
    await app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setContentSize(w, 620), width)
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width)
    // Dockview resizes its panel after the window. Scrolling before that can
    // leave Fonts several screens away once the rows have reflowed.
    await expect.poll(() => panel.evaluate((el) =>
      Math.abs(el.getBoundingClientRect().right - window.innerWidth)
    )).toBeLessThanOrEqual(1)
  }

  await resize(820)
  await expect(nav).toBeHidden()
  await picker.selectOption('appearance')
  await expect(panel.getByRole('heading', { name: 'Appearance' })).toBeVisible()
  for (const language of ['en', 'zh-CN'] as const) {
    await page.evaluate((language) => window.stemma.settings.update({ language }), language)
    const font = page.getByRole('combobox', { name: language === 'en' ? 'Chinese text' : '中文正文' })
    await expect(font).toBeVisible()
    for (const width of [720, 820, 960]) {
      await resize(width)
      await font.scrollIntoViewIfNeeded()
      await expect.poll(() => content.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0)
      const label = panel.locator('.settings-row', { has: font }).locator('.settings-label')
      expect((await label.boundingBox())!.width).toBeGreaterThan(140)
      await expect(font).toBeInViewport()
      const rect = (await font.boundingBox())!
      const pane = (await content.boundingBox())!
      expect(rect.x).toBeGreaterThanOrEqual(pane.x)
      expect(rect.x + rect.width).toBeLessThanOrEqual(pane.x + pane.width)
    }
  }
  await resize(1280)
  await expect(picker).toBeHidden()
  await expect(nav.getByRole('tab', { selected: true })).toHaveText('外观')
  await resize(720)
  await panel.getByRole('searchbox').fill('中文正文')
  await expect(picker).toHaveValue('')
  await picker.selectOption('appearance')
  await expect(panel.getByRole('searchbox')).toHaveValue('')
})

test('finds Chinese settings by pinyin', async () => {
  await page.evaluate(() => window.stemma.settings.update({ language: 'zh-CN' }))
  await openSettings()
  await page.getByRole('searchbox', { name: '搜索设置' }).fill('zdbc')
  await expect(shown('自动保存')).toHaveCount(1)
  await expect(page.locator('.settings-results .settings-row:not([hidden])')).toHaveCount(1)
})
