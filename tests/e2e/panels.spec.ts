import { expect, test } from '@playwright/test'
import { ALL_PANELS, DEFAULT_PANEL_LAYOUT, draftOf } from '../../src/shared/panels'
import { app, chooseFromNextMenu, launch, page, showPanel, storedSettings, useWorkspace } from './harness'

useWorkspace()

const left = () => page.locator('.side-bar[data-side="left"]')
const right = () => page.locator('.side-bar[data-side="right"]')
const more = () => right().getByRole('button', { name: /^More sidebar tabs/ })
const overflow = () => right().getByRole('menu', { name: 'More sidebar tabs' })
const edge = () => page.getByRole('separator', { name: 'Resize the scratchpad' })
const tabsOf = async (bar: ReturnType<typeof left>): Promise<string[]> =>
  bar.locator('.sidebar-tabs [data-panel]').evaluateAll((tabs) => tabs.map((tab) => (tab as HTMLElement).dataset.panel ?? ''))

test('keeps the panels that find the way on the left and the resources and drafts on the right', async () => {
  expect(await tabsOf(left())).toEqual(['files', 'outline', 'links'])
  await expect(right()).toHaveCount(0)
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  await expect.poll(() => tabsOf(right())).toEqual([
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
    'cards',
    'tablet',
    'draft-plot',
    'draft-calculator',
    'draft-chemistry',
    'draft-code'
  ])
  await more().click()
  await expect(overflow().getByRole('menuitemradio')).toHaveText(['Markdown Draft', 'Drawing Board'])
  const button = (await more().boundingBox())!
  const list = (await overflow().boundingBox())!
  expect(list.y).toBeGreaterThanOrEqual(button.y + button.height)
  expect(list.x + list.width).toBeCloseTo(button.x + button.width, 0)
  await page.keyboard.press('Escape')
  await expect(overflow()).toBeHidden()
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

test('folds the tail without rearranging tabs and restores it at the exact fit', async () => {
  await showPanel('formulas')
  await expect(more()).toBeVisible()
  const tabs = await tabsOf(right())
  await edge().press('ArrowLeft')
  await expect(edge()).toHaveAttribute('aria-valuenow', '395')
  await expect(more()).toHaveCount(0)
  expect(await tabsOf(right())).toEqual([...tabs, 'draft-markdown', 'draft-drawing'])

  await edge().press('Home')
  await expect.poll(() => tabsOf(right())).toEqual(tabs.slice(0, 5))
  await expect(right().locator('.sidebar-tabs')).toHaveCSS('height', '26px')
  await more().click()
  const problems = overflow().getByRole('menuitemradio', { name: 'Problems' })
  await expect(problems).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(overflow().getByRole('menuitemradio', { name: 'Timer' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(overflow()).toBeHidden()
  // Problems has its own width. Narrow that panel too, then change the selection without moving an icon.
  await expect(right().getByRole('tab', { name: 'Problems' })).toHaveAttribute('aria-selected', 'true')
  await edge().press('Home')
  await expect(more()).toHaveAttribute('data-active', 'true')
  await expect(more()).toHaveAccessibleName('More sidebar tabs · Problems')
  expect(await tabsOf(right())).toEqual(tabs.slice(0, 5))
  await more().click()
  await expect(problems).toHaveAttribute('aria-checked', 'true')
  await expect(problems).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(more()).toBeFocused()
  await showPanel('formulas')
  await expect(more()).not.toHaveAttribute('data-active')
  await edge().press('Enter')
  await expect.poll(() => tabsOf(right())).toEqual(tabs)

  await right().getByRole('tab', { name: 'Formulas' }).dragTo(more())
  await expect(more()).toHaveAccessibleName('More sidebar tabs · Formulas')
  await more().click()
  await expect(overflow().getByRole('menuitemradio')).toHaveText(['Drawing Board', 'Formulas'])
})

test('keeps a narrow left sidebar menu on screen and follows a shortcut without reordering', async () => {
  await page.evaluate(() => window.stemma.settings.update({
    panelLayout: {
      left: ['files', 'outline', 'links', 'formulas', 'constants', 'chemistry', 'functions', 'variables'],
      right: [],
      hidden: []
    }
  }))
  const leftEdge = page.getByRole('separator', { name: 'Sidebar width' })
  await leftEdge.press('Home')
  const button = left().getByRole('button', { name: /^More sidebar tabs/ })
  const menu = left().getByRole('menu', { name: 'More sidebar tabs' })
  await button.click()
  await expect(menu.getByRole('menuitemradio')).toHaveText(['Functions', 'Variables and assumptions'])
  const list = (await menu.boundingBox())!
  const anchor = (await button.boundingBox())!
  expect(list.x).toBeGreaterThanOrEqual(0)
  expect(list.x).toBeLessThan(anchor.x)
  expect(list.y).toBeGreaterThanOrEqual(anchor.y + anchor.height)
  const before = await tabsOf(left())
  await showPanel('functions')
  await expect(menu).toBeHidden()
  await expect(button).toHaveAccessibleName('More sidebar tabs · Functions')
  expect(await tabsOf(left())).toEqual(before)
  await leftEdge.press('Enter')
  await expect(button).toHaveCount(0)
  await expect(left().getByRole('tab', { name: 'Functions' })).toHaveAttribute('aria-selected', 'true')
})

test('drags a folded tab to the front, and keeps explicitly hidden tabs out of the list', async () => {
  await showPanel('formulas')
  await more().click()
  await overflow().getByRole('menuitemradio', { name: 'Markdown Draft' }).dragTo(
    right().getByRole('tab', { name: 'Formulas' }), { targetPosition: { x: 3, y: 10 } }
  )
  await expect(overflow()).toBeHidden()
  await expect.poll(async () => (await tabsOf(right()))[0]).toBe('draft-markdown')
  await expect(right().getByRole('tab', { name: 'Markdown Draft' })).toHaveAttribute('aria-selected', 'true')
  await edge().press('Home')
  await more().click()
  await chooseFromNextMenu('Hide This Tab')
  await overflow().getByRole('menuitemradio', { name: 'Web Page' }).click({ button: 'right' })
  await expect.poll(async () => (await storedSettings()).panelLayout).toMatchObject({ hidden: ['web'] })
  await more().click()
  await expect(overflow()).toBeVisible()
  await expect(overflow().getByRole('menuitemradio', { name: 'Web Page' })).toHaveCount(0)
  await overflow().getByRole('menuitemradio', { name: 'Functions' }).dragTo(
    left().getByRole('tab', { name: 'Files' }), { targetPosition: { x: 3, y: 10 } }
  )
  await expect.poll(() => tabsOf(left())).toEqual(['functions', 'files', 'outline', 'links'])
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

test('aligns headings with the edges on both sides and keeps narrow help inside the sidebar', async () => {
  test.setTimeout(90_000)
  for (const id of ALL_PANELS) {
    await showPanel(id)
    const bar = DEFAULT_PANEL_LAYOUT.left.includes(id) ? left() : right()
    const heading = bar.locator('.panel-header:visible')
    await expect(bar.locator('.side-tab[aria-selected=true], .side-tab-more[data-active]')).toHaveCount(1)
    const draft = draftOf(id)
    await expect(bar.locator(draft ? `.drafts-page[data-draft="${draft}"]` : `.sidebar-view[data-panel="${id}"]`)).toBeVisible()
    await expect(heading.locator('.panel-info')).toBeVisible()
    const gaps = await heading.evaluate((element) => {
      const view = element.closest('.sidebar-view, .side-bar')!
      const x = element.getBoundingClientRect().left - view.getBoundingClientRect().left - view.clientLeft
      return [Math.round(x), view.clientWidth - element.clientWidth]
    })
    expect(gaps, id).toEqual([0, 0])
  }
  await showPanel('problems')
  await edge().press('Home')
  await right().getByRole('button', { name: 'About Problems' }).click()
  const help = right().getByRole('dialog')
  await expect(help).toBeVisible()
  const box = (await help.boundingBox())!
  const bar = (await right().boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(bar.x)
  expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width)
  await left().locator('.panel-title:visible').click()
  await expect(help).toBeHidden()
})
