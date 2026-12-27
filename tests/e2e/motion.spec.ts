import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { COLOR_THEMES } from '../../src/shared/colorThemes'
import { app, base, editor, launch, modifier, page, readFile, showPanel, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, command)
}

/** The local date `offset` days ago, as the timers keep it. */
function day(offset: number): string {
  const date = new Date()
  date.setDate(date.getDate() - offset)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function openNote(name: string, text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, name), text)
  await treeItem(name).click()
  await editor(name).locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
}

const panel = () => page.locator('.side-bar[data-side="right"] .timer-panel')
const garden = () => panel().locator('.timer-garden')

test('grows a tree for each focus session, a sapling for the one under way, and shows the week and the squares', async () => {
  await app.close()
  // Two days of sessions before, and three today with one under way, halfway.
  const log = { [day(0)]: [25, 25, 50], [day(1)]: [25], [day(3)]: [25, 25, 25, 25] }
  const pomodoro = { phase: 'focus', round: 3, run: { since: Date.now() - 12 * 60_000, banked: 0 }, today: { day: day(0), sessions: 3, minutes: 100 }, log }
  await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
  await fs.writeFile(path.join(base, 'user-data', 'timer.json'), JSON.stringify({ pomodoro }))
  await launch()
  await page.evaluate(() => window.stemma.settings.update({ motion: 'full' }))
  await showPanel('timer')
  await panel().getByRole('tab', { name: 'Pomodoro' }).click()

  await expect(garden()).toBeVisible()
  await expect(garden().locator('.garden-tree')).toHaveCount(4)
  await expect(garden().locator('.garden-sapling')).toHaveCount(1)
  // The ring sheds specks while it runs.
  await expect(panel().locator('.timer-particles')).toHaveCount(1)

  await garden().getByRole('tab', { name: 'Week', exact: true }).click()
  await expect(garden().locator(`.garden-day[data-day="${day(0)}"]`)).toHaveAttribute('data-sessions', '3')
  await expect(garden().locator(`.garden-day[data-day="${day(3)}"] .garden-tree`)).toHaveCount(4)
  await garden().getByRole('tab', { name: '20 weeks' }).click()
  await expect(garden().locator('.garden-square[data-today]')).toHaveAttribute('data-level', '3')
  await expect(garden().locator(`.garden-square:not([data-level="0"])`)).toHaveCount(3)

  // Folded away, it stays folded.
  await garden().getByRole('button', { name: 'Focus forest' }).click()
  await expect(garden().locator('svg.timer-garden-picture')).toHaveCount(0)
  await garden().getByRole('button', { name: 'Focus forest' }).click()
  await expect(garden().locator('svg.timer-garden-picture')).toBeVisible()

  // The settings choose the squares alone, or nothing; and motion off stops the specks.
  await page.evaluate(() => window.stemma.settings.update({ timerGarden: 'squares', motion: 'off' }))
  await expect(garden().locator('.timer-garden-views')).toHaveCount(0)
  await expect(garden().locator('.garden-square[data-today]')).toBeVisible()
  await expect(panel().locator('.timer-particles')).toHaveCount(0)
  await page.evaluate(() => window.stemma.settings.update({ timerGarden: 'off' }))
  await expect(garden()).toHaveCount(0)
  await expect(panel().locator('.timer-today')).toContainText('3 focus')
})

