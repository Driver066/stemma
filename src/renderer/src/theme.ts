import { useSyncExternalStore } from 'react'
import { illustrationCss } from './illustrations/theme'
import { createChannel } from './events'
import { getSettings, subscribeSettings, updateSettings } from './settings'
import type { ColorTheme, Look } from '../../shared/colorThemes'
import { THEME_DECORATIONS } from '../../shared/settings'
import { textColorCss } from '../../shared/textColors'
import { colorThemeCss, lookColors, themesByLook } from '../../shared/colorThemes'
import { DEFAULT_MONO_STACK, DEFAULT_PROSE_STACK, fontStacks } from '../../shared/fonts'

/**
 * Whether the app looks light or dark. The main process also hands the choice
 * to Electron, which makes the window's controls, menus and web pages follow;
 * the app's own styles take it from `data-theme` on the page instead of from
 * `prefers-color-scheme`, so they follow the setting on every system.
 */

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

const previewChange = createChannel<void>()
let preview: ColorTheme | null = null

/** Preview in this window only. Clearing it always reveals the latest saved colors. */
export function previewColorTheme(id: ColorTheme | null): void {
  if (preview === id) return
  preview = id
  previewChange.publish()
}

/** The temporary preview takes precedence over the saved palette, including during motion. */
export function activeColorTheme(look: Look): ColorTheme {
  return preview ?? themesByLook(getSettings())[look]
}

/** A shared palette goes to both looks. Picking for one leaves the other alone. */
export function pickColorTheme(id: ColorTheme, look?: Look): void {
  void updateSettings(look === 'dark' ? { darkColorTheme: id } : look === 'light' ? { colorTheme: id } : { colorTheme: id, darkColorTheme: null })
}

/** Whether the app is in its dark look now. */
export function isDarkTheme(): boolean {
  const theme = getSettings().theme
  return theme === 'system' ? systemDark.matches : theme === 'dark'
}

/** Calls `listener` whenever the look may have changed. */
export function subscribeTheme(listener: () => void): () => void {
  const unsubscribe = subscribeSettings(listener)
  const stopPreview = previewChange.subscribe(listener)
  systemDark.addEventListener('change', listener)
  return () => {
    unsubscribe()
    stopPreview()
    systemDark.removeEventListener('change', listener)
  }
}

/** Whether the app is in its dark look. Updates live. */
export function useDarkTheme(): boolean {
  return useSyncExternalStore(subscribeTheme, isDarkTheme)
}

/** Whether PDFs open with their pages inverted, as the settings ask in the dark look. */
export function invertsPdfs(): boolean {
  return isDarkTheme() && getSettings().pdfInvertDark
}

/** Whether drawing boards open dark: in the dark look, unless the settings keep them light. */
export function drawsDark(): boolean {
  return isDarkTheme() && !getSettings().drawingLightInDark
}

/**
 * The app's look and the setting for drawing boards together, which
 * changes whenever either does, even when boards open as they did before.
 */
export function drawingLook(): string {
  return `${isDarkTheme() ? 'dark' : 'light'}:${getSettings().drawingLightInDark}`
}

/** Whether the structure editor opens dark: in the dark look, unless the settings keep it light. */
export function structuresDark(): boolean {
  return isDarkTheme() && !getSettings().structureLightInDark
}

/** As drawingLook, for the structure editor. */
export function structureLook(): string {
  return `${isDarkTheme() ? 'dark' : 'light'}:${getSettings().structureLightInDark}`
}

