import { expect, test } from '@playwright/test'
import { app, editor, page, storedSettings, treeItem, useWorkspace } from './harness'

/** Color themes, note colors chosen one by one, and fonts. */

useWorkspace()

async function openAppearance(): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'settings')
  })
  await page.getByRole('tab', { name: 'Appearance', exact: true }).click()
}

const variable = (name: string) =>
  page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(), name)

test('a color theme changes the colors of both looks, and the window behind them', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light' }))
  await openAppearance()
  await page.locator('.theme-card', { hasText: 'Catppuccin' }).click()
  await expect.poll(async () => (await storedSettings()).colorTheme).toBe('catppuccin')
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'catppuccin')
  await expect.poll(() => variable('--surface')).toBe('#eff1f5')
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(230, 233, 239)')
  expect(await variable('--h1-color')).toBe('#d20f39')

  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark' }))
  await expect.poll(() => variable('--surface')).toBe('#1e1e2e')
  // Dark text on the light accent of the dark look.
  expect(await variable('--on-accent')).toBe('#11111b')
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBackgroundColor().toLowerCase()))
    .toBe('#181825')

  await page.locator('.theme-card', { hasText: 'Stemma' }).click()
  await expect.poll(() => variable('--surface')).toBe('#232221')
  expect(await variable('--h1-color')).toBe('')
})

test('the light and the dark look can take their colors from different themes', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', colorTheme: 'paper', darkColorTheme: null }))
  await openAppearance()
  await page.getByRole('switch', { name: 'Different themes for light and dark' }).click()
  // Both looks start from the theme they had.
  await expect.poll(async () => (await storedSettings()).darkColorTheme).toBe('paper')
  const dark = page.getByRole('radiogroup', { name: 'Dark theme' })
  await expect(page.getByRole('radiogroup', { name: 'Light theme' }).getByRole('radio', { name: 'Paper', exact: true })).toBeChecked()
  await dark.locator('.theme-card', { hasText: 'Catppuccin Mocha' }).click()
  await expect.poll(async () => (await storedSettings()).darkColorTheme).toBe('catppuccin')
  expect((await storedSettings()).colorTheme).toBe('paper')
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'paper')
  expect(await variable('--surface')).toBe('#FFFCF0')

  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark' }))
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'catppuccin')
  await expect.poll(() => variable('--surface')).toBe('#1e1e2e')
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBackgroundColor().toLowerCase()))
    .toBe('#181825')

  // Turned off, the theme of the look shown now stays for both.
  await page.getByRole('switch', { name: 'Different themes for light and dark' }).click()
  await expect.poll(async () => (await storedSettings()).darkColorTheme).toBeNull()
  expect((await storedSettings()).colorTheme).toBe('catppuccin')
  await expect(page.getByRole('radiogroup', { name: 'Color theme' })).toBeVisible()
})

test('pairs Porcelain with Blueprint and keeps the chosen font and math color across themes', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light' }))
  await openAppearance()
  await page.locator('.theme-card', { hasText: 'Orchard and Fireflies' }).click()
  await expect.poll(() => variable('--surface')).toBe('#faf7ee')
  await page.getByRole('switch', { name: 'Different themes for light and dark' }).click()
  const light = page.getByRole('radiogroup', { name: 'Light theme' })
  const dark = page.getByRole('radiogroup', { name: 'Dark theme' })
  await light.locator('.theme-card', { hasText: 'Porcelain' }).click()
  await dark.locator('.theme-card', { hasText: 'Blueprint' }).click()
  await expect.poll(async () => (await storedSettings()).darkColorTheme).toBe('blueprint')
  expect((await storedSettings()).colorTheme).toBe('porcelain')
  await expect.poll(() => variable('--math-color')).toBe('#114a58')
  expect(await variable('--font-prose')).toContain('Stemma CJK Noto Serif')
  await page.getByRole('combobox', { name: 'Chinese text' }).selectOption('wenkai')
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark', styleColors: { light: {}, dark: { 'math-color': '#ffeebb' } } }))
  await expect.poll(() => variable('--surface')).toBe('#0e3559')
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  const note = editor('notes/hw1.md').locator('.cm-scroller')
  await expect.poll(() => note.evaluate((node) => getComputedStyle(node).backgroundRepeat)).toMatch(/repeat-y.*repeat-x/)
  await page.evaluate(() => window.stemma.settings.update({ darkColorTheme: 'orchard' }))
  await expect.poll(() => note.evaluate((node) => getComputedStyle(node).backgroundImage)).toBe('none')
  expect(await variable('--font-prose')).toContain('Stemma CJK WenKai')
  expect(await variable('--math-color')).toBe('#ffeebb')
})

