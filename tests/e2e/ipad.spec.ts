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
  await expect(draft).toBeVisible({ timeout: 30_000 })
  await expect(draft.getByRole('button', { name: 'Connect iPad' })).toHaveCount(0)
  await showPanel('tablet')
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
  await expect(dialog.getByRole('button', { name: 'Show QR code' })).toBeVisible()
  await showPanel('draft-drawing')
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
  await expect(page.locator('.drawing-panel[data-path]').getByRole('button', { name: 'Connect iPad' })).toHaveCount(0)
  await expect(fetch(url, { signal: AbortSignal.timeout(3_000) })).rejects.toThrow()
})

test('keeps writing through a delayed sync and a missing pen-up, with a movable independent sidebar view', async () => {
  await app.evaluate(() => { process.env.STEMMA_IPAD_TEST_LOOPBACK = '1' })
  await showPanel('tablet')
  const bar = page.locator('.side-bar:has(.ipad-dialog)')
  const panel = bar.locator('.sidebar-view[data-panel=tablet] .ipad-dialog')
  await panel.getByRole('button', { name: 'Show QR code' }).click()
  const url = await panel.locator('.ipad-url').innerText()
  const preview = panel.locator('.ipad-preview')
  const tablet = await openTablet()
  let resume!: () => void
  const held = new Promise<void>(resolve => { resume = resolve })
  const batchSizes: number[] = []
  try {
    await tablet.route('**/sync', async route => {
      const req = route.request().postDataJSON()
      if (req.action) {
        batchSizes.push(1 + (req.more?.length ?? 0))
        await held
      }
      await route.continue()
    })
    await tablet.goto(url)
    await panel.getByRole('button', { name: 'Allow connection' }).click()
    const button = (action: string) => tablet.locator('[data-action=' + action + ']')
    await expect(button('pen')).toBeEnabled()
    await expect(button('smooth')).toHaveAttribute('aria-pressed', 'true')
    await button('smooth').click()
    await expect(button('smooth')).toHaveAttribute('aria-pressed', 'false')
    await button('guides').click()
    await button('auto').click()
    await expect(button('two-finger')).toHaveAttribute('aria-pressed', 'true')
    await button('paper-grid').click()

    const sheet = tablet.locator('#paper')
    const initialBounds = await sheet.boundingBox()
    // Verify the actual canvas pixels while the first network request is still held.
    const write = (from: number, to: number) => sheet.evaluate((element, range) => {
      const canvas = element as HTMLCanvasElement
      const r = canvas.getBoundingClientRect()
      const x = r.width / 2 - 240
      const y = r.height / 2
      for (let i = range.from; i < range.to; i++) {
        for (const [type, dy] of [['down', 0], ['move', 22], ['up', 35]] as const) {
          if (i === 11 && type === 'up') continue
          canvas.dispatchEvent(new PointerEvent('pointer' + type, {
            pointerId: 40 + i, pointerType: 'pen', isPrimary: true, button: type === 'move' ? -1 : 0,
            buttons: type === 'up' ? 0 : 1, clientX: r.left + x + i * 16, clientY: r.top + y + dy,
            pressure: type === 'up' ? 0 : 0.5, bubbles: true
          }))
        }
      }
      let visible = 0
      for (let i = 0; i < range.to; i++) {
        const data = canvas.getContext('2d')!.getImageData(
          (x + i * 16) * canvas.width / r.width - 3, (y + 15) * canvas.height / r.height - 2, 7, 5
        ).data
        if (data.some((v, i) => i % 4 === 0 && v < 150)) visible++
      }
      return visible
    }, { from, to })
    expect(await write(0, 1)).toBe(1)
    await expect.poll(() => batchSizes.length).toBe(1)
    expect(await write(1, 30)).toBe(30)
    await expect(tablet.locator('#status')).toContainText('30 pending')
    await expect(preview).toHaveAttribute('data-strokes', '0')
    expect(await sheet.boundingBox()).toEqual(initialBounds)
    resume()
    await expect(preview).toHaveAttribute('data-strokes', '30')
    expect(batchSizes).toEqual([1, 16, 13])

    await panel.locator('.ipad-zoom-in').click()
    await expect(preview).toHaveAttribute('data-zoom', '125')
    const transform = () => panel.locator('.ipad-sheet').evaluate(e => (e as HTMLElement).style.transform)
    const before = await transform()
    await preview.hover()
    await page.mouse.down()
    const area = (await preview.boundingBox())!
    await page.mouse.move(area.x + area.width / 2 + 44, area.y + area.height / 2 + 32, { steps: 4 })
    await page.mouse.up()
    await expect.poll(transform).not.toBe(before)
    // Zoom across the raster density threshold. The permanent canvas must
    // still have ink at the center of the page after its backing store changes.
    await preview.hover()
    await page.mouse.wheel(0, -1300)
    await expect(preview).toHaveAttribute('data-zoom', '800')
    expect(await preview.locator('canvas').first().evaluate(element => {
      const canvas = element as HTMLCanvasElement
      const data = canvas.getContext('2d')!.getImageData(canvas.width / 2 - 3, canvas.height / 2 + 5, 7, 5).data
      return data.some((v, i) => i % 4 === 3 && v > 0)
    })).toBe(true)
    await panel.locator('.ipad-fit').click()
    await expect(preview).toHaveAttribute('data-zoom', '100')
    const width = () => preview.evaluate(e => e.clientWidth)
    const sidebarWidth = await width()
    await bar.locator('.side-bar-expand').click()
    await expect.poll(width).toBeGreaterThan(sidebarWidth)
    // Expanded, all controls share one row and the paper reaches the bottom padding.
    const layout = await panel.evaluate(el => {
      const rect = (selector: string) => el.querySelector(selector)!.getBoundingClientRect()
      const centers = ['.ipad-state', '.ipad-zoom', '.ipad-end'].map(selector => {
        const box = rect(selector)
        return box.y + box.height / 2
      })
      return {
        spread: Math.max(...centers) - Math.min(...centers),
        gap: rect('.ipad-body').bottom - rect('.ipad-preview').bottom
      }
    })
    expect(layout.spread).toBeLessThan(2)
    expect(layout.gap).toBeLessThanOrEqual(13)
    await bar.locator('.side-bar-expand').click()
    const main = await app.browserWindow(page)
    await main.evaluate(w => w.webContents.send('menu:command', 'show-draft-drawing'))
    await expect(page.locator('.draft-drawing')).toBeVisible({ timeout: 30_000 })
    await expect(panel).toBeHidden()

    // A short two-finger tap toggles the eraser only when enabled. Erase
    // one stroke while the scratchpad is in front and automatically return.
    await tablet.bringToFront()
    await sheet.evaluate(canvas => {
      const box = canvas.getBoundingClientRect()
      for (const type of ['pointerdown', 'pointerup']) {
        for (const id of [1, 2]) canvas.dispatchEvent(new PointerEvent(type, {
          pointerType: 'touch', pointerId: id, clientX: box.left + 150 + 50 * id, clientY: box.top + 100, bubbles: true
        }))
      }
    })
    await expect(button('erase')).toHaveAttribute('aria-pressed', 'true')
    const r = (await sheet.boundingBox())!
    await tablet.mouse.click(r.x + r.width / 2 - 240, r.y + r.height / 2 + 10)
    await expect(button('pen')).toHaveAttribute('aria-pressed', 'true')
    await main.evaluate(w => w.webContents.send('menu:command', 'show-tablet'))
    await expect(preview).toHaveAttribute('data-strokes', '29')
    // WebKit can dispatch both streams for one Pencil. When pointer capture
    // is cancelled, continue with stylus samples and ignore the resting hand.
    await sheet.evaluate(canvas => {
      const r = canvas.getBoundingClientRect()
      const pointer = (type: string) => canvas.dispatchEvent(new PointerEvent(type, {
        pointerId: 222, pointerType: 'pen', clientX: r.left + 300, clientY: r.top + 115,
        button: 0, buttons: 1, pressure: 0.5, bubbles: true
      }))
      const touch = (type: string, x: number, touchType = 'stylus') => {
        const event = new Event(type, { bubbles: true, cancelable: true })
        const sample = { identifier: touchType === 'stylus' ? 8 : 9, touchType, force: 0.65,
          clientX: r.left + x, clientY: r.top + 115 }
        Object.defineProperty(event, 'changedTouches', { value: [sample] })
        canvas.dispatchEvent(event)
      }
      pointer('pointerdown')
      touch('touchstart', 300)
      touch('touchstart', 180, 'direct')
      pointer('pointercancel')
      touch('touchmove', 320)
      touch('touchend', 200, 'direct')
      touch('touchend', 350)
      const paper = canvas as HTMLCanvasElement
      const data = paper.getContext('2d')!.getImageData(
        335 * paper.width / r.width - 2, 115 * paper.height / r.height - 2, 5, 5
      ).data
      if (!data.some((v, i) => i % 4 === 0 && v < 150)) throw new Error('Stylus continuation is missing')
    })
    await expect(preview).toHaveAttribute('data-strokes', '30')
    await button('undo').click()
    await expect(preview).toHaveAttribute('data-strokes', '29')
    await tablet.reload()
    await expect(button('pen')).toBeEnabled()
    await expect(button('smooth')).toHaveAttribute('aria-pressed', 'false')
    await button('guides').click()
    await expect(button('paper-grid')).toHaveAttribute('aria-pressed', 'true')
    await panel.getByRole('button', { name: 'End connection' }).click()
    await expect(tablet.locator('#status')).toHaveAttribute('data-phase', 'closed')
    await page.evaluate(() => { window.confirm = () => false })
    await panel.locator('.ipad-discard').click()
    await expect(preview).toHaveAttribute('data-strokes', '29')
    await page.evaluate(() => { window.confirm = () => true })
    await panel.locator('.ipad-discard').click()
    await expect(panel.getByRole('button', { name: 'Show QR code' })).toBeVisible()
  } finally {
    resume()
    await tablet.close()
    // The unsaved sheet would otherwise ask for confirmation at teardown.
    await page.evaluate(() => { window.confirm = () => true })
  }
})

