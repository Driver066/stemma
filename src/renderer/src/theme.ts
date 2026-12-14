import { useSyncExternalStore } from 'react'
import { getSettings, subscribeSettings } from './settings'
import { textColorCss } from '../../shared/textColors'
import { colorThemeCss } from '../../shared/colorThemes'

/**
 * Whether the app looks light or dark. The main process also hands the choice
 * to Electron, which makes the window's controls, menus and web pages follow;
 * the app's own styles take it from `data-theme` on the page instead of from
 * `prefers-color-scheme`, so they follow the setting on every system.
 */

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

/** Whether the app is in its dark look now. */
export function isDarkTheme(): boolean {
  const theme = getSettings().theme
  return theme === 'system' ? systemDark.matches : theme === 'dark'
}

/** Calls `listener` whenever the look may have changed. */
export function subscribeTheme(listener: () => void): () => void {
  const unsubscribe = subscribeSettings(listener)
  systemDark.addEventListener('change', listener)
  return () => {
    unsubscribe()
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
  if (root.theme !== look) root.theme = look
  const { colorTheme, styleColors } = getSettings()
  if (root.colorTheme !== colorTheme) root.colorTheme = colorTheme
  const css = colorThemeCss(colorTheme, styleColors)
  if (themeColors.textContent !== css) themeColors.textContent = css
  // Previews of PDF pages follow the setting; a PDF's tab can also be switched by itself.
  const invert = String(invertsPdfs())
  if (root.pdfInvert !== invert) root.pdfInvert = invert
  // How wide the tabs above the editor are.
  const tabWidth = getSettings().tabWidth
  if (root.tabWidth !== tabWidth) root.tabWidth = tabWidth
}

// The colors of the color theme, and those chosen in the settings over it.
// After the colors of text below, so that a theme's hues of those win.
const themeColors = document.createElement('style')
themeColors.dataset.stemma = 'color-theme'

mark()
subscribeTheme(mark)

// The colors text in a note is given, for each look.
const textColors = document.createElement('style')
textColors.dataset.stemma = 'text-colors'
textColors.textContent = textColorCss()
document.head.append(textColors)
document.head.append(themeColors)
