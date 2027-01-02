import { expect, test } from '@playwright/test'
import { app, editor, page, storedSettings, treeItem, useWorkspace } from './harness'

useWorkspace()

const bar = () => page.getByRole('menubar', { name: 'Application menu' })
const heading = (name: string) => bar().getByRole('menuitem', { name, exact: true })
const menu = () => bar().getByRole('menu')

test('keeps macOS native and follows the active file in the Windows and Linux title bar', async () => {
  if (process.platform === 'darwin') {
    await expect(page.locator('.title-bar')).toBeVisible()
    await expect(page.getByRole('menubar')).toHaveCount(0)
    return
  }
  await treeItem('README.md').click()
  await expect(heading('Markdown')).toBeVisible()
  await heading('File').click()
  await expect(menu().getByText('Open Sandbox')).toBeVisible()
  await heading('View').hover()
  await menu().getByText('Command Palette…').click()
  const palette = page.getByRole('dialog', { name: 'Command Palette' })
  await expect(palette).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(palette).toBeHidden()
  await treeItem('code').click()
  await treeItem('util.py').click()
  await expect(heading('Python')).toBeVisible()
  await expect(heading('Markdown')).toHaveCount(0)
})

test('anchors the sidebar at the left and the search button over the middle of Quick Open', async () => {
  test.skip(process.platform === 'darwin')
  const toggle = page.getByRole('button', { name: 'Hide left sidebar' })
  const search = page.locator('.search-button')
  const center = (selector: string) => page.locator(selector).evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return rect.left + rect.width / 2 - window.innerWidth / 2
  })
  const first = (await toggle.boundingBox())!
  expect(first.x).toBeCloseTo(10, 0)
  expect(first.width).toBe(28)
  await toggle.focus()
  await page.keyboard.press('Tab')
  await expect(heading('File')).toBeFocused()
  expect(await center('.search-button')).toBeCloseTo(0, 0)
  await treeItem('README.md').click()
  await expect(heading('Markdown')).toBeVisible()
  expect(await toggle.boundingBox()).toEqual(first)
  expect(await center('.search-button')).toBeCloseTo(0, 0)
  await toggle.click()
  await expect(page.locator('.sidebar')).toBeHidden()
  expect(await center('.search-button')).toBeCloseTo(0, 0)
  await search.click()
  await expect(page.locator('.quick-open')).toBeVisible()
  expect(await center('.quick-open')).toBeCloseTo(0, 0)
})

test('keeps sandbox, search and window controls apart in both languages at minimum width and high zoom', async () => {
  if (process.platform === 'darwin') {
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'open-sandbox')
    })
  } else {
    await heading('File').click()
    await menu().getByText('Open Sandbox').click()
  }
  const badge = page.locator('.title-bar-end .sandbox-badge')
  await expect(badge).toBeVisible()
  for (const language of ['en', 'zh-CN'] as const) {
    await page.evaluate((language) => window.stemma.settings.update({ language }), language)
    await expect(badge.getByRole('button')).toHaveText(language === 'en' ? 'Leave' : '退出')
    for (const [width, zoom] of [[1024, 1], [720, 1], [720, 1.25]]) {
      await app.evaluate(({ BrowserWindow }, { width, zoom }) => {
        const win = BrowserWindow.getAllWindows()[0]
        win.setContentSize(width, 640)
        win.webContents.setZoomFactor(zoom)
      }, { width, zoom })
      await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width / zoom)
      if (zoom > 1) {
        await expect(badge.getByRole('img')).toBeVisible()
        await expect(page.locator('.search-button-name')).toBeHidden()
      } else {
        await expect(badge.locator('.sandbox-badge-label')).toBeVisible()
      }
      const layout = await page.locator('.title-bar').evaluate((bar) => {
        const rect = (selector: string) => bar.querySelector(selector)!.getBoundingClientRect()
        const start = rect(bar.querySelector('.title-menu') ? '.title-menu' : '.title-bar-start button')
        const search = rect('.search-button')
        const leave = rect('.sandbox-badge')
        return {
          center: search.left + search.width / 2 - window.innerWidth / 2,
          vertical: search.top + search.height / 2 - leave.top - leave.height / 2,
          height: leave.height - search.height,
          drag: search.left - start.right,
          before: leave.left - search.right,
          after: rect('.title-bar-drafts').left - leave.right,
          toggle: rect('.title-bar-start button').width
        }
      })
      expect(layout.center).toBeCloseTo(0, 0)
      expect(layout.vertical).toBeCloseTo(0, 0)
      expect(layout.height).toBe(0)
      expect(layout.drag).toBeGreaterThanOrEqual(29)
      expect(layout.before).toBeGreaterThanOrEqual(7)
      expect(layout.after).toBeGreaterThanOrEqual(5)
      expect(layout.toggle).toBeCloseTo(28, 0)
    }
  }
  await page.locator('.search-button').click()
  await expect(page.locator('.quick-open')).toBeVisible()
  await page.keyboard.press('Escape')
  await badge.getByRole('button').click()
  await expect(badge).toHaveCount(0)
})

test('keeps the trailing menus reachable at minimum width and in another locale', async () => {
  test.skip(process.platform === 'darwin')
  await treeItem('README.md').click()
  await expect(heading('Markdown')).toBeVisible()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(720, 560))
  await expect(heading('File')).toBeVisible()
  await heading('More menus').click()
  await menu().getByText('Help', { exact: true }).click()
  await expect(menu().getByText('Stemma Manual')).toBeVisible()
  await menu().getByText('About Stemma').click()
  const about = page.getByRole('dialog', { name: 'About Stemma' })
  await expect(about).toBeVisible()
  await about.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(about).toBeHidden()
  await expect(menu()).toHaveCount(0)
  await page.evaluate(() => window.stemma.settings.update({ language: 'zh-CN' }))
  await expect(page.getByRole('menuitem', { name: '文件', exact: true })).toBeVisible()
  await expect(page.locator('.search-button')).toBeVisible()
})

test('navigates submenus, returns focus and runs an editing role on the selection', async () => {
  test.skip(process.platform === 'darwin')
  await treeItem('README.md').click()
  const content = editor('README.md').locator('.cm-content')
  await content.click()
  await expect(heading('Markdown')).toBeVisible()
  await page.keyboard.press('F10')
  await expect(menu().getByText('New File').locator('..')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(menu().getByText('Undo').locator('..')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(content).toBeFocused()
  await heading('View').click()
  await menu().getByText('Focus On', { exact: true }).click()
  await menu().getByRole('menuitemradio', { name: 'Line' }).click()
  await expect.poll(async () => (await storedSettings()).focusUnit).toBe('line')
  await heading('View').click()
  await expect(menu().getByRole('menuitemcheckbox', { name: /Focus Mode/ })).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  await content.click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('Shift+End')
  await heading('Edit').click()
  await menu().getByText('Copy', { exact: true }).click()
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe('Coursework')
})