test('uses the first contact after a tool change and recovers multiple pages with dashed ink', async () => {
  await app.evaluate(() => { process.env.STEMMA_IPAD_TEST_LOOPBACK = '1' })
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await editor('notes/hw1.md').locator('.cm-content').click()
  await showPanel('tablet')
  const panel = page.locator('.ipad-dialog')
  const preview = panel.locator('.ipad-preview')
  await panel.getByRole('button', { name: 'Show QR code' }).click()
  const tablet = await openTablet()
  let offline = false
  try {
    await tablet.route('**/sync', route => offline ? route.abort() : route.continue())
    await tablet.goto(await panel.locator('.ipad-url').innerText())
    await panel.getByRole('button', { name: 'Allow connection' }).click()
    const tool = (action: string) => tablet.locator('[data-action=' + action + ']')
    const sheet = tablet.locator('#paper')
    await expect(tool('pen')).toBeEnabled()
    // All contacts happen in the same task. Simulate both a lost pen-up
    // and a delayed compatibility click that must not override the new tool.
    const observed = await sheet.evaluate(canvas => {
      const rect = canvas.getBoundingClientRect()
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2
      const send = (type: string, dx = 0) => canvas.dispatchEvent(new PointerEvent('pointer' + type, {
        pointerType: 'pen', pointerId: 50, button: 0, clientX: x + dx, clientY: y, bubbles: true
      }))
      const button = (key: string) => document.querySelector('[data-action=' + key + ']')!
      const press = (key: string) => button(key).dispatchEvent(new PointerEvent('pointerdown', {
        pointerType: 'pen', pointerId: 55, bubbles: true, cancelable: true, button: 0
      }))
      const touches = (type: string, span: number) => {
        const e = new Event('touch' + type, { bubbles: true, cancelable: true })
        Object.defineProperty(e, 'changedTouches', { value: [-1, 1].map((side, id) => ({
          identifier: id, clientX: x + side * span, clientY: y, touchType: 'direct', radiusX: 30, radiusY: 30
        })) })
        canvas.dispatchEvent(e)
      }
      const modes: string[] = []
      const current = () => modes.push(button('erase').getAttribute('aria-pressed') === 'true' ? 'erase' : 'pen')
      send('down')
      press('erase')
      current()
      send('down')
      send('up')
      press('pen')
      button('erase').dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }))
      current()
      send('down')
      send('up', 45)
      touches('start', 60)
      touches('end', 60)
      current()
      touches('start', 60)
      touches('move', 120)
      touches('end', 120)
      modes.push(button('fit').textContent!)
      touches('start', 120)
      touches('move', 30)
      touches('end', 30)
      modes.push(button('fit').textContent!)
      current()
      return modes
    })
    expect(observed).toEqual(['erase', 'pen', 'erase', '200%', '50%', 'erase'])
    await expect(preview).toHaveAttribute('data-strokes', '1')
    await tool('fit').click()
    await expect(tool('fit')).toHaveText('100%')
    await tool('in').click()
    await expect(tool('fit')).toHaveText('125%')
    offline = true
    await tool('add').click()
    await expect(tablet.locator('#status')).toHaveAttribute('data-phase', 'offline')
    await expect(tool('undo')).toBeDisabled()
    await expect(tool('fit')).toHaveText('100%')
    await tool('dash').click()
    await expect(tool('dash')).toHaveAttribute('aria-pressed', 'true')
    await expect(tool('pen')).toHaveAttribute('aria-pressed', 'true')
    const r = (await sheet.boundingBox())!
    await tablet.mouse.move(r.x + r.width / 2 - 130, r.y + r.height / 2)
    await tablet.mouse.down()
    await tablet.mouse.move(r.x + r.width / 2 + 130, r.y + r.height / 2, { steps: 30 })
    await tablet.mouse.up()
    await tool('clear').click()
    await expect(tool('clear')).toBeDisabled()
    await tool('previous').click()
    await expect(tool('fit')).toHaveText('125%')
    await expect(tool('clear')).toBeEnabled()
    await tool('next').click()
    await expect(tool('clear')).toBeDisabled()
    await tool('undo').click()
    await expect(tool('clear')).toBeEnabled()
    await tool('redo').click()
    await expect(tool('clear')).toBeDisabled()
    await tool('undo').click()
    await tool('add').click()
    await expect(tablet.locator('#page-count')).toHaveText('3 / 3')
    offline = false
    await tablet.reload()
    const counter = panel.locator('.ipad-pages span')
    await expect(counter).toHaveText('3 / 3', { timeout: 12_000 })
    await expect(preview).toHaveAttribute('data-strokes', '0')
    // Even the minimum sidebar width must keep the controls above the paper.
    const divider = page.getByRole('separator', { name: 'Resize the scratchpad' })
    await divider.press('Home')
    await expect.poll(() => preview.evaluate(e => e.clientWidth)).toBeLessThan(200)
    await expect(panel.getByRole('button', { name: 'End connection' })).toBeVisible()
    expect(await panel.locator('.ipad-body').evaluate(el => {
      const paper = el.querySelector('.ipad-preview')!.getBoundingClientRect()
      return el.scrollWidth <= el.clientWidth && ['.ipad-pages', '.ipad-zoom', '.ipad-end'].every(
        selector => el.querySelector(selector)!.getBoundingClientRect().bottom <= paper.top
      )
    })).toBe(true)
    await divider.press('End')
    await panel.getByRole('button', { name: 'Previous page' }).click()
    await expect(counter).toHaveText('2 / 3')
    await expect(preview).toHaveAttribute('data-strokes', '1')
    await expect(tablet.locator('#page-count')).toHaveText('3 / 3')
    await panel.getByRole('button', { name: /Follow iPad/ }).click()
    await expect(counter).toHaveText('3 / 3')
    await panel.getByRole('button', { name: 'End connection' }).click()
    await expect(counter).toHaveText('1 / 3')
    await panel.getByRole('button', { name: 'Insert into note' }).click()
    await expect.poll(() => readFile('notes/hw1.md')).toContain('.excalidraw]]')
    const saved = (await fs.readdir(workspace, { recursive: true })).find(name => name.endsWith('.excalidraw'))
    const { elements } = parseScene((await readFile(saved!))!)
    expect(elements[0].y).toBeLessThan(850)
    expect(elements.length).toBeGreaterThan(5)
    expect(elements.slice(1).every(e => Number(e.y) > 930 && Array.isArray(e.groupIds) && e.groupIds.length === 1)).toBe(true)
  } finally {
    await tablet.close()
    await page.evaluate(() => { window.confirm = () => true })
  }
})

