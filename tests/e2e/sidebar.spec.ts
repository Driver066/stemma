import { expect, test } from '@playwright/test'
import { app, launch, page, useWorkspace } from './harness'

useWorkspace()

const sidebar = () => page.locator('.sidebar')
const edge = () => page.getByRole('separator', { name: 'Sidebar width' })
const widthOf = async (): Promise<number> => (await sidebar().boundingBox())!.width

test('changes the width of the sidebar by its edge, and keeps it after a restart', async () => {
  expect(await widthOf()).toBeCloseTo(248, 0)
  const handle = (await edge().boundingBox())!
  const x = handle.x + handle.width / 2
  const y = handle.y + 200
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y, { steps: 4 })
  await page.mouse.move(x + 112, y, { steps: 4 })
  await page.mouse.up()
  expect(await widthOf()).toBeCloseTo(360, 0)
  // The notes take the rest of the window.
  const main = (await page.locator('.main').boundingBox())!
  expect(main.x).toBeCloseTo(360, 0)

  // Not narrower than a file name needs, nor wider than most of the window.
  await page.mouse.move(x + 112, y)
  await page.mouse.down()
  await page.mouse.move(0, y, { steps: 4 })
  await page.mouse.up()
  expect(await widthOf()).toBeCloseTo(160, 0)

  // The arrow keys move the edge too, and Enter puts it back.
  await edge().focus()
  await page.keyboard.press('ArrowRight')
  expect(await widthOf()).toBeCloseTo(176, 0)
  await page.keyboard.press('Enter')
  expect(await widthOf()).toBeCloseTo(248, 0)

  await page.keyboard.press('Shift+ArrowRight')
  expect(await widthOf()).toBeCloseTo(312, 0)
  await app.close()
  await launch()
  expect(await widthOf()).toBeCloseTo(312, 0)

  // A double-click on the edge goes back to the usual width.
  await edge().dblclick()
  expect(await widthOf()).toBeCloseTo(248, 0)
})

test('keeps room for the notes in a narrow window', async () => {
  await edge().focus()
  await page.keyboard.press('End')
  const wide = await page.evaluate(() => window.innerWidth)
  expect(await widthOf()).toBeCloseTo(Math.min(640, Math.round(wide * 0.6)), 0)
  // The window's smallest width.
  await app.evaluate(({ BrowserWindow }) => {
    const [win] = BrowserWindow.getAllWindows()
    win.setContentSize(720, win.getContentSize()[1])
  })
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(720)
  await expect.poll(widthOf).toBeCloseTo(432, 0)
  expect((await page.locator('.main').boundingBox())!.width).toBeGreaterThan(280)
})

test('the title bar keeps room for the window controls when zoomed, and gives it up in full screen', async () => {
  const bar = page.locator('.title-bar')
  const room = (side: 'left' | 'right') =>
    bar.evaluate((element, side) => parseFloat(getComputedStyle(element)[side === 'left' ? 'paddingLeft' : 'paddingRight']), side)
  const side = process.platform === 'darwin' ? 'left' : 'right'
  const atActualSize = await room(side)
  expect(atActualSize).toBeGreaterThan(50)

  // Zoomed out, the controls keep their size on screen, so the bar leaves them as much room
  // and stays as tall in screen points.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomLevel(-2))
  const zoom = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())
  await expect.poll(async () => (await room(side)) * zoom).toBeCloseTo(atActualSize, 0)
  expect((await bar.boundingBox())!.height * zoom).toBeCloseTo(38, 0)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomLevel(0))
  await expect.poll(() => room(side)).toBeCloseTo(atActualSize, 0)

  // In full screen there are no controls to make room for: the first control goes to the edge.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('frame:full-screen-changed', true))
  await expect(bar).toHaveAttribute('data-full-screen', 'true')
  expect(await room(side)).toBe(10)
  const toggle = bar.getByRole('button', { name: 'Hide left sidebar' })
  if (process.platform === 'darwin') {
    expect((await toggle.boundingBox())!.x).toBeLessThan(20)
  } else {
    const menus = bar.getByRole('menubar')
    const file = menus.getByRole('menuitem', { name: 'File', exact: true })
    await expect(file).toBeVisible()
    expect((await file.boundingBox())!.x).toBeLessThan(20)
    const row = (await menus.boundingBox())!
    expect((await toggle.boundingBox())!.x).toBeGreaterThanOrEqual(row.x + row.width)
    const settings = (await bar.getByRole('button', { name: 'Settings' }).boundingBox())!
    expect((await bar.boundingBox())!.width - settings.x - settings.width).toBeCloseTo(10, 0)
  }
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('frame:full-screen-changed', false))
  await expect(bar).not.toHaveAttribute('data-full-screen')
  expect(await room(side)).toBeCloseTo(atActualSize, 0)
})
