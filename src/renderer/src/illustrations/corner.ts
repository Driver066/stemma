import type { ColorTheme } from '../../../shared/colorThemes'
import {
  apple,
  burst,
  cloud,
  dash,
  dot,
  el,
  fade,
  fill,
  flake,
  flower,
  g,
  grad,
  leaf,
  line,
  path,
  plane,
  rect,
  star,
  strokes,
  svg
} from './vector'

// Attach each moving part to its drawing. The same groups are inert in
// static images, and don't depend on the order of the other shapes.
const part = (name: string, drawing: string) => `<g data-part="${name}">${drawing}</g>`

// Letter the year as paths. A standalone SVG can't count on the editor's fonts,
// and a fallback with wider numerals would run into the sparks.
function newYear(dark: boolean): string {
  const gold = dark ? '#ffda90' : '#a8631b'
  const two = path(
    'M.4 4.6C.8 1.7 2.8 0 5.7 0C8.6 0 10.4 1.7 10.4 4.2C10.4 7.5 7.2 9.5 2.7 14H8.2Q9.9 14 10.6 12H11.3L10.3 16H0V15.2C4.1 10.5 7.8 7.9 7.8 4.5C7.8 2.5 6.8 1.4 4.9 1.4Q2.3 1.4 1.2 4.8Z',
    gold
  )
  const zero = path(
    'M5.6 0C13.2 0 12.8 16.3 5.4 16.3C-2 16.3 -1.7 0 5.6 0ZM5.6 1C1.6 1 1.4 15.3 5.4 15.3C9.5 15.3 9.5 1 5.6 1Z',
    gold
  )
  const seven = path('M.9 .3H11.2V1.2L4 16H1.4L9.4 2.4H3Q1.4 2.4 .7 4.3H0Z', gold)
  return (
    part('bloom', burst(93, 20.5, 18.8, gold, dark ? '#ffeeb4' : '#dd9444', 16)) +
    part('west', star(15, 30, 4.3, gold)) +
    part('south', star(86, 50, 3.8, gold)) +
    part('east', star(102, 41, 3, dark ? '#cacaff' : '#666ca8')) +
    dot(17, 45, 1.35, gold) +
    '<g transform="translate(27.5 27.5) skewX(-11)">' +
    two +
    g(13, 0, 1, 0, zero) +
    g(26, 0, 1, 0, two) +
    g(39, 0, 1, 0, seven) +
    '</g>' +
    path('M24 50Q49 46 75 48.7L75 49.8Q51 48.2 24 50.7Z', gold)
  )
}

function christmas(dark: boolean): string {
  const gold = dark ? '#facf84' : '#b77524'
  const pine = dark ? '#9ee2cf' : '#33806b'
  return (
    part('gold', line('M33 0V23', gold, 1.1) + star(33, 25, 6.9, gold, 5)) +
    part('ice', line('M97 0V16', gold, 1.1) + part('snow', flake(97, 24, 0.93, pine))) +
    part(
      'red',
      line('M70 0V31', gold, 1.1) +
        rect(66, 29, 8, 5, gold, 0.7) +
        grad('bauble', dark ? ['#ff9480', '#de4948', '#bb3244'] : ['#db4c4c', '#bd3042', '#9c2341']) +
        dot(70, 43, 10.9, fill('bauble')) +
        line('M59.7 41Q70 47 80.3 41M61 47Q70 52 79 47', '#ffdc9d', 1.35) +
        part('shine', dot(66, 37, 1.55, '#ffe0b2'))
    ) +
    part('west', star(12, 41, 3.4, gold)) +
    part('east', star(48, 48, 4.2, pine)) +
    dot(51, 19, 1.75, gold) +
    dot(102, 44, 1.5, gold)
  )
}

function flight(dark: boolean): string {
  const blue = dark ? '#a3caff' : '#4375c7'
  const mist = dark ? '#454f69' : '#d7e5f9'
  return (
    (dark
      ? part('north', star(46, 14, 4.4, '#ffda8c')) + star(96, 41, 3, blue) + dot(32, 21, 1.2, blue)
      : dot(42, 20, 7.2, '#ffc660')) +
    part('cloud', cloud(36, 29, 0.34, mist)) +
    cloud(91, 51, 0.37, mist) +
    part('trail', dash('M7 48C29 57 53 34 39 33C26 33 33 59 66 36', blue, 1.35, '3 3.4')) +
    part('plane', plane(82, 26, 0.5, -8, blue, dark ? '#dfeaff' : '#a9ceff', dark ? '#5476bc' : '#274b97')) +
    part('wind', line('M55 24l8 -3M59 18l11 -3', blue, 1.15))
  )
}