test('uses the first Pencil swipe when Safari splits contacts between pointer and touch events', async () => {
  await app.evaluate(() => { process.env.STEMMA_IPAD_TEST_LOOPBACK = '1' })
  await showPanel('tablet')
  const panel = page.locator('.ipad-dialog')
  await panel.getByRole('button', { name: 'Show QR code' }).click()
  const tablet = await openTablet()
  try {
    const actions: import('../../src/shared/ipad').InkAction[] = []
    tablet.on('request', request => {
      if (!request.url().endsWith('/sync')) return
      const { action, more } = request.postDataJSON()
      if (action) actions.push(action, ...(more ?? []))
    })
    await tablet.goto(await panel.locator('.ipad-url').innerText())
    await panel.getByRole('button', { name: 'Allow connection' }).click()
    const button = (name: string) => tablet.locator('[data-action=' + name + ']')
    await expect(button('pen')).toBeEnabled()
    const slider = tablet.locator('#strength')
    await button('strength').click()
    await expect(slider).toHaveValue('65')
    await button('level-55').click()
    await expect(slider).toHaveValue('55')
    await expect(button('level-55')).toHaveAttribute('aria-pressed', 'true')
    const sample = tablet.locator('#stabilizer path').last()
    const original = await sample.getAttribute('d')
    await slider.press('End')
    await expect(slider).toHaveValue('100')
    expect(await sample.getAttribute('d')).not.toEqual(original)
    await slider.press('Home')
    await expect(button('smooth')).toHaveAttribute('aria-pressed', 'false')
    await button('smooth').click()
    await expect(button('strength')).toHaveText('100')
    await button('strength').click()
    await button('level-90').click()
    await tablet.reload()
    await expect(button('strength')).toHaveText('90')
    await expect(button('pen')).toBeEnabled()

    const observed = await tablet.locator('#paper').evaluate(canvas => {
      const target = (tool: string) => document.querySelector('[data-action=' + tool + ']')!
      const active = () => target('erase').getAttribute('aria-pressed') === 'true' ? 'erase' : 'pen'
      const pen = (type: string, x: number, y = 310, element: Element = canvas, pressure = 0.5) =>
        element.dispatchEvent(new PointerEvent(type, {
          pointerType: 'pen', pointerId: 5, clientX: x, clientY: y, bubbles: true,
          button: type === 'pointermove' ? -1 : 0, buttons: pressure ? 1 : 0, pressure
        }))
      const touch = (type: string, x: number, element: Element = canvas, y = 310) => {
        const event = new Event('touch' + type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'changedTouches', {
          value: [{ identifier: 9, clientX: x, clientY: y, touchType: 'stylus', force: 0.7 }]
        })
        element.dispatchEvent(event)
      }
      const select = (tool: string) => pen('pointerdown', 100, 70, target(tool))
      const swipe = () => {
        pen('pointerdown', 422)
        touch('start', 422)
        touch('move', 530)
        touch('end', 610)
        pen('pointerup', 610)
      }
      // An interrupted vertical stroke must not swallow a finger tool change.
      pen('pointerdown', 530, 240)
      pen('pointermove', 530, 350)
      target('erase').dispatchEvent(new PointerEvent('pointerdown', {
        pointerType: 'touch', pointerId: 12, button: 0, bubbles: true
      }))
      const modes = [active()]
      swipe()
      select('pen')
      swipe()
      // Touch-only toolbar tap and its delayed compatibility click.
      touch('start', 110, target('erase'))
      modes.push(active())
      pen('pointerdown', 422, 360)
      touch('start', 422, canvas, 360)
      pen('lostpointercapture', 422, 360)
      pen('pointermove', 530, 300)
      pen('pointerup', 590, 300)
      select('pen')
      target('erase').dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }))
      modes.push(active())
      pen('pointermove', 250, 310, canvas, 0) // hover
      pen('pointermove', 420)
      pen('pointermove', 530)
      pen('pointerup', 560)
      // A delayed start twin refers to the original tip, not the latest move.
      pen('pointerdown', 450)
      pen('pointermove', 507)
      touch('start', 450)
      pen('pointerup', 575)
      touch('end', 575)
      return modes
    })
    expect(observed).toEqual(['erase', 'erase', 'pen'])
    await panel.getByRole('button', { name: 'End connection' }).click()
    await expect(tablet.locator('#status')).toHaveAttribute('data-phase', 'closed')
    expect(actions.map(action => action.type === 'draw' ? action.stroke.points.length : action.type))
      .toEqual([2, 'erase', 3, 'erase', 3, 3])
    await expect(panel.locator('.ipad-preview')).toHaveAttribute('data-strokes', '2')
  } finally {
    await tablet.close()
    await page.evaluate(() => { window.confirm = () => true })
  }
})

