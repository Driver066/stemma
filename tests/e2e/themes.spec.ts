import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { COLOR_THEMES } from '../../src/shared/colorThemes'
import { THEME_DECORATIONS } from '../../src/shared/settings'
import { app, chooseSettingsCategory, editor, page, showPanel, storedSettings, treeItem, useWorkspace, workspace } from './harness'

/** Color themes, note colors chosen one by one, and fonts. */

useWorkspace()

async function openAppearance(): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'settings')
  })
  await chooseSettingsCategory('Appearance')
}

const variable = (name: string) =>
  page.evaluate((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim(), name)

const switcher = () => page.getByRole('button', { name: 'Switch theme', exact: true })
const picker = () => page.getByRole('dialog', { name: 'Switch theme' })
const choice = (name: string) => picker().getByRole('button', { name, exact: true })

test('the title bar previews locally, cancels and applies without leaving the note', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', colorTheme: 'paper' }))
  await treeItem('README.md').click()
  const content = editor('README.md').locator('.cm-content')
  await content.click()
  await switcher().click()
  await expect(picker().locator('.theme-tile[aria-pressed]')).toHaveCount(COLOR_THEMES.length)
  await expect(choice('Paper and Ink')).toHaveAttribute('aria-pressed', 'true')
  await choice('Catppuccin').hover()
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'catppuccin')
  expect(await variable('--surface')).toBe('#eff1f5')
  expect((await storedSettings()).colorTheme).toBe('paper')
  await choice('Light').hover()
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'paper')
  await choice('Christmas').hover()
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'christmas')
  await page.keyboard.press('Escape')
  await expect(picker()).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'paper')
  await expect(content).toBeFocused()

  await switcher().click()
  await choice('Catppuccin').click()
  await expect(picker()).toHaveCount(0)
  await expect(content).toBeFocused()
  await expect.poll(storedSettings).toMatchObject({ colorTheme: 'catppuccin', darkColorTheme: null })
})

test('the picker switches looks and opens the full Appearance settings', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', colorTheme: 'catppuccin' }))
  await switcher().click()
  await choice('Dark').click()
  await expect.poll(() => variable('--surface')).toBe('#1e1e2e')
  await choice('Follow the system').click()
  await expect.poll(async () => (await storedSettings()).theme).toBe('system')
  await choice('Appearance settings').click()
  await expect(picker()).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Appearance', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('radio', { name: 'Catppuccin', exact: true })).toBeChecked()
})

test('keyboard and pointer choices respect separate palettes in a small window', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(720, 560))
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', colorTheme: 'paper', darkColorTheme: 'blueprint' }))
  await switcher().focus()
  await page.keyboard.press('Enter')
  await expect(choice('Light')).toBeFocused()
  await expect(picker()).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('ArrowDown')
  await expect(choice('Glacier')).toBeFocused()
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'glacier')
  await page.keyboard.press('Enter')
  await expect(switcher()).toBeFocused()
  await expect.poll(storedSettings).toMatchObject({ colorTheme: 'glacier', darkColorTheme: 'blueprint' })

  await switcher().click()
  await choice('Dark').click()
  await expect(choice('Blueprint')).toHaveAttribute('aria-pressed', 'true')
  await choice('Pine Night').click()
  await expect.poll(storedSettings).toMatchObject({ theme: 'dark', colorTheme: 'glacier', darkColorTheme: 'christmas' })
  await switcher().click()
  await choice('Light').click()
  await expect(choice('Glacier')).toHaveAttribute('aria-pressed', 'true')
  await choice('Paper').hover()
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'paper')
  await treeItem('README.md').click()
  await expect(picker()).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'glacier')
})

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

test('study card tabs use the timer palette even with the pointer on the selected section', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark', darkColorTheme: 'new-year-2027' }))
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'new-year-2027')
  await showPanel('timer')
  const timer = await page.locator('.timer-kinds').evaluate((bar) => {
    const selected = getComputedStyle(bar.querySelector('[aria-selected="true"]')!)
    return { bar: getComputedStyle(bar).backgroundColor, surface: selected.backgroundColor, accent: selected.color }
  })

  await showPanel('cards')
  const tabs = page.locator('.card-tabs')
  await expect(tabs).toHaveCSS('background-color', timer.bar)
  const create = tabs.locator('[data-section="create"]')
  await create.click()
  await expect(create).toHaveCSS('background-color', timer.surface)
  await expect(create).toHaveCSS('color', timer.accent)
  await expect(tabs.locator('[data-section="browse"]')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})