function peaks(dark: boolean): string {
  const ice = dark ? '#d6d2ff' : '#e3fbff'
  const face = dark ? '#817bc1' : '#6ab8cf'
  const shadow = dark ? '#535794' : '#278399'
  const gold = dark ? '#ffca84' : '#e99c4d'
  return (
    (dark
      ? line('M14 31L32 15L44 21L60 9', '#ab9bd0', 0.85) +
        part('star1', star(14, 31, 2.7, ice)) +
        part('star2', star(32, 15, 4.6, gold)) +
        part('star3', star(44, 21, 2.9, ice)) +
        part('star4', star(60, 9, 3.1, gold))
      : dot(44, 26, 10.5, gold) + part('cloud', cloud(29, 32, 0.38, '#badfe9'))) +
    path('M8 46L34 29L50 40L73 13L94 37L99 33L110 46Z', face) +
    path('M24 46L34 29L39 42L73 13L66 33L57 35L51 46ZM86 46L99 33L96 41L110 46Z', shadow) +
    path('M51 32L73 13L89 32L77 25L73 30L71 22L64 30L61 28ZM26 34L34 29L40 33L34 32L32 35Z', ice) +
    line('M23 49H61M72 49H96M42 53H80', face, 1.35) +
    part('sunlight', line('M31 50H46M36 53H42', gold, 1.45)) +
    part('bird', strokes(95, 20, 0.51, shadow))
  )
}

function bamboo(dark: boolean): string {
  const ink = dark ? '#cbc5ad' : '#3c4541'
  const wash = dark ? '#999681' : '#848779'
  return (
    dot(31, 30, 10, dark ? '#eed6a1' : '#bd4736') +
    part('high', strokes(14, 24, 0.69, ink)) +
    part('low', strokes(23, 16, 0.42, ink)) +
    fade(0.58, line('M9 42H33M21 45H50M15 48H26', wash, 0.8)) +
    part(
      'stem',
      path('M108 6Q92 23 49 33Q85 27 110 9ZM82 23Q74 17 59 18Q72 15 84 22Z', ink) +
        part(
          'leaves',
          path(
            'M100 15Q92 24 102 39Q103 24 100 15ZM84 22Q76 32 81 53Q89 35 84 22ZM69 28Q54 31 47 46Q65 40 69 28ZM69 17Q54 9 42 16Q54 18 69 17Z',
            ink
          )
        ) +
        part(
          'wash',
          path(
            'M97 17Q86 22 85 43Q94 34 97 17ZM79 24Q65 32 61 52Q75 43 79 24ZM63 18Q52 17 47 25Q57 24 63 18ZM89 20Q77 18 73 8Q85 9 89 20Z',
            wash
          )
        )
    )
  )
}

function kitten(dark: boolean): string {
  const fur = dark ? '#bbb5f5' : '#aca3eb'
  const cream = '#fff2df'
  const pink = '#fbadc5'
  const ink = '#433956'
  const book = (x: number, y: number, w: number, color: string) =>
    rect(x, y, w, 8, color, 3.5) + rect(x + 5, y + 2, w - 4, 4, cream, 1.8)
  return (
    part('west', star(16, 24, 5.1, dark ? '#f9db94' : '#eea34d')) +
    part('east', star(87, 18, 3.9, fur)) +
    part('tail', line('M72 36C95 51 107 23 95 24Q92 24 92 27', fur, 6.4)) +
    part('tip', dot(92, 27, 3.3, cream)) +
    book(24, 46, 69, dark ? '#69bcb6' : '#6caeae') +
    book(18, 38, 64, '#e68bac') +
    path('M70 44H77L79 57L75 54L72 57Z', '#e7a458') +
    part('back', el(65, 31, 19, 8.5, fur)) +
    part('ear', path('M27 30L29 11Q30 8 40 18Q47 16 53 18Q63 9 64 12L66 30Z', fur)) +
    part('pink', path('M31 22L32 15L37 20ZM55 20L61 15L62 23Z', pink)) +
    el(46.5, 29, 19.5, 11.5, fur) +
    el(46.5, 34.3, 10, 6.5, cream) +
    (dark
      ? part('sleep', line('M35 28q2.5 3.6 5 0M53 28q2.5 3.6 5 0', ink, 1.45))
      : part('leftEye', el(38, 28, 1.55, 2.05, ink)) + part('rightEye', el(55, 28, 1.55, 2.05, ink))) +
    line('M43 32.5q1.7 2.7 3.5 0q1.7 2.7 3.5 0', ink, 1.2) +
    el(34, 32, 2.9, 1.7, pink) +
    el(59, 32, 2.9, 1.7, pink) +
    el(34, 40, 5, 3.3, cream) +
    el(60, 40, 5, 3.3, cream) +
    line('M25 31l-3 -1M26 33l-4 1M67 31l4 -1M67 33l5 1', ink, 0.95)
  )
}

