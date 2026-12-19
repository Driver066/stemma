import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { app, chooseFromNextMenu, launch, page, showPanel, useWorkspace } from './harness'

/**
 * The web panel of the side bars: a page, such as music, that goes on with
 * other panels in front, the bar put away, or the panel moved to the other bar.
 */

let server: http.Server
let origin: string
let filters: string

/** A short silent WAV, so that the page has sound to play. */
function silentWav(seconds: number): Buffer {
  const rate = 8000
  const samples = rate * seconds
  const buffer = Buffer.alloc(44 + samples)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + samples, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(rate, 24)
  buffer.writeUInt32LE(rate, 28)
  buffer.writeUInt16LE(1, 32)
  buffer.writeUInt16LE(8, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(samples, 40)
  buffer.fill(128, 44)
  return buffer
}

const PAGE =
  '<title>Radio</title><h1>Radio</h1><audio id="music" src="/sound.wav" loop></audio>' +
  '<script>window.token = Math.random(); window.ticks = 0; setInterval(() => window.ticks++, 50)</script>'

test.beforeAll(async () => {
  const sound = silentWav(2)
  server = http.createServer((request, response) => {
    if (request.url === '/sound.wav') response.writeHead(200, { 'Content-Type': 'audio/wav' }).end(sound)
    else if (request.url === '/') response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE)
    else response.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  // The ad blocker reads these filters instead of downloading its lists.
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

const left = () => page.locator('.side-bar[data-side="left"]')
const right = () => page.locator('.side-bar[data-side="right"]')
const layer = () => page.locator('.web-layer')

/** Runs script in the web panel's page, or gives null while it is not there. */
async function inPage<T>(script: string): Promise<T | null> {
  return app
    .evaluate(
      async ({ webContents }, { origin, script }) => {
        const contents = webContents.getAllWebContents().find((each) => each.getType() === 'webview' && each.getURL().startsWith(origin))
        return contents ? ((await contents.executeJavaScript(script, true)) as T) : null
      },
      { origin, script }
    )
    .catch(() => null)
}

/** The page's token, which a reload would change, and how far its clock has counted. */
async function state(): Promise<{ token: number; ticks: number } | null> {
  return inPage('({ token: window.token, ticks: window.ticks })')
}

/** Waits for the page to count on, as it does while it runs, with the same token. */
async function goesOn(token: number): Promise<void> {
  const before = (await state())!.ticks
  await expect.poll(async () => (await state())?.ticks ?? -1).toBeGreaterThan(before + 3)
  expect((await state())?.token).toBe(token)
}

test('plays a page that goes on with other panels in front, the bar away, and the panel on the other bar', async () => {
  await showPanel('web')
  await expect(right().getByRole('tab', { name: 'Web Page' })).toHaveAttribute('aria-selected', 'true')
  // The start page: an address and suggestions.
  await expect(layer().locator('.web-start')).toBeVisible()
  await expect(layer().getByRole('button', { name: 'YouTube Music' })).toBeVisible()
  const field = layer().getByRole('textbox', { name: 'Address' })
  await field.fill(`${origin}/`)
  await field.press('Enter')
  await expect(layer().locator('.browser-panel')).toHaveAttribute('data-url', `${origin}/`)
  await expect.poll(async () => (await state())?.token ?? null).not.toBeNull()
  const { token } = (await state())!

  // The layer lies over the bar's place for it.
  const slot = (await right().locator('.web-slot').boundingBox())!
  const box = (await layer().boundingBox())!
  expect(Math.abs(box.x - slot.x)).toBeLessThan(2)
  expect(Math.abs(box.width - slot.width)).toBeLessThan(2)

  // Sound: the tab shows it.
  await inPage("document.getElementById('music').play().then(() => true)")
  await expect(right().locator('.side-tab[data-panel="web"] .side-tab-sound')).toBeVisible()

  // Another panel in front: the page is out of sight, and goes on.
  await showPanel('constants')
  await expect(layer()).not.toHaveAttribute('data-shown')
  await expect(right().locator('.constant-panel')).toBeVisible()
  // Out of sight, its controls take neither the keyboard nor the pointer.
  await expect(layer()).toHaveAttribute('inert', '')
  await goesOn(token)
  expect(await inPage('!document.getElementById("music").paused')).toBe(true)

  // The bar put away.
  await page.getByRole('banner').getByRole('button', { name: 'Hide right sidebar' }).click()
  await expect(right()).toBeHidden()
  await goesOn(token)

  // Back, and then on the left bar: still the same page.
  await showPanel('web')
  await expect(layer()).toHaveAttribute('data-shown', 'true')
  await chooseFromNextMenu('Move to Left Sidebar')
  await right().getByRole('tab', { name: 'Web Page' }).click({ button: 'right' })
  await expect(left().getByRole('tab', { name: 'Web Page' })).toHaveAttribute('aria-selected', 'true')
  await expect(layer()).toHaveAttribute('data-shown', 'true')
  await expect
    .poll(async () => {
      const slot = await left().locator('.web-slot').boundingBox()
      const box = await layer().boundingBox()
      return slot && box ? Math.round(box.x - slot.x) : null
    })
    .toBe(0)
  await goesOn(token)
  await expect(left().locator('.side-tab[data-panel="web"] .side-tab-sound')).toBeVisible()
})

test('keeps pages at hand and remembers the page across a restart; hiding the tab closes it', async () => {
  await showPanel('web')
  const field = layer().getByRole('textbox', { name: 'Address' })
  await field.fill(`${origin}/`)
  await field.press('Enter')
  await expect(layer().locator('.browser-panel')).toHaveAttribute('data-url', `${origin}/`)

  await expect.poll(() => inPage('document.title')).toBe('Radio')
  await chooseFromNextMenu('Page Dark Mode')
  await layer().getByRole('button', { name: 'More' }).click()
  await expect(layer().locator('webview')).toHaveCSS('filter', 'invert(0.88) hue-rotate(180deg)')

  // Kept here from the menu, by its title, then back to the start page, which lists it.
  await chooseFromNextMenu('Keep This Page Here')
  await layer().getByRole('button', { name: 'More' }).click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('stemma.webPanel.sites'))).toContain(`"title":"Radio","url":"${origin}/"`)
  await chooseFromNextMenu('Start Page')
  await layer().getByRole('button', { name: 'More' }).click()
  await expect(layer().locator('.web-start')).toBeVisible()
  await expect(layer().getByRole('button', { name: 'Radio', exact: true })).toBeVisible()
  await layer().getByRole('button', { name: 'Radio', exact: true }).click()
  await expect(layer().locator('.browser-panel')).toHaveAttribute('data-url', `${origin}/`)

  // After a restart the panel opens at the same page.
  await app.close()
  await launch()
  await showPanel('web')
  await expect(layer().locator('.browser-panel')).toHaveAttribute('data-url', `${origin}/`)

  // Taken off the bars, the page closes.
  await chooseFromNextMenu('Hide This Tab')
  await right().getByRole('tab', { name: 'Web Page' }).click({ button: 'right' })
  await expect(layer()).toHaveCount(0)
  await expect.poll(() => state()).toBeNull()
})

test('keeps every button of the toolbar in reach when the bar is narrow', async () => {
  await showPanel('web')
  const field = layer().getByRole('textbox', { name: 'Address' })
  await field.fill(`${origin}/`)
  await field.press('Enter')
  await expect(layer().locator('.browser-panel')).toHaveAttribute('data-url', `${origin}/`)
  // As narrow as the bar goes.
  const edge = page.getByRole('separator', { name: 'Resize the scratchpad' })
  await edge.focus()
  await edge.press('Home')
  await expect.poll(async () => (await layer().boundingBox())?.width ?? 0).toBeLessThan(200)
  const box = (await layer().boundingBox())!
  for (const name of ['Back', 'Reload', 'More']) {
    const button = (await layer().getByRole('button', { name, exact: true }).boundingBox())!
    expect(button.x).toBeGreaterThanOrEqual(box.x)
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width + 0.5)
  }
  const address = (await layer().getByRole('textbox', { name: 'Address' }).boundingBox())!
  expect(address.x + address.width).toBeLessThanOrEqual(box.x + box.width + 0.5)
})
