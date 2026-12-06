import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, page, useWorkspace } from './harness'

/**
 * The parts of the browser that need the internet: the ad blocker's lists
 * and the Chrome Web Store. They run in CI, which has a network, and are
 * skipped elsewhere unless STEMMA_NETWORK_TESTS is set.
 */

test.skip(!process.env.CI && !process.env.STEMMA_NETWORK_TESTS, 'Needs the internet')
// Servers out of our hands can be slow for a moment.
test.describe.configure({ retries: 2 })
test.setTimeout(120_000)

useWorkspace()

async function openSettings(): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'settings')
  })
  await page.getByRole('tab', { name: 'Browser' }).click()
}

test('the ad blocker downloads its lists and keeps them', async () => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'new-browser-tab')
  })
  await expect(page.locator('.browser-shield')).toHaveAttribute('data-state', 'on', { timeout: 90_000 })
  const stat = await fs.stat(path.join(base, 'user-data', 'browser-adblock.bin'))
  expect(stat.size).toBeGreaterThan(100_000)
})

test('installs an extension from the Chrome Web Store and shows its button', async () => {
  await openSettings()
  const store = page.getByRole('textbox', { name: 'From the Chrome Web Store' })
  // Dark Reader, a popular extension with a toolbar popup.
  await store.fill('https://chromewebstore.google.com/detail/dark-reader/eimadpbcbfnmbkopoojfekhnkhdbieeh')
  await page.getByRole('button', { name: 'Install', exact: true }).click()
  await expect(page.getByText('Added Dark Reader.')).toBeVisible({ timeout: 90_000 })
  await expect(page.locator('.settings-extension')).toContainText('Chrome Web Store')

  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'new-browser-tab')
  })
  await expect(page.locator('.browser-action[data-extension="eimadpbcbfnmbkopoojfekhnkhdbieeh"]')).toBeVisible({
    timeout: 30_000
  })

  await page.locator('.editor-tab', { hasText: 'Settings' }).click()
  await page.getByRole('button', { name: 'Remove Dark Reader' }).click()
  await expect(page.getByText('No extensions are installed.')).toBeVisible()
})

test('Google’s sign-in pages are told the browser is Electron; other sites see Chrome', async () => {
  // Google turns away a browser that says it is Chrome but is not.
  await app.evaluate(({ session }) => {
    const sent: Record<string, string> = {}
    ;(globalThis as { sentAgents?: Record<string, string> }).sentAgents = sent
    session.fromPartition('persist:stemma-browser').webRequest.onSendHeaders((details) => {
      if (details.resourceType === 'mainFrame') sent[new URL(details.url).hostname] = details.requestHeaders['User-Agent'] ?? ''
    })
  })
  const sent = (host: string): Promise<string | null> =>
    app.evaluate((_electron, host) => (globalThis as { sentAgents?: Record<string, string> }).sentAgents?.[host] ?? null, host)
  try {
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'new-browser-tab')
    })
    await expect.poll(() => sent('www.google.com'), { timeout: 30_000 }).toMatch(/Chrome\//)
    expect(await sent('www.google.com')).not.toMatch(/Electron|Stemma/i)

    const bar = page.locator('.browser-panel').last().getByRole('textbox', { name: 'Address' })
    await bar.click()
    await bar.fill('https://accounts.google.com/v3/signin/identifier?hl=en')
    await bar.press('Enter')
    await expect.poll(() => sent('accounts.google.com'), { timeout: 30_000 }).toMatch(/Chrome\/.* Electron\//)
    expect(await sent('accounts.google.com')).not.toMatch(/Stemma/i)
  } finally {
    await app.evaluate(({ session }) => session.fromPartition('persist:stemma-browser').webRequest.onSendHeaders(null))
  }
})