function rose(dark: boolean): string {
  const gold = dark ? '#ffdaae' : '#e69a58'
  const petal = dark ? '#f4aab9' : '#d47385'
  const green = dark ? '#8cc8c1' : '#39798a'
  return (
    (dark
      ? path('M73 8A15 15 0 1 0 89 29A14 14 0 0 1 73 8Z', gold) + part('north', star(81, 16, 3.3, gold))
      : dot(75, 22, 12.6, gold) + part('cloud', line('M56 24H69M61 27H74', '#ffecc7', 1.4))) +
    part('west', star(41, 18, 4.6, gold)) +
    star(99, 13, 3.2, petal) +
    dot(30, 27, 1.3, petal) +
    line('M12 45C42 61 91 47 105 23', green, 1.45) +
    leaf(35, 51, 0.85, -90, green) +
    leaf(47, 50, 0.65, -31, green) +
    leaf(61, 48, 0.7, 66, green) +
    leaf(88, 39, 0.66, 30, green) +
    leaf(98, 31, 0.61, -35, green) +
    part('flower1', flower(39, 44, 0.97, 9, petal, '#ffe1a0')) +
    part('flower2', flower(60, 44, 0.69, 30, dark ? '#dac5ee' : '#ab8abd', gold)) +
    part('flower3', flower(90, 35, 0.72, -8, petal, '#ffe1a0')) +
    part('petal', g(20, 36, 1, -34, el(0, 0, 3, 1.45, petal)))
  )
}

function orbit(dark: boolean): string {
  const chalk = dark ? '#b7ebe0' : '#316c91'
  const gold = dark ? '#ffdb92' : '#e99844'
  const red = dark ? '#ff9684' : '#d76253'
  return (
    part('trail', dash('M6 49Q27 54 41 35T84 12', chalk, 1.2, '2 3.6')) +
    g(
      73,
      34,
      1,
      -18,
      line('M-33 0A33 6.7 0 1 1 33 0', chalk, 1.4) +
        dot(0, 0, 15, gold) +
        path('M-15 0H15Q13 15 0 15T-15 0', dark ? '#e69a62' : '#c87245') +
        line('M-10 -8Q-4 -5 10 -8M-33 0C-33 10 33 10 33 0', chalk, 1.55) +
        dot(23, 5, 2.6, chalk)
    ) +
    part(
      'rocket',
      g(
        32,
        28,
        0.9,
        44,
        path('M-4 0Q-12 2 -10 12L-4 8H4L10 12Q12 3 4 0Z', red) +
          path('M-4 9Q-8 -6 0 -15Q8 -6 4 9Z', chalk) +
          dot(0, -2, 2.8, 'var(--paper)') +
          part('flame', path('M-2 11L0 19L2 11Z', gold))
      )
    ) +
    star(13, 18, 4, gold) +
    part('star', star(97, 16, 4.3, chalk)) +
    star(43, 51, 3, red)
  )
}

function drafting(dark: boolean): string {
  const blue = dark ? '#9fe0ff' : '#31629d'
  const accent = dark ? '#ffc871' : '#c37532'
  return (
    fade(0.65, line('M15 33L83 4M32 4L101 34M16 31L84 59M32 58L102 29M58 4V59M23 18V48M93 18V48', blue, 0.65)) +
    path('M32 20L58 9L84 20V43L58 54L32 43Z', 'var(--paper)') +
    fade(0.2, path('M58 31L84 20V43L58 54Z', blue)) +
    fade(0.1, path('M32 20L58 9L84 20L58 31Z', blue)) +
    dash('M32 43L58 32L84 43M58 32V9', blue, 0.95, '2 2.4') +
    line('M32 20L58 9L84 20V43L58 54L32 43ZM32 20L58 31L84 20M58 31V54', blue, 1.45) +
    '<ellipse cx="58" cy="20" rx="10" ry="4" fill="none" stroke="' +
    blue +
    '" stroke-width="1.2"/>' +
    line('M19 20H27M19 43H27M21 20V43M19 24L21 20L23 24M19 39L21 43L23 39M86 11H99M92 5V17', accent, 1.2) +
    part('center', dot(58, 31, 2.2, accent))
  )
}