test('timer tabs and buttons take the new colors in the same frame as the ring', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark', colorTheme: 'orchard' }))
  await showPanel('timer')
  const timer = page.locator('.timer-panel')
  await timer.getByRole('tab', { name: 'Stopwatch' }).click()
  await timer.getByRole('button', { name: 'Start' }).click()
  await expect(timer.locator('.timer-main')).toHaveAttribute('data-action', 'pause')
  await openAppearance()

  // Read in the click's own task. Polling for the new colors would miss a short fade.
  const colors = await page.locator('.theme-card', { hasText: 'Blueprint' }).evaluate((card: HTMLElement) => {
    card.click()
    const style = (selector: string) => getComputedStyle(document.querySelector(selector)!)
    return {
      ring: style('.timer-ring-fill').stroke,
      tabs: Array.from(document.querySelectorAll('.timer-kind'), (tab) => getComputedStyle(tab).color),
      backgrounds: Array.from(document.querySelectorAll('.timer-kind[aria-selected="true"], .timer-round'), (button) => getComputedStyle(button).backgroundColor)
    }
  })
  expect(colors.ring).toBe('rgb(255, 210, 121)')
  expect(colors.tabs).toEqual([colors.ring, 'rgb(158, 185, 206)', 'rgb(158, 185, 206)'])
  expect(colors.backgrounds).toEqual(Array(4).fill('rgb(14, 53, 89)'))

  // The same theme's other look also changes immediately.
  const look = page.getByRole('combobox', { name: 'Light or dark', exact: true })
  const fades = await look.evaluate((select: HTMLSelectElement) => {
    select.value = 'light'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return document.getAnimations().filter((a) =>
      a instanceof CSSTransition && a.transitionProperty.endsWith('color') &&
      (a.effect as KeyframeEffect).target?.matches('.timer-kind, .timer-round, .settings-switch')
    ).length
  })
  expect(fades).toBe(0)

  // Switching timer tabs still animates the selected state.
  const transitions = await timer.getByRole('tab', { name: 'Countdown' }).evaluate(async (tab: HTMLElement) => {
    tab.click()
    await Promise.resolve() // Let React commit the new selection.
    return tab.getAnimations().map((a) => (a as CSSTransition).transitionProperty)
  })
  expect(transitions).toContain('color')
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

test('font presets update all four choices and allow individual overrides', async () => {
  await page.evaluate(() => window.stemma.settings.update({ fontSize: 19, wenkaiBoldStroke: 0.031, colorTheme: 'paper' }))
  await openAppearance()
  const preset = page.getByRole('combobox', { name: 'Font preset' })
  const latin = page.getByRole('combobox', { name: 'Latin text' })
  await expect(preset).toHaveValue('theme')
  await preset.selectOption('flight')
  await expect.poll(async () => (await storedSettings()).fonts).toEqual({
    latin: 'source-serif', cjk: 'noto-sans', heading: 'noto-serif', code: 'jetbrains-mono'
  })
  await preset.selectOption('folio')
  await expect.poll(async () => (await storedSettings()).fonts).toEqual({
    latin: 'literata', cjk: 'noto-serif', heading: 'noto-sans', code: 'source-code-pro'
  })

  for (const name of ['Atkinson Hyperlegible Next', 'IBM Plex Sans', 'Source Sans 3']) {
    await latin.selectOption({ label: name })
    await expect(preset).toHaveValue('custom')
    const family = name + ' Variable'
    await expect.poll(() => variable('--font-prose')).toContain(family)
    const loaded = await page.evaluate(async (family) => {
      const faces = await document.fonts.load(`16px "${family}"`, 'Il1O0')
      return faces.length > 0 && faces.every((face) => face.status === 'loaded')
    }, family)
    expect(loaded).toBe(true)
  }
  await latin.selectOption('literata')
  await expect(preset).toHaveValue('folio')
  await preset.selectOption('field-notes')
  await expect(page.getByRole('slider', { name: 'LXGW WenKai bold stroke' })).toHaveValue('0.031')
  await expect.poll(storedSettings).toMatchObject({
    fonts: { latin: 'inter', cjk: 'wenkai', heading: 'text', code: 'maple-mono' },
    fontSize: 19, wenkaiBoldStroke: 0.031, colorTheme: 'paper'
  })
  await preset.selectOption('theme')
  await expect.poll(async () => (await storedSettings()).fonts).toEqual({
    latin: 'theme', cjk: 'theme', heading: 'text', code: 'theme'
  })
})

test('Stemma beta fonts load offline, separate scripts and keep code monospaced', async () => {
  await openAppearance()
  const preset = page.getByRole('combobox', { name: 'Font preset' })
  await expect(page.getByText(/noncommercial use only/)).toBeVisible()
  await preset.selectOption('stemma')
  await expect.poll(async () => (await storedSettings()).fonts).toEqual({
    latin: 'stemma-rill', cjk: 'stemma-rill', heading: 'stemma-rill', code: 'stemma-mono'
  })
  for (const name of ['Font preset', 'Latin text', 'Chinese text', 'Headings', 'Code']) {
    await expect(page.getByRole('combobox', { name, exact: true }).locator('option:checked')).toHaveText(/Beta .* NC/)
  }
  const { widths, ...faces } = await page.evaluate(async () => {
    const load = async (family: string, text: string) =>
      (await document.fonts.load('16px "' + family + '"', text)).map(face => face.status)
    const latin = await load('Stemma Rill Latin', 'I')
    const han = await load('Stemma CJK Rill', '量')
    const rare = await load('Stemma CJK Rill', '𬉼')
    const code = await load('Stemma Mono', '0')
    const context = document.createElement('canvas').getContext('2d')!
    context.font = '20px "Stemma Mono"'
    return {
      latin, han, rare, code,
      latinHan: await load('Stemma Rill Latin', '字'),
      hanLatin: await load('Stemma CJK Rill', 'A'),
      widths: Array.from('W1i0{}', c => context.measureText(c).width)
    }
  })
  expect(faces).toEqual({
    latin: ['loaded'], han: ['loaded'], rare: ['loaded'], code: ['loaded'],
    latinHan: [], hanLatin: []
  })
  expect(new Set(widths).size).toBe(1)
  expect(widths[0]).toBeCloseTo(12, 2)
  await page.getByRole('combobox', { name: 'Code', exact: true }).selectOption('theme')
  await expect(preset).toHaveValue('custom')
  await expect.poll(() => variable('--font-mono')).not.toContain('Stemma Mono')
  await expect.poll(() => variable('--font-prose')).toContain('Stemma CJK Rill')
})

test('WenKai stroke follows the chosen Chinese and heading fonts independently', async () => {
  await openAppearance()
  const text = page.getByRole('combobox', { name: 'Chinese text' })
  const heading = page.getByRole('combobox', { name: 'Headings', exact: true })
  const stroke = page.getByRole('slider', { name: 'LXGW WenKai bold stroke' })
  const sample = page.locator('.font-preview-text .bold-han')
  const title = page.locator('.font-preview-heading .heading-han').first()
  await expect(stroke).toHaveCount(0)
  await text.selectOption('wenkai')
  await expect(stroke).toHaveValue('0.025')
  await expect(sample).toHaveCSS('-webkit-text-stroke-width', '0.4px')
  await expect(title).toHaveCSS('-webkit-text-stroke-width', '0.5px')
  await stroke.press('Home')
  await expect(sample).toHaveCSS('-webkit-text-stroke-width', '0px')
  await expect.poll(async () => (await storedSettings()).wenkaiBoldStroke).toBe(0)
  await stroke.fill('0.031')
  await expect(stroke).toHaveAttribute('aria-valuetext', '0.031 em')
  await heading.selectOption('smiley')
  await expect(title).toHaveCSS('-webkit-text-stroke-width', '0px')
  await expect(sample).toHaveCSS('-webkit-text-stroke-width', '0.496px')
  await text.selectOption('noto-serif')
  await expect(stroke).toHaveCount(0)
  await expect(sample).toHaveCSS('-webkit-text-stroke-width', '0px')
  await heading.selectOption('wenkai')
  await expect(stroke).toHaveValue('0.031')
  await expect(title).toHaveCSS('-webkit-text-stroke-width', '0.62px')
  await page.getByRole('button', { name: 'Reset', exact: true }).click()
  await expect.poll(async () => (await storedSettings()).wenkaiBoldStroke).toBe(0.025)
  await expect(title).toHaveCSS('-webkit-text-stroke-width', '0.5px')
})

test('only bold Han characters get the extra stroke in a mixed note and its table', async () => {
  const file = '笔记 A.md'
  await fs.writeFile(path.join(workspace, file), '# 标题 A\n\n正文 **角动量 L** **`代码`**\n\n| 量 |\n| --- |\n| **速度 v** |\n')
  await treeItem(file).click()
  const note = editor(file)
  const bold = note.locator('.cm-line .bold-han')
  await expect(bold).toHaveText(['角动量'])
  await expect(bold).toHaveCSS('-webkit-text-stroke-width', '0px')
  await page.evaluate(() => window.stemma.settings.update({
    fonts: { latin: 'theme', cjk: 'wenkai', heading: 'text', code: 'theme' }
  }))
  await expect(bold).toHaveCSS('-webkit-text-stroke-width', '0.4px')
  await expect(bold.locator('..')).toHaveCSS('-webkit-text-stroke-width', '0px')
  await expect(note.locator('.cm-inline-title .heading-han')).toHaveText('笔记')
  await expect(note.locator('.cm-line .heading-han')).toHaveCSS('-webkit-text-stroke-width', '0.64px')
  const cell = note.locator('td .bold-han')
  await expect(cell).toHaveText('速度')
  await expect(cell).toHaveCSS('-webkit-text-stroke-width', '0.4px')
  await page.evaluate(() => window.stemma.settings.update({ wenkaiBoldStroke: 0 }))
  await expect(bold).toHaveCSS('-webkit-text-stroke-width', '0px')
  await expect(cell).toHaveCSS('-webkit-text-stroke-width', '0px')
})

test('keeps the side ticks of Tracing Paper and Blueprint clear of callouts in a narrow note', async () => {
  const file = 'ticks.md'
  await fs.writeFile(path.join(workspace, file), '# Notes\n\n> [!tip] Input\n> Enter your name and age.\n')
  await treeItem(file).click()
  const note = editor(file)
  await note.evaluate((el) => { el.style.width = '480px' })
  const paper = note.locator('.cm-scroller')
  await expect(note.locator('.cm-callout-last')).toBeVisible()

  for (const settings of [
    { theme: 'light', noteWidth: 'readable', noteLineNumbers: false },
    { theme: 'dark', noteWidth: 100, noteLineNumbers: true }
  ] as const) {
    await page.evaluate((options) => window.stemma.settings.update({ colorTheme: 'blueprint', ...options }), settings)
    await expect(paper).toHaveCSS('background-repeat', /repeat-y.*repeat-x/)
    await expect(note.locator('.cm-lineNumbers')).toHaveCount(settings.noteLineNumbers ? 1 : 0)
    const margins = await paper.evaluate((el) => {
      const left = el.getBoundingClientRect().left
      const box = el.querySelector('.cm-callout-last')!.getBoundingClientRect()
      const gutter = el.querySelector('.cm-gutters')?.getBoundingClientRect()
      return {
        left: (gutter ?? box).left - left,
        right: left + el.clientWidth - box.right,
        overflow: el.scrollWidth - el.clientWidth
      }
    })
    // Long ticks start 5px in from either edge and run for 12px.
    expect(margins.right).toBeGreaterThan(17)
    expect(margins.left).toBeGreaterThan(17)
    expect(margins.overflow).toBe(0)
  }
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

test('loads every illustration in both looks and keeps the manual picture clear of the title', async () => {
  test.setTimeout(60_000)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'open-manual'))
  const picture = page.locator('.manual-landscape')
  await expect(picture).toBeVisible()
  await page.evaluate(async (themes) => {
    const root = document.documentElement
    for (const colorTheme of themes) {
      for (const theme of ['light', 'dark'] as const) {
        await window.stemma.settings.update({ colorTheme, theme })
        while (root.dataset.colorTheme !== colorTheme || root.dataset.theme !== theme) {
          await new Promise(requestAnimationFrame)
        }
        const css = getComputedStyle(root)
        await Promise.all(['chapter', 'landscape', 'symbol', 'endpiece', 'ribbon', 'corner', 'trail'].map(async (part) => {
          const image = new Image()
          image.src = css.getPropertyValue('--art-' + part).trim().slice(5, -2)
          try {
            await image.decode()
          } catch {
            throw new Error([colorTheme, theme, part].join(' '))
          }
        }))
      }
    }
  }, COLOR_THEMES)
  await expect(picture).toHaveCSS('background-size', 'contain')
  for (const width of [1000, 460]) {
    await page.locator('.manual-panel').evaluate((panel, w) => {
      panel.style.width = w + 'px'
      panel.style.flex = 'none'
    }, width)
    const stacked = await picture.evaluate((el) => {
      const title = document.querySelector('.manual-heading')!.getBoundingClientRect()
      const image = el.getBoundingClientRect()
      if (image.left < title.right && image.top < title.bottom) throw new Error('Overlapping manual heading')
      return image.top >= title.bottom
    })
    expect(stacked).toBe(width === 460)
  }
})

test('keeps illustrated corners clear of the editable title and gives the space back in narrow notes', async () => {
  const title = 'Standing waves and harmonic motion in a vibrating string'
  const file = title + '.md'
  await fs.writeFile(path.join(workspace, file), 'First line\n')
  await treeItem(file).click()
  const panel = editor(file)
  const block = panel.locator('.cm-inline-title-block')
  const field = panel.locator('.cm-inline-title')
  const resize = (width: number) => panel.locator('.editor-host').evaluate((el, w) => {
    el.style.width = w + 'px'
    el.style.flex = 'none'
  }, width)
  const hasCorner = () => block.evaluate(el => getComputedStyle(el, '::after').backgroundImage !== 'none')

  await resize(490)
  await page.evaluate(() => window.stemma.settings.update({ fontSize: 24 }))
  for (const colorTheme of COLOR_THEMES) {
    await page.evaluate(colorTheme => window.stemma.settings.update({ colorTheme }), colorTheme)
    await expect(page.locator('html')).toHaveAttribute('data-color-theme', colorTheme)
    const geometry = await block.evaluate(el => {
      const art = getComputedStyle(el, '::after')
      const bounds = el.getBoundingClientRect()
      const text = el.querySelector('.cm-inline-title') as HTMLElement
      const scroller = el.closest('.cm-scroller')!
      const left = bounds.right - parseFloat(art.right) - parseFloat(art.width)
      return {
        illustrated: art.backgroundImage.startsWith('url("data:image/svg+xml,') && art.content === '""',
        top: bounds.top + parseFloat(art.top) - scroller.getBoundingClientRect().top,
        gap: left - text.getBoundingClientRect().right,
        wraps: text.clientHeight > parseFloat(getComputedStyle(text).lineHeight),
        overflow: scroller.scrollWidth - scroller.clientWidth
      }
    })
    expect(geometry.illustrated, colorTheme).toBe(true)
    expect(geometry.top, colorTheme).toBeCloseTo(0, 0)
    expect(geometry.gap, colorTheme).toBeGreaterThan(0)
    expect(geometry.wraps, colorTheme).toBe(true)
    expect(geometry.overflow, colorTheme).toBe(0)
  }

  await expect(field).toHaveText(title)
  await resize(280)
  await expect.poll(hasCorner).toBe(false)
  await expect(field).toHaveCSS('margin-right', '0px')
  await resize(490)
  await expect.poll(hasCorner).toBe(true)
  await page.evaluate(() => window.stemma.settings.update({ focusMode: true }))
  await expect.poll(hasCorner).toBe(false)
  await expect(field).toHaveCSS('margin-right', '0px')
  expect(await fs.readFile(path.join(workspace, file), 'utf8')).toBe('First line\n')
})

test('keeps the corner independent from heading and callout decorations in Appearance', async () => {
  test.slow()
  await page.evaluate(() => window.stemma.settings.update({ colorTheme: 'catppuccin', theme: 'light', motion: 'off' }))
  const text = 'First line\n\n## Motion\n\n> [!tip] Watch\n> A pendulum'
  await fs.writeFile(path.join(workspace, 'swing.md'), text)
  await treeItem('swing.md').click()
  const note = editor('swing.md')
  const title = note.locator('.cm-inline-title-block')
  const corner = note.locator('.cm-title-corner')
  const heading = note.locator('.cm-line:has(.cm-note-heading-2)')
  const box = note.locator('.cm-line.cm-callout-title')
  await expect(title).toHaveCSS('background-image', /data:image\/svg/)
  await expect(heading).toHaveCSS('background-image', /data:image\/svg/)
  await expect(box).toHaveCSS('border-top-left-radius', '15px')

  await openAppearance()
  const toggle = (name: string) => page.getByRole('switch', { name, exact: true })
  await expect(page.locator('.theme-decorations [role=switch]')).toHaveCount(THEME_DECORATIONS.length)
  await expect(toggle('Welcome artwork')).toBeChecked()
  await toggle('Welcome artwork').click()
  await toggle('Note title ornaments').click()
  await toggle('Callout frames').click()
  await toggle('Note corner illustration').click()
  await expect(toggle('Note corner motion')).toBeDisabled()
  await expect(toggle('Note corner motion')).toBeChecked()
  await toggle('Note corner illustration').click()
  await expect(toggle('Note corner motion')).toBeEnabled()
  await toggle('Note endpiece motion').click()
  const search = page.getByRole('searchbox', { name: 'Search settings' })
  await search.fill('Sidebar illustration motion')
  await toggle('Sidebar illustration motion').click()
  await expect.poll(storedSettings).toMatchObject({
    themeTitle: false, themeHeadings: true, themeCallouts: false, noteCorner: true, noteCornerMotion: true,
    sidebarIllustration: true, sidebarMotion: false, noteFooterMotion: false, themeWelcome: false
  })
  await treeItem('swing.md').click()
  await expect(title).toHaveCSS('background-image', 'none')
  await expect(heading).toHaveCSS('background-image', /data:image\/svg/)
  await expect(box).not.toHaveCSS('border-top-left-radius', '15px')
  await expect(corner).toBeVisible()
  await page.evaluate(() => window.stemma.settings.update({ noteCorner: false, themeHeadings: false, themeTitle: true }))
  await expect(corner).toBeHidden()
  await expect(note.locator('.cm-inline-title')).toHaveCSS('margin-right', '0px')
  await expect(title).toHaveCSS('background-image', /data:image\/svg/)
  await expect(heading).toHaveCSS('background-image', 'none')
  expect(await fs.readFile(path.join(workspace, 'swing.md'), 'utf8')).toBe(text)
})

test('the sidebar and endpiece can be hidden separately without changing a note', async () => {
  await page.evaluate(() => window.stemma.settings.update({ motion: 'off' }))
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  const content = editor('notes/hw1.md').locator('.editor-host > .cm-editor > .cm-scroller > .cm-content')
  const hasScene = () => page.locator('.file-tree > .sidebar-landscape').evaluate((el) => getComputedStyle(el).backgroundImage !== 'none')
  await expect.poll(hasScene).toBe(true)
  await expect(content).toHaveCSS('background-image', /data:image\/svg/)
  await page.evaluate(() => window.stemma.settings.update({ noteFooter: false, colorTheme: 'christmas' }))
  await expect(content).toHaveCSS('background-image', 'none')
  expect(await hasScene()).toBe(true)
  await page.evaluate(() => window.stemma.settings.update({ noteFooter: true, sidebarIllustration: false }))
  await expect.poll(hasScene).toBe(false)
  await expect(content).toHaveCSS('background-image', /data:image\/svg/)
  await page.evaluate(() => window.stemma.settings.update({ focusMode: true, sidebarIllustration: true }))
  await expect(content).toHaveCSS('background-image', 'none')
  expect(await hasScene()).toBe(false)
  expect(await fs.readFile(path.join(workspace, 'notes/hw1.md'), 'utf8')).toBe('# Homework 1\n\nNewton: $F = ma$\n')
})

test('code navigation follows edits, skips strings and gives space back in a narrow split', async () => {
  await fs.writeFile(path.join(workspace, 'jump.py'), '# Setup\ns = "def hidden():"\n\ndef position(t):\n    return t\n')
  await treeItem('jump.py').click()
  const code = editor('jump.py')
  const resize = (width: number) => code.locator('.editor-body').evaluate((el, w) => {
    el.style.width = w + 'px'
    el.style.flex = 'none'
  }, width)
  await resize(790)
  const nav = code.locator('.code-trail')
  await expect(nav).toBeVisible()
  await expect(nav.getByRole('button')).toHaveText(['01', '04'])
  expect(await nav.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await page.evaluate(() => window.stemma.settings.update({ themeCode: false }))
  await expect(code.locator('.code-context')).toHaveCSS('background-image', 'none')
  await nav.getByRole('button', { name: /position/ }).click()
  await expect(code.locator('.code-scope')).toHaveText('def position(t)')
  await page.keyboard.press('Enter')
  await expect(nav.getByRole('button')).toHaveText(['01', '05'])
  await nav.getByRole('button', { name: /Setup/ }).click()
  await expect(code.locator('.code-scope')).toHaveText('Top level')
  const toggle = code.locator('.code-navigation-toggle')
  await toggle.click()
  await expect(nav).toBeHidden()
  await expect.poll(async () => (await storedSettings()).codeNavigator).toBe(false)
  await toggle.click()
  await expect(nav).toBeVisible()
  await resize(420)
  await expect(nav).toBeHidden()
  await expect(toggle).toBeHidden()
  await resize(790)
  await expect(nav).toBeVisible()
  await page.evaluate(() => window.stemma.settings.update({ focusMode: true }))
  await expect(code.locator('.code-context')).toHaveCount(0)
  await expect(nav).toHaveCount(0)
})

test('each theme keeps the answer below a one-line exercise on the clicked line', async () => {
  test.setTimeout(90_000)
  const source = '> [!exercise] First %%has one%%\n\none\n\n> [!exercise] Second %%has two%%\n\ntwo\n\nLast line'
  await Promise.all(COLOR_THEMES.map((id) => fs.writeFile(path.join(workspace, id + '.md'), source)))
  for (const colorTheme of COLOR_THEMES) {
    await page.evaluate((colorTheme) => window.stemma.settings.update({ colorTheme }), colorTheme)
    await expect(page.locator('html')).toHaveAttribute('data-color-theme', colorTheme)
    const file = colorTheme + '.md'
    await treeItem(file).click()
    const note = editor(file)
    await expect(note.locator('.cm-exercise-badge')).toHaveText(['✓ Done', '✓ Done'])
    await note.getByText('two', { exact: true }).click()
    await page.keyboard.press('End')
    await page.keyboard.press('Backspace')
    await expect(note.locator('.cm-exercise-badge'), colorTheme).toHaveText(['✓ Done', '✓ Done before'])
    await expect(note.getByText('tw', { exact: true })).toBeVisible()
  }
})

test('search paths and primary actions stay legible in all palettes', async () => {
  test.slow()
  await treeItem('README.md').click()
  await page.locator('.search-button').click()
  const rows = page.locator('.quick-open-item')
  await expect(rows.nth(1)).toBeVisible()
  await rows.first().hover()
  const ratios = await page.evaluate(async (themes) => {
    // Composite the actual sRGB colors, including translucent row backgrounds.
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    function light(...layers: string[]): number {
      for (const layer of layers) {
        context.fillStyle = layer
        context.fillRect(0, 0, 1, 1)
      }
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((v) => {
        const c = v / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ratio = (fg: number, bg: number) => (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05)
    const action = document.createElement('button')
    action.className = 'primary-button'
    document.body.append(action)
    const results: Record<string, number> = {}
    for (const colorTheme of themes) {
      for (const theme of ['light', 'dark'] as const) {
        await window.stemma.settings.update({ theme, colorTheme, motion: 'off' })
        const root = document.documentElement.dataset
        const deadline = performance.now() + 3000
        while (root.theme !== theme || root.colorTheme !== colorTheme) {
          if (performance.now() > deadline) throw new Error('Theme did not apply')
          await new Promise(requestAnimationFrame)
        }
        const button = getComputedStyle(action)
        const name = colorTheme + ' ' + theme
        results[name + ' action'] = ratio(light(button.color), light(button.backgroundColor))
        const box = document.querySelector('.quick-open')!
        const surface = getComputedStyle(box).backgroundColor
        const item = box.querySelector('.quick-open-item[aria-selected=true]')!
        const ink = getComputedStyle(item.querySelector('.quick-open-detail')!).color
        const detail = box.querySelector('.quick-open-item:not([aria-selected=true]) .quick-open-detail')!
        results[name + ' path'] = ratio(light(getComputedStyle(detail).color), light(surface))
        results[name + ' selected'] = ratio(light(ink), light(surface, getComputedStyle(item).backgroundColor))
      }
    }
    action.remove()
    return results
  }, COLOR_THEMES)
  for (const [role, ratio] of Object.entries(ratios)) expect(ratio, role).toBeGreaterThanOrEqual(4.5)
})
