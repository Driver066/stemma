import { _electron as electron, expect, test } from '@playwright/test'
import path from 'node:path'
import { app, base, launch, page, useWorkspace } from './harness'

useWorkspace()

const manual = () => page.locator('.manual-panel')
const statusButton = () => page.locator('.status-bar').getByRole('button', { name: 'Manual' })

test('opens the manual from the status bar, searches it and follows its links', async () => {
  await statusButton().click()
  await expect(manual()).toBeVisible()
  await expect(page.locator('.dv-tab').filter({ hasText: 'Manual' })).toBeVisible()
  await expect(manual().locator('.manual-title')).toHaveText('Getting started')
  // Typeset as notes are.
  await expect(manual().locator('.manual-content .callout').first()).toContainText('This manual')
  const contents = manual().getByRole('navigation', { name: 'Contents' })
  await expect(contents.getByRole('button', { name: 'Math and snippets' })).toBeVisible()

  // A link to another chapter.
  await manual().locator('.manual-content a', { hasText: 'Keyboard shortcuts' }).click()
  await expect(manual().locator('.manual-title')).toHaveText('Keyboard shortcuts')
  await expect(contents.getByRole('button', { name: 'Keyboard shortcuts' })).toHaveAttribute('aria-current', 'page')

  // The search finds the section named for the words first, and marks them on its page.
  const search = manual().getByRole('searchbox', { name: 'Search the manual' })
  await search.fill('tab stops')
  const first = manual().getByRole('option').first()
  await expect(first).toContainText('Math and snippets › Tab stops')
  await search.press('Enter')
  await expect(manual().locator('.manual-title')).toHaveText('Math and snippets')
  await expect(manual().locator('#manual-tab-stops')).toBeInViewport()
  await expect(manual().locator('.manual-mark').first()).toBeVisible()

  // Another chapter from the contents, then the one after it.
  await search.fill('')
  await contents.getByRole('button', { name: 'Callouts' }).click()
  await expect(manual().locator('.manual-title')).toHaveText('Callouts')
  await manual().getByRole('button', { name: /Next\s*Links and pictures/ }).click()
  await expect(manual().locator('.manual-title')).toHaveText('Links and pictures')

  // The Help menu brings the same tab to the front, at the chapter last read.
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'open-manual')
  })
  await expect(page.locator('.dv-tab').filter({ hasText: 'Manual' })).toHaveCount(1)
  await expect(manual().locator('.manual-title')).toHaveText('Links and pictures')
  const help = await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()
      ?.items.find((item) => item.label === 'Help')
      ?.submenu?.items.map((item) => item.label)
  )
  expect(help).toEqual([
    'Stemma Manual', 'Check Environment…', '', 'Reset Exercise Progress…',
    ...(process.platform === 'darwin' ? [] : ['', 'About Stemma'])
  ])
})

test('is written in Chinese for a Chinese interface', async () => {
  await app.close()
  await launch('zh-CN')
  await page.locator('.status-bar').getByRole('button', { name: '使用手册' }).click()
  await expect(manual().locator('.manual-title')).toHaveText('入门')
  await manual().getByRole('searchbox', { name: '搜索使用手册' }).fill('量纲')
  await expect(manual().getByRole('option').first()).toContainText('核对推导 › 量纲检查')
  const search = manual().getByRole('searchbox')
  await search.fill('公式')
  const results = manual().getByRole('option')
  await expect(results).toHaveCount(50)
  await search.dispatchEvent('keydown', { key: 'ArrowUp', isComposing: true })
  await expect(results.first()).toHaveAttribute('aria-selected', 'true')
  await search.press('ArrowUp')
  await expect(results.last()).toBeInViewport()
  await expect(search).toHaveAttribute('aria-activedescendant', (await results.last().getAttribute('id'))!)
  await expect(search).toBeInViewport()
  await expect(manual().getByRole('status')).toHaveText('第 50 项，共 50 项')
  await search.press('ArrowDown')
  await expect(results.first()).toBeInViewport()
  await search.press('Enter')
  await expect(manual().locator('.manual-mark').first()).toBeVisible()
  const article = manual().locator('.manual-view')
  const before = await article.evaluate((el) => (el.scrollTop = Math.min(el.scrollHeight - el.clientHeight, 180)))
  await search.press('Escape')
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('')
  await expect(manual().locator('.manual-mark')).toHaveCount(0)
  expect(await article.evaluate((el) => el.scrollTop)).toBeCloseTo(before, 0)
})

test('opens in place of the welcome page while no folder is open', async () => {
  await app.close()
  const packaged = process.env.STEMMA_APP
  const closed = await electron.launch({
    ...(packaged ? { executablePath: packaged } : {}),
    args: [...(packaged ? [] : ['.']), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      STEMMA_WORKSPACE: path.join(base, 'not-there'),
      STEMMA_USER_DATA: path.join(base, 'user-data-welcome'),
      STEMMA_LOCALE: 'en'
    }
  })
  try {
    const window = await closed.firstWindow()
    await expect(window.locator('.welcome')).toBeVisible()
    await window.locator('.status-bar').getByRole('button', { name: 'Manual' }).click()
    await expect(window.locator('.manual-panel .manual-title')).toHaveText('Getting started')
    await window.getByRole('button', { name: '← Back' }).click()
    await expect(window.locator('.welcome')).toBeVisible()
  } finally {
    await closed.close()
  }
})