function mark(): void {
  const root = document.documentElement.dataset
  const look = isDarkTheme() ? 'dark' : 'light'
  const themes = themesByLook(getSettings())
  if (preview) themes[look] = preview
  // Hover and selection fades would otherwise leave controls in the old
  // palette. Remember transitions already in flight so they can continue.
  const switching = themeColors.isConnected && (root.theme !== look || root.colorTheme !== themes[look])
  const before = switching ? new Set(document.getAnimations()) : null
  if (!illustrations.isConnected || switching) {
    illustrations.textContent = illustrationCss(themes[look], look)
  }
  const settings = getSettings()
  const { focusMode, sidebarIllustration, noteFooter, noteCorner } = settings
  for (const key of THEME_DECORATIONS) {
    if (root[key] !== String(settings[key])) root[key] = String(settings[key])
  }
  const corner = String(noteCorner && !focusMode)
  if (root.noteCorner !== corner) root.noteCorner = corner
  const sidebar = String(sidebarIllustration && !focusMode)
  const footer = String(noteFooter && !focusMode)
  if (root.sidebarIllustration !== sidebar) root.sidebarIllustration = sidebar
  if (root.noteFooter !== footer) root.noteFooter = footer
  if (root.focusMode !== String(focusMode)) root.focusMode = String(focusMode)
  if (root.theme !== look) root.theme = look
  // The theme of the look shown now, which the light and the dark look may take from different themes.
  if (root.colorTheme !== themes[look]) root.colorTheme = themes[look]
  const css = colorThemeCss(themes, getSettings().styleColors, getSettings().latexColors)
  if (themeColors.textContent !== css) themeColors.textContent = css
  // The fonts chosen in the settings, over the theme's.
  const theme = lookColors(themes, look)
  // Whether notes have a pattern behind them in this look (styles.css).
  const pattern = String(settings.themePaper && Boolean(theme['note-pattern']))
  if (root.notePattern !== pattern) root.notePattern = pattern
  const { fonts, wenkaiBoldStroke } = getSettings()
  const stacks = fontStacks(fonts, theme['font-prose'] ?? DEFAULT_PROSE_STACK, theme['font-mono'] ?? DEFAULT_MONO_STACK)
  const stroke = `${wenkaiBoldStroke}em`
  const heading = fonts.heading === 'text' ? fonts.cjk : fonts.heading
  const style = document.documentElement.style
  for (const [name, value] of [
    ['--font-prose', stacks.prose],
    ['--font-heading', stacks.heading],
    ['--font-mono', stacks.mono],
    ['--wenkai-bold-stroke', fonts.cjk === 'wenkai' ? stroke : null],
    ['--wenkai-heading-stroke', heading === 'wenkai' ? stroke : null]
  ] as const) {
    if (value === null) style.removeProperty(name)
    else if (style.getPropertyValue(name) !== value) style.setProperty(name, value)
  }
  // Previews of PDF pages follow the setting; a PDF's tab can also be switched by itself.
  const invert = String(invertsPdfs())
  if (root.pdfInvert !== invert) root.pdfInvert = invert
  // How wide the tabs above the editor are.
  const tabWidth = getSettings().tabWidth
  if (root.tabWidth !== tabWidth) root.tabWidth = tabWidth
  // Whether brackets in math take the colors of their levels (styles.css).
  const rainbow = String(getSettings().rainbowBrackets)
  if (root.rainbowBrackets !== rainbow) root.rainbowBrackets = rainbow

  // Finish only color transitions started by this change, before the first
  // paint. In particular the timer's stroke-dashoffset keeps moving.
  if (before) {
    for (const animation of document.getAnimations()) {
      if (!(animation instanceof CSSTransition) || before.has(animation)) continue
      if (/^(color|.+-color|fill|stroke|box-shadow|text-shadow)$/.test(animation.transitionProperty)) animation.finish()
    }
  }
}

// The colors of the color theme, and those chosen in the settings over it.
// After the colors of text below, so that a theme's hues of those win.
const illustrations = document.createElement('style')
illustrations.dataset.stemma = 'illustrations'
const themeColors = document.createElement('style')
themeColors.dataset.stemma = 'color-theme'

mark()
subscribeTheme(mark)

// The colors text in a note is given, for each look.
const textColors = document.createElement('style')
textColors.dataset.stemma = 'text-colors'
textColors.textContent = textColorCss()
document.head.append(textColors)
document.head.append(themeColors, illustrations)
