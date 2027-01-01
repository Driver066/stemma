import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { promises as fs } from 'node:fs'
import { parseScene } from '../../src/shared/drawing'
import { app, editor, modifier, page, readFile, showPanel, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()
test.setTimeout(90_000)

/** A plain browser window, without the editor's preload or access to its files. */
async function openTablet(): Promise<Page> {
  const opened = app.waitForEvent('window')
  await app.evaluate(async ({ BrowserWindow }) => {
    const window = new BrowserWindow({
      width: 1024, height: 768,
      webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true, backgroundThrottling: false }
    })
    await window.loadURL('about:blank')
  })
  return opened
}

test('pairs a temporary offline board, previews pen input and recovers a lost acknowledgement', async () => {
  // Exercise the real listener without opening an interface to other machines on CI.
  await app.evaluate(() => { process.env.STEMMA_IPAD_TEST_LOOPBACK = '1' })
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  const note = editor('notes/hw1.md')
  await note.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await showPanel('draft-drawing')
  const draft = page.locator('.draft-drawing')
  await draft.getByRole('button', { name: 'Connect iPad' }).first().click({ timeout: 30_000 })
  const dialog = page.locator('.ipad-dialog')
  await dialog.getByRole('button', { name: 'Show QR code' }).click()
  const url = (await dialog.locator('.ipad-url').innerText()).trim()
  expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/#.+/)
  const preview = dialog.locator('.ipad-preview')
  const tablet = await openTablet()
  try {
    const origin = new URL(url).origin
    const external: string[] = []
    let disconnected = false
    let dropUndo = true
    await tablet.route('**/*', async (route) => {
      const request = route.request()
      if (new URL(request.url()).origin !== origin) {
        external.push(request.url())
        return route.abort()
      }
      if (request.method() === 'POST' && request.url() === origin + '/sync') {
        if (disconnected) return route.abort()
        if (dropUndo && request.postDataJSON().action?.type === 'undo') {
          // The desktop receives the undo. The tablet loses the reply and has to retry.
          dropUndo = false
          const reply = await route.fetch({ headers: { origin, 'content-type': 'application/json' } })
          expect(reply.ok()).toBe(true)
          disconnected = true
          return route.abort()
        }
      }
      await route.continue()
    })
    await tablet.goto(url)
    expect(await tablet.evaluate(() => typeof window.stemma)).toBe('undefined')
    const status = tablet.locator('#status')
    await expect(status).toHaveAttribute('data-phase', 'waiting')
    await expect(tablet.locator('[data-action=pen]')).toBeDisabled()
    await dialog.getByRole('button', { name: 'Allow connection' }).click()
    await tablet.bringToFront()
    await expect(status).toHaveAttribute('data-phase', 'online')
    await expect(preview).toHaveAttribute('data-strokes', '0')
    const paper = tablet.locator('#paper')
    const box = await paper.boundingBox()
    if (!box) throw new Error('Missing tablet canvas')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const cdp = await tablet.context().newCDPSession(tablet)
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    // A hand resting on the screen must not leave a mark.
    for (const type of ['touchStart', 'touchMove', 'touchEnd'] as const) {
      const touchPoints = type === 'touchEnd' ? [] : [{ x: type === 'touchStart' ? x : x + 40, y, radiusX: 30, radiusY: 30 }]
      await cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    }
    await expect(tablet.locator('[data-action=undo]')).toBeDisabled()

    const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', px: number, force: number) =>
      cdp.send('Input.dispatchMouseEvent', { type, x: px, y, pointerType: 'pen', button: 'left', buttons: force ? 1 : 0, force })
    await pen('mousePressed', x - 80, 0.2)
    let offset = -60
    // Keep moving until a live stroke appears, before lifting the pen.
    await expect.poll(async () => {
      await pen('mouseMoved', x + offset++, 0.8)
      return preview.getAttribute('data-preview')
    }).toBe('true')
    await expect(preview).toHaveAttribute('data-strokes', '0')
    await pen('mouseReleased', x + 80, 0)
    await expect(preview).toHaveAttribute('data-strokes', '1')
    await tablet.mouse.move(x - 70, y + 55)
    await tablet.mouse.down()
    await tablet.mouse.move(x + 70, y + 55, { steps: 5 })
    await tablet.mouse.up()
    await expect(preview).toHaveAttribute('data-strokes', '2')

    await tablet.locator('[data-action=undo]').click()
    await expect(status).toHaveAttribute('data-phase', 'offline')
    await expect(tablet.locator('[data-action=save]')).toBeVisible()
    await expect(preview).toHaveAttribute('data-strokes', '1')
    disconnected = false
    await expect(status).toHaveAttribute('data-phase', 'online', { timeout: 15_000 })
    await tablet.locator('[data-action=redo]').click()
    await expect(preview).toHaveAttribute('data-strokes', '2')

    // The same tab can reload once the one-time QR fragment is gone.
    const watching = tablet.waitForResponse((reply) => reply.url() === origin + '/watch' && reply.ok())
    await tablet.reload()
    await expect(status).toHaveAttribute('data-phase', 'online')
    await expect(tablet.locator('[data-action=undo]')).toBeEnabled()
    await watching
    // The desktop can ask to end even with the Pencil still touching the page.
    // Do not lift it: finishing the connection must first drain this stroke.
    await pen('mousePressed', x - 20, 0.35)
    await pen('mouseMoved', x + 10, 0.75)
    await dialog.getByRole('button', { name: 'End connection' }).click()
    await expect(status).toHaveAttribute('data-phase', 'closed')
    await expect(preview).toHaveAttribute('data-strokes', '3')
    expect(external).toEqual([])
  } finally {
    await tablet.close()
  }

  await dialog.getByRole('button', { name: 'Insert into note' }).click()
  await expect(draft.getByRole('button', { name: 'Insert into note' })).toBeDisabled()
  await expect.poll(() => readFile('notes/hw1.md'), { timeout: 10_000 }).toMatch(/!\[\[.+\.excalidraw\]\]/)
  const saved = (await fs.readdir(workspace, { recursive: true })).find((name) => name.endsWith('.excalidraw'))
  expect(saved).toBeTruthy()
  const { elements } = parseScene((await readFile(saved!))!)
  expect(elements.map((item) => item.type)).toEqual(['freedraw', 'freedraw', 'freedraw'])
  expect(elements[2].pressures).toContain(0.35)
  expect(elements[0].pressures).toEqual(expect.arrayContaining([0.2, 0.8]))
  await note.locator('.cm-line').first().click()
  const embed = note.locator('.cm-embed-drawing')
  await embed.hover({ timeout: 30_000 })
  await embed.getByRole('button', { name: 'Edit' }).click()
  await expect(page.locator('.drawing-panel[data-path] canvas.interactive')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.drawing-panel[data-path]').getByRole('button', { name: 'Connect iPad' })).toBeVisible()
  await expect(fetch(url, { signal: AbortSignal.timeout(3_000) })).rejects.toThrow()
})
