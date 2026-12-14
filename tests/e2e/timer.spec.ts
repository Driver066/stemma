import { expect, test } from '@playwright/test'
import { app, launch, page, showPanel, useWorkspace } from './harness'

useWorkspace()

const right = () => page.locator('.side-bar[data-side="right"]')
const panel = () => right().locator('.timer-panel')
const status = (kind: string) => page.locator(`.status-bar .status-timer[data-kind="${kind}"]`)

test('times with a stopwatch, which goes on with the panel away and shows in the status bar', async () => {
  await showPanel('timer')
  await expect(right().getByRole('tab', { name: 'Timer' })).toHaveAttribute('aria-selected', 'true')
  await panel().getByRole('tab', { name: 'Stopwatch' }).click()
  const clock = panel().locator('.timer-page[data-kind="stopwatch"] .timer-clock')
  await expect(clock).toHaveText('0:00.0')
  await panel().getByRole('button', { name: 'Start' }).click()
  await expect(status('stopwatch')).toBeVisible()
  await expect(clock).not.toHaveText('0:00.0')
  await panel().getByRole('button', { name: 'Lap' }).click()
  await expect(panel().locator('.timer-laps li')).toHaveCount(2)

  // Another panel in front: the stopwatch still counts, and its status item brings it back.
  await showPanel('constants')
  await expect(panel()).toBeHidden()
  await status('stopwatch').click()
  await expect(panel()).toBeVisible()
  await expect(right().locator('.side-tab[data-panel="timer"] .side-tab-dot')).toBeVisible()

  await panel().getByRole('button', { name: 'Pause' }).click()
  await expect(status('stopwatch')).toHaveCount(0)
  const paused = await clock.textContent()
  await page.waitForTimeout(400)
  await expect(clock).toHaveText(paused ?? '')
  await panel().getByRole('button', { name: 'Resume' }).click()
  // The keyboard: Space pauses, R resets.
  await clock.click()
  await page.keyboard.press('Space')
  await expect(panel().getByRole('button', { name: 'Resume' })).toBeVisible()
  await page.keyboard.press('r')
  await expect(clock).toHaveText('0:00.0')
  await expect(panel().locator('.timer-laps')).toHaveCount(0)
})

test('sets how fast the stopwatch ring goes round, and hides tenths of a second', async () => {
  await showPanel('timer')
  await panel().getByRole('tab', { name: 'Stopwatch' }).click()
  const sw = panel().locator('.timer-page[data-kind="stopwatch"]')
  const toggle = sw.locator('.timer-prefs-toggle')
  await expect(toggle).toContainText('One turn: 1 h · 0.1 s')
  await toggle.click()
  const presets = sw.getByRole('group', { name: 'One turn of the ring' })
  await expect(presets.getByRole('button', { name: '1 h' })).toHaveAttribute('aria-pressed', 'true')
  await presets.getByRole('button', { name: '15 min' }).click()
  await expect(presets.getByRole('button', { name: '15 min' })).toHaveAttribute('aria-pressed', 'true')

  // A time of one's own: not a time is marked, a good one shows on the custom chip.
  await presets.getByRole('button', { name: 'Custom' }).click()
  const field = sw.getByRole('textbox', { name: 'Time for one turn of the ring' })
  await expect(field).toBeFocused()
  await field.fill('soon')
  await field.press('Enter')
  await expect(sw.locator('.timer-ring-error')).toBeVisible()
  await field.fill('1h 30m')
  await field.press('Enter')
  await expect(field).toHaveCount(0)
  await expect(sw.locator('.timer-preset-custom')).toHaveText('1 h 30 min')
  await expect(sw.locator('.timer-preset-custom')).toHaveAttribute('aria-pressed', 'true')

  await sw.getByRole('switch', { name: 'Show tenths of a second' }).click()
  await expect(sw.locator('.timer-clock')).toHaveText('0:00')
  await toggle.click()
  await expect(toggle).toContainText('One turn: 1 h 30 min')
  await expect(toggle).not.toContainText('0.1 s')
})

test('counts down a length typed in, then chimes, says so and snoozes', async () => {
  await showPanel('timer')
  await panel().getByRole('tab', { name: 'Countdown' }).click()
  // The clock becomes a field when clicked.
  await panel().locator('.timer-clock-button').click()
  const field = panel().getByRole('textbox', { name: 'Length' })
  await field.fill('soon')
  await field.press('Enter')
  await expect(panel().locator('.timer-error')).toBeVisible()
  await field.fill('2s')
  await field.press('Enter')
  await expect(status('countdown')).toBeVisible()
  // The notice comes to the window in front, which is this one.
  await expect(page.locator('.app-notice')).toContainText('Countdown finished: 2 s is up.', { timeout: 8000 })
  await expect(status('countdown')).toHaveText("Time's up")
  await expect(panel().locator('.timer-under')).toHaveText("Time's up")
  await expect(right().locator('.side-tab[data-panel="timer"] .side-tab-dot[data-ended]')).toBeVisible()

  await panel().getByRole('button', { name: 'Add a minute' }).click()
  await expect(panel().locator('.timer-clock')).toHaveText(/^(1:00|0:5\d)$/)
  // Visiting the length field without typing in it keeps the time a paused countdown has left.
  await page.waitForTimeout(2200)
  await panel().getByRole('button', { name: 'Pause' }).click()
  const left = await panel().locator('.timer-clock').textContent()
  expect(left).not.toBe('1:00')
  await panel().locator('.timer-clock-button').click()
  await expect(field).toBeFocused()
  await panel().getByRole('button', { name: 'Resume' }).click()
  await expect(panel().getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(panel().locator('.timer-clock')).not.toHaveText('1:00')
  await panel().getByRole('button', { name: 'Reset' }).click()
  await expect(status('countdown')).toHaveCount(0)
})

test('takes turns between focus and breaks, and keeps the timers over a restart', async () => {
  await showPanel('timer')
  await panel().getByRole('tab', { name: 'Pomodoro' }).click()
  const sw = panel().locator('.timer-page[data-kind="pomodoro"]')
  await expect(sw.locator('.timer-clock')).toHaveText('25:00')
  await panel().getByRole('button', { name: 'Lengths and rounds' }).click()
  const less = panel().getByRole('button', { name: 'Focus: less' })
  for (let i = 0; i < 3; i++) await less.click()
  await expect(panel().locator('[data-pref="focusMinutes"] .timer-stepper-value')).toHaveAttribute('data-value', '10')
  await expect(sw.locator('.timer-clock')).toHaveText('10:00')
  await panel().getByRole('button', { name: 'Start' }).click()
  await expect(status('pomodoro')).toBeVisible()
  await expect(status('pomodoro')).toHaveAttribute('data-phase', 'focus')

  // Skipping goes on to the break without counting the focus session.
  await panel().getByRole('button', { name: 'Skip' }).click()
  await expect(sw).toHaveAttribute('data-phase', 'short')
  await expect(sw.locator('.timer-clock')).toHaveText('5:00')
  await expect(panel().getByText('No focus sessions finished today yet.')).toBeVisible()
  await panel().getByRole('radio', { name: 'Focus' }).click()
  await panel().getByRole('button', { name: 'Start' }).click()

  // The main process keeps the timers: after a restart the pomodoro is still under way.
  await app.close()
  await launch()
  await expect(status('pomodoro')).toBeVisible()
  await status('pomodoro').click()
  await expect(panel().locator('.timer-page[data-kind="pomodoro"] .timer-clock')).toHaveText(/^(10:00|9:5\d)$/)
})