test('previews diagram tools, straightens only on hold and sends one editable stroke per shape', async () => {
  await app.evaluate(() => { process.env.STEMMA_IPAD_TEST_LOOPBACK = '1' })
  await showPanel('tablet')
  const panel = page.locator('.ipad-dialog')
  await panel.getByRole('button', { name: 'Show QR code' }).click()
  const tablet = await openTablet()
  try {
    const draws: import('../../src/shared/ipad').InkStroke[] = []
    tablet.on('request', request => {
      if (!request.url().endsWith('/sync')) return
      const { action, more } = request.postDataJSON()
      for (const edit of [action, ...(more ?? [])]) {
        if (edit?.type === 'draw') draws.push(edit.stroke)
      }
    })
    await tablet.goto(await panel.locator('.ipad-url').innerText())
    await panel.getByRole('button', { name: 'Allow connection' }).click()
    const button = (name: string) => tablet.locator('[data-action=' + name + ']')
    const preview = panel.locator('.ipad-preview')
    await expect(button('pen')).toBeEnabled()
    const box = (await tablet.locator('#paper').boundingBox())!
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    const drag = async (dy: number) => {
      await tablet.mouse.move(x - 120, y + dy)
      await tablet.mouse.down()
      await tablet.mouse.move(x + 60, y + dy + 70, { steps: 8 })
      await tablet.mouse.up()
    }

    await button('dash').click()
    await button('shapes').click()
    await expect(button('straighten')).toHaveAttribute('aria-pressed', 'false')
    // A Pencil may slip onto the paper while the shape menu hides beneath
    // it. That contact only selects a tool. The very next press must draw.
    const arrow = (await button('shape-arrow').boundingBox())!
    const cdp = await tablet.context().newCDPSession(tablet)
    for (const type of ['mousePressed', 'mouseMoved', 'mouseReleased'] as const) {
      await cdp.send('Input.dispatchMouseEvent', {
        type, pointerType: 'pen', button: 'left', buttons: type === 'mouseReleased' ? 0 : 1,
        force: type === 'mouseReleased' ? 0 : 0.5,
        x: type === 'mousePressed' ? arrow.x + arrow.width / 2 : x,
        y: type === 'mousePressed' ? arrow.y + arrow.height / 2 : y + 40
      })
    }
    await expect(button('undo')).toBeDisabled()
    await expect(button('dash')).toBeDisabled()
    await drag(-175)
    await expect(preview).toHaveAttribute('data-strokes', '1')
    expect(draws[0].dashed).toBeFalsy()
    await button('shapes').click()
    await button('shape-rectangle').click()
    await expect(button('dash')).toHaveAttribute('aria-pressed', 'true')
    await drag(-75)
    await expect(preview).toHaveAttribute('data-strokes', '2')
    expect(draws[1].dashed).toBe(true)
    expect(draws[1].points.at(-1)).toEqual(draws[1].points[0])
    await button('undo').click()
    await expect(preview).toHaveAttribute('data-strokes', '1')
    await button('redo').click()
    await expect(preview).toHaveAttribute('data-strokes', '2')

    await button('pen').click()
    await button('dash').click()
    await button('shapes').click()
    await button('straighten').click()
    await button('shapes').click()
    await tablet.mouse.move(x - 130, y + 100)
    await tablet.mouse.down()
    await tablet.mouse.move(x - 40, y + 105, { steps: 6 })
    await tablet.mouse.move(x + 70, y + 100, { steps: 6 })
    await expect(tablet.locator('main canvas[aria-hidden=true]')).toBeVisible()
    await expect(preview).toHaveAttribute('data-preview', 'true')
    await tablet.mouse.move(x + 110, y + 130)
    await tablet.mouse.up()
    await expect(preview).toHaveAttribute('data-strokes', '3')
    await expect(preview).toHaveAttribute('data-preview', 'false')
    expect(draws[2].points).toHaveLength(2)
    expect(draws[2].points[1][1]).toBeGreaterThan(draws[2].points[0][1])

    await tablet.reload()
    await expect(button('pen')).toHaveAttribute('aria-pressed', 'true')
    await button('shapes').click()
    await expect(button('straighten')).toHaveAttribute('aria-pressed', 'true')
    await button('shape-ellipse').click()
    await drag(10)
    await expect(preview).toHaveAttribute('data-strokes', '4')
    expect(draws).toHaveLength(4)
    expect(draws[3].points.at(-1)).toEqual(draws[3].points[0])

    // The stream that never moved can report its original coordinates
    // first on lift. Neither ordering should collapse the ellipse to a dot.
    await tablet.locator('#paper').evaluate(canvas => {
      const pen = (type: string, x: number, y: number) => canvas.dispatchEvent(new PointerEvent('pointer' + type, {
        pointerType: 'pen', pointerId: 12, button: 0, clientX: x, clientY: y, bubbles: true
      }))
      const touch = (type: string, x: number, y: number) => {
        const event = new Event('touch' + type, { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'changedTouches', {
          value: [{ identifier: 9, clientX: x, clientY: y, touchType: 'stylus', force: 0.5 }]
        })
        canvas.dispatchEvent(event)
      }
      pen('down', 350, 220)
      touch('start', 350, 220)
      touch('move', 550, 320)
      pen('up', 350, 220)
      touch('end', 550, 320)
      touch('start', 350, 350)
      pen('down', 350, 350)
      pen('move', 550, 450)
      touch('end', 350, 350)
      pen('up', 550, 450)
    })
    await expect(preview).toHaveAttribute('data-strokes', '6')
    expect(draws[4].points.length).toBeGreaterThan(10)
    expect(draws[5].points.length).toBeGreaterThan(10)
    await panel.getByRole('button', { name: 'End connection' }).click()
    await expect(tablet.locator('#status')).toHaveAttribute('data-phase', 'closed')
  } finally {
    await tablet.close()
    await page.evaluate(() => { window.confirm = () => true })
  }
})