test('drops apples under two gravities during a long break without touching the timer', async () => {
  await app.close()
  const today = day(0)
  const pomodoro = { phase: 'short', today: { day: today, sessions: 4, minutes: 100 }, log: { [today]: [25, 25, 25, 25] } }
  await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
  await fs.writeFile(path.join(base, 'user-data', 'timer.json'), JSON.stringify({ pomodoro }))
  await launch()
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark', colorTheme: 'orchard', motion: 'full' }))
  await showPanel('timer')
  await panel().getByRole('tab', { name: 'Pomodoro' }).click()
  const apple = garden().getByRole('button', { name: /Drop an apple/ })
  const result = garden().getByRole('status')
  await expect(garden().locator('.garden-tree image')).toHaveCount(4)
  await expect(garden().locator('.garden-fireflies')).toBeVisible()
  await expect(apple).toHaveCount(0)
  await panel().getByRole('radio', { name: 'Long break' }).click()
  await apple.click()
  await expect(result).toHaveText('Earth · 0.61 s')
  await expect(apple).toHaveAccessibleName(/Moon/)
  await apple.press('Space')
  await expect(garden().locator('.garden-moon')).toBeVisible()
  await expect(result).toHaveText('Moon · 1.49 s')
  await expect(panel().locator('.timer-clock')).toHaveText('15:00')
  await expect(panel().locator('.timer-today')).toContainText('4 focus')

  // Only the Fireflies look has lights. Reduced motion skips the fall.
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', motion: 'reduced' }))
  await expect(garden().locator('.garden-fireflies')).toBeHidden()
  await apple.click()
  await expect(apple).toHaveAttribute('aria-disabled', 'false')
  await expect(result).toHaveText('Earth · 0.61 s')
  await panel().getByRole('radio', { name: 'Focus' }).click()
  await expect(apple).toHaveCount(0)
  await expect(result).toHaveCount(0)
  await panel().getByRole('radio', { name: 'Long break' }).click()
  await expect(apple).toBeVisible()
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark', motion: 'off' }))
  await expect(apple).toHaveCount(0)
  await expect(garden().locator('.garden-fireflies')).toHaveCount(0)
  await expect(garden().locator('.garden-tree image')).toHaveCount(4)
})

test('turns the dot of a tab into a tick when it is saved by hand', async () => {
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false, motion: 'full' }))
  await openNote('work.md', 'Work\n')
  await page.keyboard.type(' more')
  const tab = page.locator('.editor-tab', { hasText: 'work.md' })
  await expect(tab).toHaveAttribute('data-unsaved', 'true')
  await menuCommand('save')
  await expect(tab).toHaveAttribute('data-saved', 'true')
  await expect(tab.locator('.editor-tab-tick')).toBeVisible()
  await expect(tab).not.toHaveAttribute('data-saved', /.*/, { timeout: 3000 })
  expect(await readFile('work.md')).toBe('Work\n more')
})

test('lights up a result as it is written, and a step as it is put right', async () => {
  await page.evaluate(() => window.stemma.settings.update({ motion: 'full' }))
  await openNote('work.md', 'Sum: $2 + 3 =$')
  await page.keyboard.press('ArrowLeft')
  await menuCommand('evaluate-math')
  const flash = editor('work.md').locator('.cm-flash')
  // The mark may be cut in pieces by the highlighting of the math inside it.
  await expect(flash.first()).toBeVisible()
  expect((await flash.allTextContents()).join('')).toBe(' 5')
  await expect(editor('work.md').locator('.cm-flash-tick')).toHaveCount(1)
  await expect(flash).toHaveCount(0, { timeout: 3000 })

  // A step that does not follow is marked; put right, the mark goes and the step lights up.
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\n\n$(x + 1)^2 = x^2 + 2x + 1 = x^2 + 2x + 2$')
  // Inside the math, so that it shows as source with its mark.
  await page.keyboard.press('ArrowLeft')
  await expect(editor('work.md').locator('.cm-lintRange-error, .cm-lintRange-warning')).not.toHaveCount(0, { timeout: 10000 })
  await page.keyboard.press('Backspace')
  await page.keyboard.type('1')
  await expect(flash).not.toHaveCount(0, { timeout: 10000 })
  await expect(editor('work.md').locator('.cm-lintRange-error, .cm-lintRange-warning')).toHaveCount(0)
  await expect(flash).toHaveCount(0, { timeout: 3000 })

  // A mark that goes because the math can no longer be read was not put right: nothing lights up.
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\n\n$A = 2 + 2 = 5$')
  await page.keyboard.press('ArrowLeft')
  await expect(editor('work.md').locator('.cm-lintRange-error, .cm-lintRange-warning')).not.toHaveCount(0, { timeout: 10000 })
  await page.keyboard.type(' +')
  await expect(editor('work.md').locator('.cm-lintRange-error, .cm-lintRange-warning')).toHaveCount(0, { timeout: 10000 })
  await page.waitForTimeout(300)
  await expect(flash).toHaveCount(0)

  // With motion off, nothing lights up.
  await page.evaluate(() => window.stemma.settings.update({ motion: 'off' }))
  await expect(flash).toHaveCount(0, { timeout: 3000 })
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\n\n$4 \\cdot 2 =$')
  await page.keyboard.press('ArrowLeft')
  await menuCommand('evaluate-math')
  await expect(editor('work.md').locator('.cm-content')).toContainText('= 8')
  await expect(flash).toHaveCount(0)
})

