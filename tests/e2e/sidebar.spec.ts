import { expect, test } from '@playwright/test'
import { app, launch, page, showPanel, treeItem, useWorkspace } from './harness'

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
  // The OS can resize a newly presented window. Compare the same layout frame.
  await expect.poll(() => sidebar().evaluate((element) =>
    element.getBoundingClientRect().width - Math.min(640, Math.round(window.innerWidth * 0.6), window.innerWidth - 360)
  )).toBeCloseTo(0, 0)
  // A display can fit the initial 1280px window to 1024px on launch.
  // Exercise that cap even on runners with more screen space.
  await app.evaluate(({ BrowserWindow }) => {
    const [win] = BrowserWindow.getAllWindows()
    win.setContentSize(1024, win.getContentSize()[1])
  })
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(1024)
  await expect(edge()).toHaveAttribute('aria-valuemax', '614')
  await edge().press('End')
  await expect.poll(widthOf).toBe(614)
  // The window's smallest width.
  await app.evaluate(({ BrowserWindow }) => {
    const [win] = BrowserWindow.getAllWindows()
    win.setContentSize(720, win.getContentSize()[1])
  })
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(720)
  await expect.poll(widthOf).toBeCloseTo(360, 0)
  expect((await page.locator('.main').boundingBox())!.width).toBeGreaterThanOrEqual(360)
})

test('the title bar keeps room for the window controls when zoomed, and gives it up in full screen', async () => {
  const bar = page.locator('.title-bar')
  const toggle = bar.getByRole('button', { name: 'Hide left sidebar' })
  // Measure the space left beside the actual buttons, including the native overlay.
  const room = () => bar.evaluate((element, mac) => {
    const rect = element.getBoundingClientRect()
    const button = element.querySelector(mac ? '.title-bar-start button' : '.title-bar-end > button:last-child')!
    const bounds = button.getBoundingClientRect()
    return mac ? bounds.left - rect.left : rect.right - bounds.right
  }, process.platform === 'darwin')
  const atActualSize = await room()
  expect(atActualSize).toBeGreaterThan(50)

  // The overlay and the page may round to different CSS pixels when zooming out.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomLevel(-2))
  const zoom = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())
  await expect.poll(async () => Math.abs((await room()) * zoom - atActualSize)).toBeLessThan(1)
  expect((await bar.boundingBox())!.height * zoom).toBeCloseTo(38, 0)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomLevel(0))
  await expect.poll(room).toBeCloseTo(atActualSize, 0)

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('frame:full-screen-changed', true))
  await expect(bar).toHaveAttribute('data-full-screen', 'true')
  expect(await room()).toBeCloseTo(10, 0)
  const left = (await toggle.boundingBox())!
  expect(left.x).toBeCloseTo(10, 0)
  if (process.platform !== 'darwin') {
    const file = bar.getByRole('menuitem', { name: 'File', exact: true })
    await expect(file).toBeVisible()
    expect((await file.boundingBox())!.x).toBeGreaterThanOrEqual(left.x + left.width)
  }
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('frame:full-screen-changed', false))
  await expect(bar).not.toHaveAttribute('data-full-screen')
  expect(await room()).toBeCloseTo(atActualSize, 0)
})

test('the right tool uses only the notes and its own space, keeping both panel widths on return', async () => {
  test.slow()
  await treeItem('README.md').click()
  await showPanel('draft-plot')
  const tool = page.locator('.drafts')
  const notes = page.locator('.main')
  const expand = tool.locator('.side-bar-expand')
  const size = async (width: number) => {
    await app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setContentSize(w, 720), width)
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width)
  }
  for (const width of [720, 960, 1280]) {
    await size(width)
    await expect.poll(() => notes.evaluate((node) => node.clientWidth)).toBeGreaterThanOrEqual(359)
    const before = (await tool.boundingBox())!
    const left = await widthOf()
    await expand.click()
    await expect(notes).toBeHidden()
    await expect(sidebar()).toBeVisible()
    expect(await widthOf()).toBe(left)
    expect((await tool.boundingBox())!.width).toBe(width - left)
    await expand.click()
    await expect(notes).toBeVisible()
    expect((await tool.boundingBox())!.width).toBe(before.width)
    await edge().press('End')
    await page.getByRole('separator', { name: 'Resize the scratchpad' }).press('End')
    expect((await notes.boundingBox())!.width).toBeGreaterThanOrEqual(360)
    await edge().press('Enter')
  }
  await expand.click()
  await treeItem('README.md').click()
  await expect(notes).toBeVisible()
  await page.getByRole('button', { name: 'Hide left sidebar' }).click()
  await expand.click()
  await expect(sidebar()).toBeHidden()
  await expect.poll(async () => (await tool.boundingBox())!.width).toBe(1280)
  await expand.click()
  await expect(sidebar()).toBeHidden()
})

test('at high zoom a compact right bar leaves the file tree and note in place', async () => {
  await showPanel('web')
  const right = page.locator('.drafts')
  const expand = right.locator('.side-bar-expand')
  await expect(expand).toBeVisible()
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setContentSize(720, 720)
    win.webContents.setZoomFactor(1.25)
  })
  await expect(right).toHaveAttribute('data-compact', 'true')
  await expect(sidebar()).toBeVisible()
  const left = await widthOf()
  await expand.click()
  await expect(right).toHaveAttribute('data-expanded', 'true')
  await expect(page.locator('.web-layer')).toBeVisible()
  expect(await widthOf()).toBe(left)
  await expand.click()
  await expect(right).toHaveAttribute('data-compact', 'true')
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.webContents.setZoomFactor(1)
    win.setContentSize(1280, 720)
  })
  await expect(right).not.toHaveAttribute('data-compact')
  await expect.poll(widthOf).toBe(248)
  await expect.poll(async () => (await right.boundingBox())!.width).toBe(400)
})

test('keeps the editor and right sidebar tabs aligned when revealing content at fractional zoom', async () => {
  await treeItem('README.md').click()
  await showPanel('functions')
  await expect(page.locator('.drafts .side-tab').first()).toBeVisible()
  await expect(page.locator('.workspace .mode-button')).toBeVisible()
  // At 150% this leaves Dockview a fractional height on a 1x display.
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setContentSize(1024, 719)
    win.webContents.setZoomFactor(1.5)
  })
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeCloseTo(1024 / 1.5, 0)

  // Revealing a target in the note must not scroll the layout around it.
  const offsets = await page.locator('.editor-panel').evaluate((panel) => {
    panel.scrollIntoView({ block: 'start' })
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
    const editor = rect('.workspace .dv-tabs-and-actions-container')
    const sidebar = rect('.drafts .side-bar-header')
    const mode = rect('.workspace .mode-button')
    const tab = rect('.drafts .side-tab')
    return [editor.top - sidebar.top, editor.bottom - sidebar.bottom, mode.top - tab.top]
  })
  for (const offset of offsets) expect(offset).toBeCloseTo(0, 1)
})
