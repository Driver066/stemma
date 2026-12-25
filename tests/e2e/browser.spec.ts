import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { app, base, chooseFromNextMenu, editor, modifier, page, showPanel, treeItem, useWorkspace } from './harness'

/**
 * The built-in browser: tabs with an address bar, the ad blocker, links
 * that open new tabs, and extensions loaded from a folder.
 */

let server: http.Server
let origin: string
let filters: string

// The first webview and extension service can take several seconds to start on Windows CI.
// Only their startup checks need the longer wait.
if (process.platform === 'win32') test.setTimeout(120_000)
const startupTimeout = process.platform === 'win32' ? 45_000 : 5_000

const PAGES: Record<string, string> = {
  '/home': '<title>Local home</title>',
  '/': '<title>Start page</title><h1>Start</h1><a id="next" href="/second">Second</a> <a id="popup" href="/second" target="_blank">New tab</a><script src="/ads/banner.js"></script><script src="/app.js"></script>',
  '/second': '<title>Second page</title><p>Second</p>',
  '/ads/banner.js': 'window.adLoaded = true',
  '/app.js': 'window.appLoaded = true'
}

test.beforeAll(async () => {
  server = http.createServer((request, response) => {
    const body = PAGES[request.url ?? '/']
    if (body === undefined) {
      response.writeHead(404).end()
      return
    }
    const type = request.url?.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8'
    response.writeHead(200, { 'Content-Type': type }).end(body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  // The ad blocker uses these filters instead of downloading its lists.
  filters = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-filters-')), 'filters.txt')
  await fs.writeFile(filters, '/ads/*\n')
  process.env.STEMMA_ADBLOCK_FILTERS = filters
})

test.afterAll(async () => {
  delete process.env.STEMMA_ADBLOCK_FILTERS
  await new Promise((resolve) => server.close(resolve))
  await fs.rm(path.dirname(filters), { recursive: true, force: true })
})

useWorkspace()

async function newBrowserTab(): Promise<void> {
  // Wait for the webview to attach and finish its first navigation before
  // typing a new address. Keep that first load on the local server too.
  await page.evaluate((url) => window.stemma.settings.update({ browserHomePage: url }), `${origin}/home`)
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'new-browser-tab')
  })
  await expect(page.locator('.editor-tab', { hasText: 'Local home' })).toBeVisible({ timeout: startupTimeout })
}

/** Runs script in the page of the browser tab whose address starts with `prefix`. */
async function inPage<T>(prefix: string, script: string): Promise<T> {
  return app.evaluate(
    async ({ webContents }, { prefix, script }) => {
      const contents = webContents.getAllWebContents().find((candidate) => candidate.getType() === 'webview' && candidate.getURL().startsWith(prefix))
      if (!contents) throw new Error(`No page at ${prefix}: ${webContents.getAllWebContents().map((c) => c.getType() + ' ' + c.getURL()).join(', ')}`)
      return contents.executeJavaScript(script, true) as Promise<T>
    },
    { prefix, script }
  )
}

/** Like inPage, but null while there is no such page yet, for polling. */
function tryInPage<T>(prefix: string, script: string): Promise<T | null> {
  return inPage<T>(prefix, script).catch(() => null)
}

async function go(address: string): Promise<void> {
  const bar = page.locator('.browser-panel').last().getByRole('textbox', { name: 'Address' })
  await bar.click()
  await bar.fill(address)
  await bar.press('Enter')
}