test('only moves a note corner after a pause, and rests during composition and selection', async () => {
  // Isolate the corner's own repeat delay. The rotation across surfaces is tested separately.
  await page.evaluate(() => window.stemma.settings.update({
    motion: 'off', colorTheme: 'christmas', sidebarMotion: false, noteFooterMotion: false
  }))
  await openNote('still.md', 'First line')
  const note = editor('still.md')
  const corner = note.locator('.cm-title-corner')
  const field = note.locator('.cm-inline-title')
  const content = note.locator('.cm-content')
  const playing = () => corner.evaluate(el => el.hasAttribute('data-playing'))
  await expect(corner).toBeVisible()
  const start = Date.now()
  await page.clock.install({ time: start })
  await page.clock.pauseAt(start + 5000)
  await page.evaluate(() => window.stemma.settings.update({ motion: 'full' }))
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')

  await content.dispatchEvent('compositionstart')
  await page.clock.fastForward(6000)
  expect(await playing()).toBe(false)
  await content.dispatchEvent('compositionend')
  await page.clock.fastForward(3500)
  expect(await playing()).toBe(false)
  await page.clock.fastForward(600)
  await page.clock.fastForward(510)
  const rotation = await corner.evaluate(el => el.shadowRoot?.querySelector('[data-part="red"]')?.getAttribute('transform'))
  expect(rotation).toContain('70 0)')
  expect(rotation).not.toContain('rotate(0 ')
  await page.keyboard.press('ArrowLeft')
  await page.clock.fastForward(200)
  expect(await playing()).toBe(false)
  await page.clock.fastForward(25000)
  expect(await playing()).toBe(false)
  await page.clock.fastForward(1200)
  expect(await playing()).toBe(true)

  await page.evaluate(() => window.stemma.settings.update({ motion: 'reduced' }))
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
  await page.clock.fastForward(40000)
  expect(await playing()).toBe(false)
  await page.evaluate(() => window.stemma.settings.update({ motion: 'full', noteCornerMotion: false }))
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')
  await page.clock.fastForward(5000)
  expect(await playing()).toBe(false)
  await field.focus()
  await page.evaluate(() => window.stemma.settings.update({ noteCornerMotion: true, colorTheme: 'catppuccin' }))
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'catppuccin')
  await field.dispatchEvent('pointerdown', { button: 0, buttons: 1 })
  await page.clock.fastForward(5000)
  expect(await playing()).toBe(false)
  await field.dispatchEvent('pointerup', { button: 0 })
  await page.clock.fastForward(4100)
  expect(await playing()).toBe(true)
  await expect(field).toHaveText('still')
  expect(await readFile('still.md')).toBe('First line')
})

test('animates every title illustration in both looks without moving the title', async () => {
  // Cycle through all 22 palettes in a real Electron window.
  test.slow()
  await page.evaluate(() => window.stemma.settings.update({ motion: 'off' }))
  await openNote('Vibration.md', 'A pendulum')
  const block = editor('Vibration.md').locator('.cm-inline-title-block')
  const corner = block.locator('.cm-title-corner')
  await expect(corner).toBeVisible()
  const frame = () => corner.evaluate(el => el.shadowRoot?.querySelector('svg')?.outerHTML)
  const start = Date.now()
  await page.clock.install({ time: start })
  await page.clock.pauseAt(start + 5000)
  for (const colorTheme of COLOR_THEMES) {
    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate(settings => window.stemma.settings.update(settings), { colorTheme, theme, motion: 'full' as const })
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await expect(page.locator('html')).toHaveAttribute('data-color-theme', colorTheme)
      await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')
      const before = await block.boundingBox()
      await page.clock.fastForward(4100)
      const first = await frame()
      expect(first, colorTheme).toContain('0 0 114 62')
      await page.clock.fastForward(880)
      const mid = await frame()
      expect(mid, colorTheme).not.toEqual(first)
      expect(mid, colorTheme).not.toMatch(/NaN|undefined|Infinity/)
      expect(await block.boundingBox()).toEqual(before)
      await page.clock.fastForward(4500)
      expect(await frame()).toBeUndefined()
    }
  }
  expect(await readFile('Vibration.md')).toBe('A pendulum')
})

