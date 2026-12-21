import { expect, test } from '@playwright/test'
import { app, chooseFromNextMenu, launch, page, showPanel, storedSettings, useWorkspace } from './harness'

useWorkspace()

const left = () => page.locator('.side-bar[data-side="left"]')
const right = () => page.locator('.side-bar[data-side="right"]')
const tabsOf = async (bar: ReturnType<typeof left>): Promise<string[]> =>
  bar.locator('.sidebar-tabs [data-panel]').evaluateAll((tabs) => tabs.map((tab) => (tab as HTMLElement).dataset.panel ?? ''))

test('keeps the panels that find the way on the left and the resources and drafts on the right', async () => {
  expect(await tabsOf(left())).toEqual(['files', 'outline', 'links'])
  await expect(right()).toHaveCount(0)
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  expect(await tabsOf(right())).toEqual([
    'formulas',
    'constants',
    'chemistry',
    'functions',
    'variables',
    'problems',
    'timer',
    'tasks',
    'web',
    'samples',
    'draft-plot',
    'draft-calculator',
    'draft-chemistry',
    'draft-code',
    'draft-markdown',
    'draft-drawing'
  ])
  // A line between the kinds: resources, then drafts.
  await expect(right().locator('.side-tab-divider')).toHaveCount(1)
  await expect(right().getByRole('tab', { name: 'Formulas' })).toHaveAttribute('aria-selected', 'true')

  // A panel's View menu item shows the bar it is in, with the panel in front.
  await page.getByRole('banner').getByRole('button', { name: 'Hide right sidebar' }).click()
  await expect(right()).toBeHidden()
  await showPanel('constants')
  await expect(right()).toBeVisible()
  await expect(right().getByRole('tab', { name: 'Constants' })).toHaveAttribute('aria-selected', 'true')
  await expect(right().locator('.constant-panel')).toBeVisible()
})

test('drags a tab to another place and to the other bar, and keeps the arrangement', async () => {
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  // To the other bar, before Outline.
  await right().getByRole('tab', { name: 'Constants' }).dragTo(left().getByRole('tab', { name: 'Outline' }), { targetPosition: { x: 3, y: 10 } })
  await expect.poll(() => tabsOf(left())).toEqual(['files', 'constants', 'outline', 'links'])
  expect(await tabsOf(right())).not.toContain('constants')
  await expect(left().getByRole('tab', { name: 'Constants' })).toHaveAttribute('aria-selected', 'true')
  await expect(left().locator('.constant-panel')).toBeVisible()

  // Along its own bar, to the end.
  const row = (await left().locator('.sidebar-tabs').boundingBox())!
  await left().getByRole('tab', { name: 'Files' }).dragTo(left().locator('.sidebar-tabs'), { targetPosition: { x: row.width - 4, y: row.height / 2 } })
  await expect.poll(() => tabsOf(left())).toEqual(['constants', 'outline', 'links', 'files'])
  await expect.poll(async () => ((await storedSettings()).panelLayout as { left: string[] } | undefined)?.left).toEqual([
    'constants',
    'outline',
    'links',
    'files'
  ])
  // The resource Chemistry, not the draft of the same name, is in front on the right after a restart.
  await right().locator('.side-tab[data-panel="chemistry"]').click()

  await app.close()
  await launch()
  expect(await tabsOf(left())).toEqual(['constants', 'outline', 'links', 'files'])
  await expect(right().locator('.side-tab[data-panel="chemistry"]')).toHaveAttribute('aria-selected', 'true')
  await expect(right().locator('.side-tab[data-panel="draft-chemistry"]')).toHaveAttribute('aria-selected', 'false')
})

test('moves and hides tabs from their menu, shows them again, and starts over', async () => {
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  await chooseFromNextMenu('Move to Left Sidebar')
  await right().getByRole('tab', { name: 'Calculator' }).click({ button: 'right' })
  await expect.poll(() => tabsOf(left())).toEqual(['files', 'outline', 'links', 'draft-calculator'])
  // A draft on the left has its actions there.
  await expect(left().locator('.calc-input')).toBeVisible()
  await expect(left().getByRole('button', { name: 'Save as a document…' })).toBeVisible()

  await chooseFromNextMenu('Hide This Tab')
  await right().getByRole('tab', { name: 'Functions' }).click({ button: 'right' })
  await expect.poll(() => tabsOf(right())).not.toContain('functions')
  // Its keys bring it back where it was.
  await showPanel('functions')
  await expect.poll(() => tabsOf(right())).toContain('functions')
  await expect(right().getByRole('tab', { name: 'Functions' })).toHaveAttribute('aria-selected', 'true')

  await chooseFromNextMenu('Restore Default Layout')
  await left().locator('.sidebar-tabs').click({ button: 'right', position: { x: 200, y: 10 } })
  await expect.poll(() => tabsOf(left())).toEqual(['files', 'outline', 'links'])
})

test('chooses the bar of each tab, and whether it shows, in the settings', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'settings'))
  await page.getByRole('tab', { name: 'Appearance', exact: true }).click()
  await page.getByRole('combobox', { name: 'Sidebar for Formulas' }).selectOption('left')
  await expect.poll(() => tabsOf(left())).toEqual(['files', 'outline', 'links', 'formulas'])
  await page.getByRole('switch', { name: 'Show Outline' }).uncheck()
  await expect.poll(() => tabsOf(left())).toEqual(['files', 'links', 'formulas'])
  await page.getByRole('button', { name: 'Restore Default Layout' }).click()
  await expect.poll(() => tabsOf(left())).toEqual(['files', 'outline', 'links'])
  await expect(page.getByRole('button', { name: 'Restore Default Layout' })).toBeDisabled()
})
