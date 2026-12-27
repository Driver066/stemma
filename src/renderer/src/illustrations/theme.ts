import { colorThemeInfo, type ColorTheme, type Look } from '../../../shared/colorThemes'
import { emblem, landscape, tailpiece, workspaceDrawings } from './art'
import { titleCorner } from './corner'

// Standalone SVG images have a separate document, so IDs in gradients don't
// collide across split panes. Only built-in colors and shapes enter the images.
// Neither the note nor the settings file supplies markup or URLs.
function paintFor(theme: ColorTheme, look: Look): (drawing: string) => string {
  const dark = look === 'dark'
  const palette = colorThemeInfo(theme)[look]
  const accent = palette.accent ?? (dark ? '#7ea4f5' : '#3565c9')
  const colors: Record<string, string> = {
    acc: accent,
    mid: accent + '80',
    soft: palette['text-muted'] ?? (dark ? '#a09c92' : '#6f6c64'),
    paper: palette.surface ?? (dark ? '#232221' : '#ffffff'),
    orange: palette['icon-orange'] ?? (dark ? '#ffd08b' : '#a35817'),
    tip: palette['icon-teal'] ?? accent,
    fn: palette['syntax-function'] ?? accent,
    purple: palette['icon-purple'] ?? accent,
    pink: palette['icon-pink'] ?? accent
  }
  return (drawing) => drawing.replace(/var\(--(\w+)\)/g, (_, key: string) => colors[key]).replaceAll('currentColor', accent)
}

function imageFor(theme: ColorTheme, look: Look): (drawing: string) => string {
  const paint = paintFor(theme, look)
  return (drawing) => 'url("data:image/svg+xml,' + encodeURIComponent(paint(drawing)) + '")'
}

export type Illustration = 'corner' | 'sidebar' | 'footer'

export function illustrationSvg(place: Illustration, theme: ColorTheme, look: Look): string {
  const draw = { corner: titleCorner, sidebar: landscape, footer: tailpiece }[place]
  return paintFor(theme, look)(draw(theme, look === 'dark'))
}

export function sampleIcon(theme: ColorTheme, look: Look): string {
  return imageFor(theme, look)(emblem(theme, look === 'dark'))
}

export function sampleLandscape(theme: ColorTheme, look: Look): string {
  return imageFor(theme, look)(landscape(theme, look === 'dark'))
}

export function illustrationCss(theme: ColorTheme, look: Look): string {
  const image = imageFor(theme, look)
  const declarations = Object.entries(workspaceDrawings(theme, look === 'dark')).map(
    ([name, drawing]) => '--art-' + name + ': ' + image(drawing) + ';'
  )
  return `:root:not(.print-page) { ${declarations.join(' ')} }`
}