test('takes turns between the visible sidebar and endpiece in every light and dark palette', async () => {
  test.setTimeout(180_000)
  await page.evaluate(() => window.stemma.settings.update({ motion: 'off', noteCornerMotion: false }))
  await openNote('still.md', 'First line')
  const note = editor('still.md')
  const side = page.locator('.file-tree > .sidebar-landscape')
  const footer = note.locator('.cm-endpiece')
  await expect(side).toBeVisible()
  await expect(footer).toBeVisible()
  const layout = () => note.locator('.editor-host .cm-scroller').evaluate(el => [el.scrollWidth, el.scrollHeight, el.scrollTop])
  const playing = () => page.locator('[data-playing]').evaluateAll(elements => elements.map(el => el.className))
  const frame = () => page.locator('[data-playing]').evaluateAll(elements => elements[0]?.shadowRoot?.querySelector('svg')?.outerHTML)
  const start = Date.now()
  await page.clock.install({ time: start })
  await page.clock.pauseAt(start + 5000)
  for (const colorTheme of COLOR_THEMES) {
    for (const theme of ['light', 'dark'] as const) {
      const label = colorTheme + ' ' + theme
      await page.evaluate(settings => window.stemma.settings.update(settings), { colorTheme, theme, motion: 'full' as const })
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await expect(page.locator('html')).toHaveAttribute('data-color-theme', colorTheme)
      await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')
      const before = await layout()
      await page.clock.fastForward(4100)
      for (const name of ['sidebar-landscape', 'cm-endpiece']) {
        expect(await playing(), label).toEqual([name])
        const first = await frame()
        await page.clock.fastForward(1230)
        const mid = await frame()
        expect(mid, label).toBeTruthy()
        expect(mid, label).not.toEqual(first)
        expect(mid, label).not.toMatch(/NaN|undefined|Infinity/)
        expect(await layout(), label).toEqual(before)
        await page.clock.fastForward(6000)
        expect(await playing(), label).toEqual([])
        if (name === 'sidebar-landscape') {
          await page.clock.fastForward(17500)
          expect(await playing(), label).toEqual([])
          await page.clock.fastForward(600)
        }
      }
    }
  }

  // With all three visible the title comes first. Interact with the note
  // during a breath, then leave only the endpiece enabled.
  await page.evaluate(() => window.stemma.settings.update({ colorTheme: 'catppuccin', theme: 'light', noteCornerMotion: true }))
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.clock.fastForward(4100)
  expect(await playing()).toEqual(['cm-title-corner'])
  await page.clock.fastForward(3200)
  await page.clock.fastForward(18100)
  expect(await playing()).toEqual(['sidebar-landscape'])
  await note.locator('.editor-host .cm-scroller').dispatchEvent('scroll')
  await page.clock.fastForward(200)
  expect(await playing()).toEqual([])
  await page.evaluate(() => window.stemma.settings.update({ noteCorner: false, sidebarMotion: false }))
  await expect(page.locator('html')).toHaveAttribute('data-note-corner', 'false')
  await page.clock.fastForward(4100)
  expect(await playing()).toEqual(['cm-endpiece'])
  await page.evaluate(() => window.stemma.settings.update({ motion: 'reduced' }))
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
  expect(await playing()).toEqual([])
  await page.clock.fastForward(40000)
  expect(await playing()).toEqual([])
  await expect(side).toBeVisible()
  await expect(footer).toBeVisible()
  expect(await readFile('still.md')).toBe('First line')
})