test('note colors chosen one by one go over the theme, for one look only', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', colorTheme: 'glacier' }))
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  const panel = editor('notes/hw1.md')
  await panel.locator('.cm-content').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.type('\n**strong**')
  await page.keyboard.press('Enter')
  const strong = panel.getByText('strong', { exact: true })
  // The theme's bold is the text color in the light look.
  await expect.poll(() => strong.evaluate((node) => getComputedStyle(node).color)).toBe('rgb(8, 58, 63)')

  await openAppearance()
  await page.locator('input[type="color"][aria-label="Bold"]').fill('#ff0000')
  await expect.poll(async () => (await storedSettings()).styleColors).toEqual({ light: { 'bold-color': '#ff0000' }, dark: {} })
  await expect.poll(() => variable('--bold-color')).toBe('#ff0000')
  await expect(page.getByRole('button', { name: 'Follow the theme', exact: true })).toBeVisible()
  await page.locator('.dv-tab', { hasText: 'hw1.md' }).click()
  await expect.poll(() => strong.evaluate((node) => getComputedStyle(node).color)).toBe('rgb(255, 0, 0)')

  // The dark look keeps the theme's.
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark' }))
  await expect.poll(() => variable('--bold-color')).toBe('#f64605')

  await page.evaluate(() => window.stemma.settings.update({ theme: 'light' }))
  await page.locator('.dv-tab', { hasText: 'Settings' }).click()
  await page.getByRole('button', { name: 'Follow the theme', exact: true }).click()
  await expect.poll(() => variable('--bold-color')).toBe('')
  await expect.poll(async () => (await storedSettings()).styleColors).toEqual({ light: {}, dark: {} })
})

test('fonts come with the app and go into the font variables', async () => {
  await openAppearance()
  await page.getByRole('combobox', { name: 'Chinese text' }).selectOption('wenkai')
  await page.getByRole('combobox', { name: 'Code', exact: true }).selectOption('jetbrains-mono')
  await page.getByRole('combobox', { name: 'Headings', exact: true }).selectOption('smiley')
  await expect.poll(async () => (await storedSettings()).fonts).toEqual({ latin: 'theme', cjk: 'wenkai', heading: 'smiley', code: 'jetbrains-mono' })
  const prose = await variable('--font-prose')
  expect(prose.startsWith("'Stemma CJK WenKai'")).toBe(true)
  expect(await variable('--font-mono')).toContain("'JetBrains Mono Variable'")
  // The fonts load from the app, not from the system.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        await document.fonts.load("16px 'Stemma CJK WenKai'", '文')
        await document.fonts.load("16px 'JetBrains Mono Variable'", 'x')
        return document.fonts.check("16px 'Stemma CJK WenKai'", '文') && document.fonts.check("16px 'JetBrains Mono Variable'", 'x')
      })
    )
    .toBe(true)

  await page.getByRole('combobox', { name: 'Chinese text' }).selectOption('theme')
  await page.getByRole('combobox', { name: 'Code', exact: true }).selectOption('theme')
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--font-prose'))).toBe('')
})

test('graph paper rules the paper of notes, not of code', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', colorTheme: 'graph' }))
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'graph')
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  const note = editor('notes/hw1.md').locator('.cm-scroller')
  await expect.poll(() => note.evaluate((node) => getComputedStyle(node).backgroundImage)).toContain('linear-gradient')
  await treeItem('code').click()
  await treeItem('util.py').click()
  const code = editor('code/util.py').locator('.cm-scroller')
  await expect.poll(() => code.evaluate((node) => getComputedStyle(node).backgroundImage)).toBe('none')

  // Chalk dust on the board in the dark look.
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark' }))
  await treeItem('hw1.md').click()
  await expect.poll(() => note.evaluate((node) => getComputedStyle(node).backgroundImage)).toContain('radial-gradient')
})

test('switching the look for note and LaTeX colors keeps the controls in place', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light' }))
  await openAppearance()
  for (const title of ['Note colors', 'LaTeX syntax highlighting']) {
    const group = page.locator('.settings-group').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
    const looks = group.getByRole('radiogroup', { name: 'Colors of' })
    await looks.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    const top = () => looks.evaluate((element) => element.getBoundingClientRect().top)
    const before = await top()
    for (const name of ['Dark', 'Light']) {
      await looks.getByText(name, { exact: true }).click()
      await expect(looks.getByRole('radio', { name })).toBeChecked()
      expect(await top(), title).toBeCloseTo(before, 0)
    }
    await looks.getByRole('radio', { name: 'Light' }).press('ArrowRight')
    await expect(looks.getByRole('radio', { name: 'Dark' })).toBeChecked()
    expect(await top(), title).toBeCloseTo(before, 0)
  }
})

test('double-clicking a selected theme in a short window keeps the card in place', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(960, 480))
  await page.evaluate(() => window.stemma.settings.update({ colorTheme: 'orchard', darkColorTheme: null }))
  await openAppearance()
  const checkCard = async (group: string, theme: string): Promise<void> => {
    const picker = page.getByRole('radiogroup', { name: group, exact: true })
    const card = picker.locator('.theme-card', { hasText: theme })
    await expect(card.getByRole('radio')).toBeChecked()
    await card.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const top = () => card.evaluate((el) => el.getBoundingClientRect().top)
    const before = await top()
    await card.dblclick()
    expect(await top(), group).toBeCloseTo(before, 0)
    await expect(card.getByRole('radio')).toBeChecked()
  }
  await checkCard('Color theme', 'Orchard and Fireflies')
  await page.getByRole('switch', { name: 'Different themes for light and dark' }).click()
  await checkCard('Light theme', 'Orchard')
  await checkCard('Dark theme', 'Fireflies')
})
