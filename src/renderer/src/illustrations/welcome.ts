import type { ColorTheme, Look } from '../../../shared/colorThemes'

// Vite resolves URLs at build time. The window only loads images it displays.
const paintings = import.meta.glob<string>('./welcome/*.webp', { eager: true, query: '?url', import: 'default' })

export function welcomeArt(theme: ColorTheme, look: Look, screen: 'home' | 'guide'): string {
  return paintings[`./welcome/${theme}-${look}${screen === 'guide' ? '-guide' : ''}.webp`]
}