test('F10 returns to the browser page and Edit copies its selection', async () => {
  test.skip(process.platform === 'darwin')
  await newBrowserTab()
  await inPage(origin, `document.body.innerHTML = '<input value="Selected in browser">'`)
  await page.locator('.browser-panel webview').click({ position: { x: 22, y: 16 } })
  await inPage(origin, 'document.querySelector("input").select()')
  await expect.poll(() => inPage(origin, 'document.hasFocus()')).toBe(true)
  await app.evaluate(({ webContents }) => {
    const guest = webContents.getFocusedWebContents()!
    guest.sendInputEvent({ type: 'keyDown', keyCode: 'F10' })
    guest.sendInputEvent({ type: 'keyUp', keyCode: 'F10' })
  })
  await expect(page.getByRole('menu', { name: 'File' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toBeHidden()
  await expect.poll(() => inPage(origin, 'document.hasFocus()')).toBe(true)
  await page.getByRole('menubar').getByRole('menuitem', { name: 'Edit', exact: true }).click()
  await page.getByRole('menu').getByText('Copy', { exact: true }).click()
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe('Selected in browser')
})

test('dropping a file on a web page splits its pane and gives the page the pointer back', async () => {
  await newBrowserTab()
  const content = page.locator('.browser-page')
  const box = (await content.boundingBox())!
  await treeItem('README.md').dragTo(content, { steps: 30, targetPosition: { x: box.width - 12, y: box.height / 2 } })
  await expect(editor('README.md')).toBeVisible()
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  await expect(content.locator('webview')).toHaveCSS('pointer-events', 'auto')
})

test('opens pages in a tab, blocks ads, and follows links into new tabs', async () => {
  await newBrowserTab()
  await expect(page.locator('.browser-panel')).toHaveCount(1)
  await go(origin.replace('http://', '') + '/')

  const panel = page.locator('.browser-panel')
  await expect(panel).toHaveAttribute('data-url', `${origin}/`)
  await expect(page.locator('.editor-tab', { hasText: 'Start page' })).toBeVisible()

  // The script under /ads/ was blocked, the page's own script was not.
  await expect.poll(() => tryInPage(origin, 'window.appLoaded === true')).toBe(true)
  expect(await inPage(origin, 'window.adLoaded === true')).toBe(false)
  await expect(panel.locator('.browser-shield-count')).toHaveText('1')

  // A link, then back.
  await inPage(origin, "document.getElementById('next').click()")
  await expect(panel).toHaveAttribute('data-url', `${origin}/second`)
  await expect(page.locator('.editor-tab', { hasText: 'Second page' })).toBeVisible()
  await panel.getByRole('button', { name: 'Back' }).click()
  await expect(panel).toHaveAttribute('data-url', `${origin}/`)

  // A link that opens a new window opens a new tab.
  await inPage(origin, "document.getElementById('popup').click()")
  await expect(page.locator('.browser-panel')).toHaveCount(2)
  await expect(page.locator('.editor-tab', { hasText: 'Second page' })).toBeVisible()
})

test('keeps and removes a page from a browser tab in the same list as the web panel', async () => {
  await newBrowserTab()
  const more = page.locator('.browser-panel').getByRole('button', { name: 'More', exact: true })
  await chooseFromNextMenu('Keep This Page Here')
  await more.click()
  await showPanel('web')
  const kept = page.locator('.web-start').getByRole('button', { name: 'Local home', exact: true })
  await expect(kept).toHaveAttribute('title', `${origin}/home`)

  await go(`${origin}/second`)
  await expect(page.locator('.editor-tab', { hasText: 'Second page' })).toBeVisible()
  await chooseFromNextMenu('Kept here', 'Local home')
  await more.click()
  await expect(page.locator('.editor-tab', { hasText: 'Local home' })).toBeVisible()

  await chooseFromNextMenu('Stop Keeping This Page Here')
  await more.click()
  await expect(kept).toHaveCount(0)
  await expect(page.locator('.web-start')).toBeVisible()
})

test('typing words searches, and web links from the app open in a tab', async () => {
  await newBrowserTab()
  await go('stemma browser')
  await expect(page.locator('.browser-panel')).toHaveAttribute('data-url', /google\.com\/search\?q=stemma(%20|\+)browser/)

  await page.evaluate((url) => window.open(url), `${origin}/second`)
  await expect(page.locator('.browser-panel')).toHaveCount(2)
  await expect(page.locator('.browser-panel[data-url$="/second"]')).toHaveCount(1)
})

test('page dark mode inverts just the webview and stays with the tab', async () => {
  await newBrowserTab()
  const panel = page.locator('.browser-panel').first()
  const view = panel.locator('webview')
  const toggle = panel.getByRole('button', { name: 'Page Dark Mode' })
  const filter = 'invert(0.88) hue-rotate(180deg)'
  await expect(view).toHaveCSS('filter', 'none')
  await inPage(origin, 'window.marker = 42')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(view).toHaveCSS('filter', filter)
  await expect(panel.locator('.browser-toolbar')).toHaveCSS('filter', 'none')
  expect(await inPage(origin, 'window.marker')).toBe(42)

  await go(`${origin}/second`)
  await expect(panel).toHaveAttribute('data-url', `${origin}/second`)
  await expect(page.locator('.editor-tab', { hasText: 'Second page' })).toBeVisible()
  await expect(view).toHaveCSS('filter', filter)
  await newBrowserTab()
  await expect(page.locator('.browser-panel')).toHaveCount(2)
  await expect(page.locator('.browser-panel').last().locator('webview')).toHaveCSS('filter', 'none')
  await page.locator('.editor-tab', { hasText: 'Second page' }).click()
  await expect(view).toHaveCSS('filter', filter)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(view).toHaveCSS('filter', 'none')
})

test('finds text in the page', async () => {
  await newBrowserTab()
  await go(`${origin}/`)
  const panel = page.locator('.browser-panel')
  await expect(panel).toHaveAttribute('data-url', `${origin}/`)
  await panel.getByRole('textbox', { name: 'Address' }).press(`${modifier}+f`)
  const find = panel.getByRole('textbox', { name: 'Find in Page' })
  await expect(find).toBeFocused()
  await find.fill('Second')
  await expect(panel.locator('.browser-find-count')).toHaveText('1 of 1')
  await find.press('Escape')
  await expect(find).toHaveCount(0)
})

test('loads an extension from a folder, runs it in pages, and removes it', async () => {
  const folder = path.join(base, 'marker-extension')
  await fs.mkdir(folder, { recursive: true })
  await fs.writeFile(
    path.join(folder, 'manifest.json'),
    JSON.stringify({
      manifest_version: 3,
      name: 'Marker',
      version: '1.0',
      description: 'Marks pages',
      action: { default_title: 'Marker button' },
      content_scripts: [{ matches: ['<all_urls>'], js: ['content.js'], run_at: 'document_end' }]
    })
  )
  await fs.writeFile(path.join(folder, 'content.js'), "document.documentElement.dataset.marker = 'yes'")

  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'settings')
  })
  await page.getByRole('tab', { name: 'Browser' }).click()
  await expect(page.getByText('No extensions are installed.')).toBeVisible()

  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [chosen] })) as typeof dialog.showOpenDialog
  }, folder)
  await page.getByRole('button', { name: 'Folder…' }).click()
  await expect(page.getByText('Added Marker.')).toBeVisible({ timeout: startupTimeout })
  const row = page.locator('.settings-extension')
  await expect(row).toContainText('Marker')
  await expect(row).toContainText('From your computer')

  await newBrowserTab()
  await go(`${origin}/`)
  await expect(page.locator('.browser-panel')).toHaveAttribute('data-url', `${origin}/`)
  await expect.poll(() => tryInPage(origin, 'document.documentElement.dataset.marker ?? null')).toBe('yes')
  await expect(page.locator('.browser-action[title="Marker button"]')).toBeVisible()

  // The extension was copied, so it stays after the folder it came from is gone.
  await fs.rm(folder, { recursive: true, force: true })
  await page.locator('.editor-tab', { hasText: 'Settings' }).click()
  await page.getByRole('button', { name: 'Remove Marker' }).click()
  await expect(page.getByText('No extensions are installed.')).toBeVisible()
  const left = await fs.readdir(path.join(base, 'user-data', 'browser-extensions', '_unpacked')).catch(() => [])
  expect(left).toEqual([])
})