function laboratory(dark: boolean): string {
  const rim = dark ? '#f1c48e' : '#276d70'
  const fluid = dark ? '#e79a48' : '#66bfb3'
  const glass = dark ? '#734632' : '#d3eae5'
  const herb = dark ? '#abe1b4' : '#327c68'
  return (
    line('M21 54H101', rim, 1.15) +
    line('M77 31Q80 16 95 13M79 24Q83 30 99 24', herb, 1.3) +
    leaf(78, 27, 0.75, -93, herb) +
    leaf(88, 27, 0.79, 67, herb) +
    leaf(92, 26, 0.63, 7, herb) +
    flower(96, 13, 0.83, 14, dark ? '#f5d89a' : '#e59a4b', '#fff1ca') +
    rect(67, 33, 23, 20.5, glass, 4.5) +
    rect(72, 29, 13, 6, glass) +
    rect(71, 29, 15, 3, rim, 1.5) +
    rect(70, 37.5, 17, 11, '#fff4db', 1.5) +
    leaf(75, 45, 0.4, 0, herb) +
    path('M37 15H51V25A15.4 15.4 0 1 1 37 25Z', glass) +
    part('fluid', path('M30 35C39 30 46 40 58 35A14.1 14.1 0 1 1 30 35Z', fluid)) +
    line('M37 16V25A15.4 15.4 0 1 0 51 25V16M36 15H52', rim, 1.65) +
    line('M34 34Q32 38 35 42', '#fff9df', 2.2) +
    part('air1', dot(46, 41, 2, '#fff4d3')) +
    part('air2', dot(50, 37, 1.15, '#fff4d3')) +
    part('air3', dot(45, 9, 2.7, fluid)) +
    part('air4', dot(54, 5, 1.6, rim)) +
    star(21, 26, 4.8, fluid) +
    part('star', star(63, 17, 2.6, rim))
  )
}

function fruit(dark: boolean): string {
  const stem = dark ? '#e3a882' : '#795139'
  const green = dark ? '#96ba77' : '#5a8339'
  const honey = dark ? '#ffe79a' : '#efab2e'
  const insect = g(
    27,
    29,
    0.92,
    -19,
    part('leftWing', el(-3, -5, 3.5, 5.6, dark ? '#b4caca' : '#a9d5d8')) +
      part('rightWing', el(3, -5, 3.6, 5, dark ? '#d8e1d4' : '#c5e5df')) +
      el(0, 1, 7, 5, honey) +
      dot(5.5, 0, 3.7, '#694231') +
      (dark ? '' : line('M-2 -3.4V5.4M1 -3.4V5.4', '#694231', 1.65))
  )
  const glow = (x: number, y: number, r: number) => dot(x, y, r, fill('halo')) + dot(x, y, 1.7, honey)
  return (
    line('M48 12Q72 22 106 11M89 16L82 30M59 16L62 24', stem, 1.8) +
    leaf(62, 17, 0.83, -112, green) +
    leaf(71, 17, 0.78, -10, green) +
    leaf(89, 16, 0.97, 85, green) +
    apple(60, 26, 1.27, 13, green, dark ? '#ec7856' : '#cb4830') +
    leaf(84, 26, 0.78, -52, green) +
    apple(83, 34, 0.91, -13, green, dark ? '#c75847' : '#ef894d') +
    (dark
      ? grad('halo', ['#ffdb669c', '#edb73700'], true) +
        part('glow1', glow(23, 31, 19)) +
        part('glow2', glow(44, 14, 9)) +
        part('glow3', glow(103, 40, 8)) +
        part('glow4', glow(37, 49, 10))
      : part('trail', dash('M8 43C27 55 35 34 20 39S34 57 48 43', stem, 1.1, '2 3')) +
        part('star', star(99, 42, 4, honey))) +
    part('insect', insect)
  )
}

const corners: Record<ColorTheme, (dark: boolean) => string> = {
  stemma: flight,
  glacier: peaks,
  paper: bamboo,
  catppuccin: kitten,
  'rose-pine': rose,
  graph: orbit,
  blueprint: drafting,
  porcelain: laboratory,
  orchard: fruit,
  christmas,
  'new-year-2027': newYear
}

export function titleCorner(theme: ColorTheme, dark: boolean): string {
  return svg('corner', '0 0 114 62', corners[theme](dark))
}