test('the ad blocker can be turned off in the settings', async () => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'settings')
  })
  await page.getByRole('tab', { name: 'Browser' }).click()
  await page.getByRole('switch', { name: 'Block ads and trackers' }).uncheck()

  await newBrowserTab()
  await go(`${origin}/`)
  await expect(page.locator('.browser-panel')).toHaveAttribute('data-url', `${origin}/`)
  await expect.poll(() => tryInPage(origin, 'window.appLoaded === true')).toBe(true)
  expect(await inPage(origin, 'window.adLoaded === true')).toBe(true)
  await expect(page.locator('.browser-shield')).toHaveAttribute('data-state', 'off')
})

test('when Google turns the browser away from signing in, the tab offers the system browser', async () => {
  // Google is stood in for: https in the browser's session answers itself.
  await app.evaluate(async ({ session }, partition) => {
    session.fromPartition(partition).protocol.handle('https', (request) => {
      const body = `<title>${new URL(request.url).hostname}</title><p>Couldn’t sign you in</p>`
      return new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    })
  }, 'persist:stemma-browser')
  try {
    await newBrowserTab()
    const panel = page.locator('.browser-panel')
    await go('https://accounts.google.com/v3/signin/identifier')
    await expect(page.locator('.editor-tab', { hasText: 'accounts.google.com' })).toBeVisible()
    await expect(panel.locator('.browser-notice')).toHaveCount(0)

    const rejected = 'https://accounts.google.com/v3/signin/rejected?continue=https%3A%2F%2Fmail.google.com%2Fmail%2F'
    await inPage('https://accounts.google.com', `location.href = ${JSON.stringify(rejected)}`)
    await expect(panel).toHaveAttribute('data-url', rejected)
    const notice = panel.locator('.browser-notice')
    await expect(notice).toBeVisible()
    await expect(notice.getByRole('button', { name: 'Sign In in System Browser' })).toBeVisible()

    // Leaving the page takes the notice away.
    await go('https://example.com/')
    await expect(panel).toHaveAttribute('data-url', 'https://example.com/')
    await expect(notice).toHaveCount(0)
  } finally {
    await app.evaluate(({ session }, partition) => session.fromPartition(partition).protocol.unhandle('https'), 'persist:stemma-browser')
  }
})
