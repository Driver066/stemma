import type { ColorTheme } from '../../../shared/colorThemes'

type Draw = (progress: number, strength: number) => void
type Parts = Record<string, SVGGElement>
type Landscape = (svg: SVGSVGElement, parts: Parts, dark: boolean) => Draw

// Seconds for a single gesture. A frame at either end of the gesture, or
// with zero strength, matches the static background exactly.
export const sceneTimes: Record<ColorTheme, { sidebar: number; footer: number }> = {
  catppuccin: { sidebar: 5.8, footer: 2.75 },
  christmas: { sidebar: 5.35, footer: 3 },
  'new-year-2027': { sidebar: 5.65, footer: 2.4 },
  'rose-pine': { sidebar: 5.45, footer: 3.1 },
  paper: { sidebar: 5.5, footer: 3.45 },
  orchard: { sidebar: 5.63, footer: 3.24 },
  glacier: { sidebar: 5.34, footer: 2.94 },
  stemma: { sidebar: 4.9, footer: 2.86 },
  graph: { sidebar: 4.95, footer: 3.14 },
  porcelain: { sidebar: 5.14, footer: 2.93 },
  blueprint: { sidebar: 4.8, footer: 2.97 }
}

export function sceneFrames(svg: SVGSVGElement, place: 'sidebar' | 'footer', theme: ColorTheme, dark: boolean): Draw {
  const draw = place === 'footer' ? foot(svg, theme, dark) : landscape(svg, theme, dark)
  const duration = sceneTimes[theme][place]
  return (seconds, strength) => draw(clamp(seconds / duration), strength)
}

let glowId = 0
const clamp = (x: number) => Math.min(1, Math.max(0, x)),
  tau = Math.PI * 2
const ease = (x: number) => (1 - Math.cos(Math.PI * clamp(x))) * 0.5
const ramp = (x: number, a = 0, b = 1) => ease((x - a) / (b - a))
const swell = (t: number, a = 0, b = 0.42, c = 1) => (t < b ? ramp(t, a, b) : 1 - ramp(t, b, c))
const localTime = (t: number, start: number, len: number) => clamp((t - start) / len)
const wave = (t: number) => Math.sin(tau * t)
const ns = 'http://www.w3.org/2000/svg'
function add<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attr: Record<string, number | string> = {}) {
  const el = document.createElementNS(ns, tag)
  for (const [k, v] of Object.entries(attr)) el.setAttribute(k, String(v))
  parent.append(el)
  return el
}

function pack(nodes: Element[]) {
  const g = document.createElementNS(ns, 'g')
  nodes[0].before(g)
  g.append(...nodes)
  return g
}
const beforeMotion = new WeakMap<Element, string>()

function transform(el: Element, x = 0, y = 0, a = 0, cx = 0, cy = 0, sx = 1, sy = sx) {
  if (!beforeMotion.has(el)) beforeMotion.set(el, el.getAttribute('transform') || '')
  const start = beforeMotion.get(el)!
  let val = ''
  if (x || y) val = 'translate(' + x + ' ' + y + ') '
  if (a) val += 'rotate(' + a + ' ' + cx + ' ' + cy + ') '
  if (sx !== 1 || sy !== 1)
    val += 'translate(' + cx + ' ' + cy + ') scale(' + sx + ' ' + sy + ') translate(' + -cx + ' ' + -cy + ') '
  el.setAttribute('transform', val + start)
}
const fade = (el: Element, p: number) => el.setAttribute('opacity', String(clamp(p)))
const line = (el: Element, d: string, c: string, w: number) =>
  add(el, 'path', { d, stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', fill: 'none' })
const dot = (el: Element, cx: number, cy: number, r: number, fill: string) => add(el, 'circle', { cx, cy, r, fill })
const first = (el: Element) => el.firstElementChild!
const children = (el: Element) => Array.from(el.children)
const coordinate = (el: Element, key: string) => Number(el.getAttribute(key))

function glow(svg: Element, x: number, y: number, r: number, col: string, core = 0, points = false) {
  const id = 'flare' + ++glowId
  const rg = add(add(svg, 'defs'), 'radialGradient', { id })
  for (const [offset, o] of [
    [0, 1],
    [0.23, 0.72],
    [0.55, 0.26],
    [1, 0]
  ])
    add(rg, 'stop', { offset, 'stop-color': col, 'stop-opacity': o })
  const layer = add(svg, 'g')
  dot(layer, x, y, r, 'url(#' + id + ')')
  if (core) dot(layer, x, y, core, '#fffcea')
  if (points) {
    const stars = add(layer, 'g', { transform: 'translate(' + x + ' ' + y + ') scale(' + r * 0.6 + ')' })
    add(stars, 'path', {
      d: 'M0 -1C.08 -.21 .12 -.1 .82 0C.13 .1 .1 .2 0 1C-.1 .2 -.13 .1 -.82 0C-.12 -.1 -.08 -.21 0 -1',
      fill: '#fffde2'
    })
  }
  fade(layer, 0)
  return (p: number, dx = 0, dy = 0, k = 1) => {
    fade(layer, p)
    transform(layer, dx, dy, 0, x, y, k * (0.62 + 0.38 * p))
  }
}
const twirl = (node: Element, x: number, y: number, k: number, scale = 0.42) => transform(node, 0, 0, k * 14, x, y, 1 + scale * k)

function ripple(paths: Element[]) {
  const pool = paths.map((el) => {
    const [x, y, len] = el.getAttribute('d')!.slice(1).split(/h|\s/).map(Number)
    return [el, x + len / 2, y] as const
  })
  return (t: number, p: number, amp = 1) =>
    pool.forEach(([n, x, y], i) => {
      const q = y * 0.052 + x * 0.007
      const w = wave(q - t * 1.8)
      transform(n, amp * p * w * (i % 2 === 0 ? 3 : 2), p * 0.55 * wave(t - q), 0, x, y, 1 + 0.26 * p * wave(q - t * 2.4), 1)
      fade(n, 1 - p * (0.23 - 0.23 * wave(q - 2 * t)))
    })
}

function birds(nodes: Element[], dir = 1): Draw {
  return (t, m) =>
    nodes.forEach((b, i) => {
      const q = localTime(t, 0.065 * i, 1 - 0.065 * (nodes.length - 1)),
        k = m * swell(q, 0, 0.48, 1)
      const f = wave(2.2 * q + i * 0.24) * k
      transform(b, dir * (8 + i * 1.8) * k, -(4 + i * 0.5) * k, 6 * f)
      b.firstElementChild!.setAttribute('d', `M-8 ${1 + f * 3}Q-4 ${-2 + f * 2.5} 0 3Q3 ${-3 + f * 3} 9 ${-4 + f * 5}`)
    })
}

function tracer(root: Element, d: string, color: string, w: number, span: number, hot: number): Draw {
  const seg = line(root, d, color, w),
    len = seg.getTotalLength()
  seg.setAttribute('stroke-dasharray', span + ' ' + (len + span))
  const glowDot = glow(root, 0, 0, hot * 3.5, color, hot * 0.65, true)
  return (t, m = 1) => {
    const p = ramp(t),
      s = len * p,
      k = m * ramp(t, 0, 0.17) * (1 - ramp(t, 0.79, 1))
    seg.setAttribute('stroke-dashoffset', String(span - s))
    fade(seg, k)
    const pos = seg.getPointAtLength(s)
    glowDot(k, pos.x, pos.y)
  }
}

const makers: Record<ColorTheme, Landscape> = {
  stemma: flight,
  catppuccin: kitten,
  glacier,
  paper: lake,
  'rose-pine': sunset,
  graph: orbit,
  blueprint: spanBridge,
  porcelain: vase,
  orchard,
  christmas: pineLights,
  'new-year-2027': townLights
}

function landscape(svg: SVGSVGElement, id: ColorTheme, dark: boolean): Draw {
  const parts: Parts = {}
  for (const node of svg.querySelectorAll<SVGGElement>('[data-part]')) parts[node.dataset.part!] = node
  return makers[id](svg, parts, dark)
}

function kitten(svg: SVGSVGElement, parts: Parts, dark: boolean): Draw {
  const back = first(parts.back),
    stripe = first(parts.stripes)
  const tail = first(parts.tail),
    tip = parts.tip
  const [steam, upper] = children(parts.steam)
  const eyes = parts.eyes
  const closed = dark ? line(svg, 'M74 121q6 7 13 0M112 121q7 7 13 0', '#493d62', 2.1) : null
  return (t, m) => {
    const breath = m * swell(t, 0.015, 0.395, 0.965),
      h = (dark ? 1.22 : 1.95) * breath
    back.setAttribute('cy', String(130 - h))
    back.setAttribute('ry', String(26 + h))
    stripe.setAttribute('d', `M164 ${108 - h * 1.78}l3 ${9 + 0.48 * h}M154 ${107 - 1.86 * h}l2 ${7 + 0.35 * h}`)
    const flick = m * (swell(t, 0.5, 0.669, 0.86) - 0.24 * swell(t, 0.76, 0.866, 1))
    const x = 4.2 * flick,
      y = -2.8 * flick
    tail.setAttribute('d', `M170 130C212 136 ${198 + x * 0.55} ${75 + y * 0.76} ${180 + x} ${88 + y}`)
    transform(tip, x, y, 10 * flick, 180, 88)
    const a = m * swell(t, 0, 0.39, 0.94),
      b = m * swell(t, 0.15, 0.63, 1)
    const p = wave(1.6 * t) * a,
      q = wave(1.58 * t - 0.27) * b
    steam.setAttribute(
      'd',
      `M-4 ${-11 + 5 * a}C${-17 + 4 * p} ${-21 - 3 * a} ${8 + 6 * p} ${-26 - 7 * a} ${-5 + 4 * p} ${-39 - 10 * a}`
    )
    upper.setAttribute(
      'd',
      `M7 ${-17 + 6 * b}C${-1 + 5 * q} ${-24 - 2 * b} ${16 + 4 * q} ${-28 - 6 * b} ${9 + 5 * q} ${-37 - 8 * b}`
    )
    fade(steam, 1 - 0.52 * m * swell(t, 0.35, 0.56, 0.85))
    fade(upper, 1 - 0.44 * m * swell(t, 0.51, 0.72, 0.93))
    if (closed) {
      const blink = m * ramp(t, 0.245, 0.281) * (1 - ramp(t, 0.306, 0.355))
      transform(eyes, 0, blink * 1.7, 0, 99, 121, 1, 1 - 0.94 * blink)
      fade(eyes, 1 - ramp(blink, 0.65, 0.94))
      fade(closed, ramp(blink, 0.59, 0.88))
    } else {
      const [z1, z2] = children(parts.sleep)
      const small = m * swell(t, 0.14, 0.51, 0.91),
        large = m * swell(t, 0.28, 0.626, 1)
      transform(z1, 3.1 * small, -6 * small, -5 * small, 112, 67, 1 + 0.09 * small)
      transform(z2, 4.5 * large, -9 * large, 6 * large, 128, 43, 1 + 0.09 * large)
      fade(z1, 1 - 0.28 * small)
      fade(z2, 1 - 0.61 * large)
    }
  }
}

function pineLights(_svg: SVGSVGElement, parts: Parts): Draw {
  const tree = first(parts.tree)
  const dots = [...tree.querySelectorAll('[data-part="bulb"] circle')]
  const bulbs = [14, 17, 22, 11, 8, 6, 1, 3].map((i, j) => {
    const el = dots[i],
      cx = coordinate(el, 'cx'),
      cy = coordinate(el, 'cy')
    return glow(tree, cx, cy, j % 3 === 1 ? 14 : 11, j % 2 ? '#ffcc55' : '#ffdf6e', 2.5, j % 3 !== 0)
  })
  const star = glow(tree, 145, 63, 22, '#ffdd72', 0, true)
  const smoke = first(parts.smoke)
  const [middle, left, right] = children(parts.flakes),
    falling = [left, middle, right]
  return (t, m) => {
    const k = m * swell(t, 0.01, 0.44, 0.958)
    smoke.setAttribute(
      'd',
      `M9 -60Q${-2 + 9 * k} -67 ${17 + 4 * k} -73Q${34 - 10 * k} ${-83 - 4 * k} ${19 - 6 * k} ${-94 - 7 * k}Q${44 - 10 * k} ${-82 - 4 * k} ${22 + 4 * k} -70Q${8 + 9 * k} -64 13 -60Z`
    )
    fade(smoke, 1 - 0.4 * k)
    falling.forEach((el, i) => {
      const v = m * swell(localTime(t, 0.09 * i, 0.79))
      const [x, y] = [
        [16, 101],
        [76, 57],
        [182, 40]
      ][i]
      transform(el, (i % 2 ? 1 : -1) * v * 2.2, 4 * v, 14 * (i % 2 ? 1 : -1) * v, x, y)
      fade(el, 1 - v * 0.23)
    })
    bulbs.forEach((f, i) => f(m * swell(localTime(t, 0.02 + i * 0.076, 0.286), 0, 0.45, 1)))
    star(0.82 * m * swell(t, 0.59, 0.758, 0.99))
  }
}

function townLights(svg: SVGSVGElement, parts: Parts, dark: boolean): Draw {
  const light = dark ? '#ffdb83' : '#ffab4c'
  const lights = children(parts.lamps)
  const lineLights = lights.map((el) => glow(svg, coordinate(el, 'cx'), coordinate(el, 'cy'), 7.5, light, 1.75))
  const water = ripple(children(parts.water).filter((_, i) => i % 3 !== 0))
  const fireworks = first(parts.burst)
  const sparkles = [...fireworks.children]
    .slice(0, -1)
    .filter((_, i) => i % 2 === 1)
    .map((ray) => {
      const tip = ray.children[2],
        y = coordinate(tip, 'cy')
      return glow(ray, 4, y, 6, light, 1.38, true)
    })
  const tower = glow(svg, 45, 139, 12, light)
  const stars = glow(svg, 137, 77, 22, '#ffcb69', 2, true)
  return (t, m) => {
    const f = m * swell(t, 0, 0.42, 1)
    water(t, f, 1.13)
    lineLights.forEach((g, i) => g(m * swell(localTime(t, 0.02 + i * 0.039, 0.23))))
    tower(0.64 * m * swell(t, 0, 0.11, 0.26))
    stars(0.83 * m * swell(t, 0.42, 0.56, 0.745))
    sparkles.forEach((g, i) => {
      const p = localTime(t, 0.49 + ((i * 7) % 5) * 0.033, 0.353),
        a = m * swell(p)
      g(a, 0, -4.3 * p)
    })
  }
}

function flight(_svg: SVGSVGElement, parts: Parts): Draw {
  const { plane, wind } = parts,
    trail = first(parts.trail)
  const clouds = [parts.high, parts.mid, parts.low]
  return (t, m) => {
    const p = m * swell(t, 0.015, 0.43, 0.99),
      q = m * swell(t, 0.24, 0.655, 1)
    transform(plane, 8 * p, -8.5 * p + 2 * q, -4.4 * p + 6.2 * q, 154, 77)
    trail.setAttribute('stroke-dashoffset', String(t === 1 ? 0 : -10 * m * ramp(t)))
    trail.setAttribute('d', `M-18 176C40 190 117 130 81 118C50 107 53 164 ${135 + 8 * p} ${98 - 7 * p}`)
    transform(wind, 6 * p, -5 * p, 0, 99, 75, 1 + p * 0.17)
    fade(wind, 1 - 0.68 * q)
    clouds.forEach((el, i) => transform(el, -(7 - i * 1.4) * (p * 0.68 + q * 0.32)))
    twirl(parts.bright, 122, 42, m * swell(t, 0.04, 0.211, 0.49))
    twirl(parts.spark, 209, 83, m * swell(t, 0.448, 0.627, 0.92), 0.68)
  }
}

function glacier(svg: SVGSVGElement, parts: Parts, dark: boolean): Draw {
  const boat = parts.boat,
    shadow = parts.reflection
  const pool = ripple(children(parts.water).filter((_, i) => i % 2 === 0))
  const gulls = dark ? null : birds(children(parts.gulls))
  const peak = glow(svg, 91, 45, 10, dark ? '#ded4ff' : '#ffdf73', 1, true)
  return (t, m) => {
    const k = m * swell(t, 0.016, 0.43, 1),
      q = m * swell(t, 0.26, 0.686, 1)
    const dy = -2.58 * k + 1.45 * q
    transform(boat, 3.3 * k, dy, -4.6 * k + 3.25 * q, 127, 176)
    transform(shadow, 2.1 * k, dy * 0.74, 0, 127, 183, 1 + 0.22 * k - 0.12 * q, 1)
    pool(t, k * 0.6 + q * 0.4, 0.91)
    if (dark) {
      const v = 8 * k
      first(parts.veil).setAttribute(
        'd',
        `M-20 43C54 ${98 - v} 129 ${v} 199 36Q216 44 252 8V45C178 ${119 - v} 173 ${19 + v} 93 ${75 - v * 0.8}C63 ${89 - v} 0 128 -28 68Z`
      )
      transform(parts.glow, -6 * k, -4 * k, 1.5 * q, 120, 66)
      fade(parts.veil, 1 - 0.18 * q)
    } else gulls?.(t, m)
    peak(m * swell(t, 0.42, 0.624, 0.849))
  }
}

function inkboatMotion(boat: Element, x: number, y: number, scale = 1): Draw {
  const oar = boat.children[1],
    shadow = boat.children[5]
  return (t, m) => {
    const p = m * swell(t, 0.025, 0.464, 1),
      q = m * swell(t, 0.151, 0.623, 1)
    const dy = -1.3 * p + 0.68 * q
    transform(boat, -5.3 * scale * p, dy, -1.75 * p + 1.41 * q, x, y)
    transform(oar, 0, 0, -12 * p + 17 * q, 13, -10)
    transform(shadow, 2 * p, -dy * 0.59, 0, 0, 7, 1 + 0.24 * q, 1)
    fade(shadow, 1 - q * 0.45)
  }
}

function lake(svg: SVGSVGElement, parts: Parts, dark: boolean): Draw {
  const boat = inkboatMotion(first(parts.boat), 132, 177)
  const cranes = birds(children(parts.gulls))
  const wake = [0, 1].map(() =>
    add(svg, 'ellipse', {
      cx: 158,
      cy: 183,
      rx: 6,
      ry: 1.7,
      fill: 'none',
      stroke: dark ? '#ebdfb7' : '#464d4b',
      'stroke-width': 0.69
    })
  )
  return (t, m) => {
    boat(t, m)
    cranes(t, m)
    wake.forEach((el, i) => {
      const p = localTime(t, 0.336 + 0.165 * i, 0.419),
        k = m * swell(p, 0, 0.316, 1)
      fade(el, 0.63 * k)
      transform(el, 1.2 * p, 0, 0, 158, 183, 0.2 + 1.69 * p, 0.31 + p)
    })
  }
}

function sunset(svg: SVGSVGElement, parts: Parts, dark: boolean): Draw {
  const pool = ripple(children(parts.water))
  const petal = add(svg, 'g')
  add(petal, 'path', { d: 'M-4 -1Q-.6 -4 4 -1Q1 5 -4 -1Z', fill: dark ? '#f1b9cc' : '#ffe3bb' })
  add(petal, 'path', { d: 'M-4 -1Q0 -.7 4 -1Q1 5 -4 -1Z', fill: dark ? '#ce96b3' : '#f29886' })
  const ring = [0, 1].map(() =>
    add(svg, 'ellipse', {
      cx: 121,
      cy: 184,
      rx: 11,
      ry: 2.35,
      fill: 'none',
      stroke: dark ? '#ffe1cd' : '#ffe7bf',
      'stroke-width': 0.92
    })
  )
  const clouds = parts.clouds
  const dawn = !dark && birds(children(parts.gulls))
  const spark = glow(svg, 132, 157, 7, '#ffe1aa', 0.8, true)
  return (t, m) => {
    const p = localTime(t, 0.02, 0.65),
      k = m * swell(t, 0, 0.48, 1)
    pool(t, k, 1.05)
    transform(clouds, 6.75 * k)
    if (dawn) dawn(t, m * 0.74)
    spark(0.86 * m * swell(t, 0.045, 0.235, 0.465))
    const w = wave(1.5 * p)
    transform(
      petal,
      97 + 24 * p + 8.8 * w,
      99 + 85 * p - 2.8 * wave(3 * p),
      40 * w + 100 * p,
      0,
      0,
      0.96,
      0.44 + 0.55 * Math.cos(tau * 1.6 * p)
    )
    fade(petal, m * ramp(p, 0, 0.16) * (1 - ramp(t, 0.68, 0.817)))
    ring.forEach((el, i) => {
      const q = localTime(t, 0.664 + i * 0.071, 0.259)
      fade(el, m * swell(q, 0, 0.23, 1) * 0.8)
      transform(el, 0, 0, 0, 121, 184, 0.13 + q * 1.12, 0.14 + 0.89 * q)
    })
  }
}

function orchard(svg: SVGSVGElement, parts: Parts, dark: boolean): Draw {
  if (dark) {
    const flies = children(parts.flies),
      chosen = [0, 2, 6, 5, 7, 10, 11, 12]
    return (t, m) => {
      chosen.forEach((idx, j) => {
        const q = localTime(t, j * 0.062, 0.55),
          k = m * swell(q),
          el = flies[idx]
        transform(el, (j % 2 === 0 ? 1 : -1) * k * 10 * (1 - 0.53 * wave(q)), -k * (9 + (idx % 3) * 3))
        fade(el, 1 - k * (0.33 + 0.31 * wave(1.38 * q + j * 0.5)))
        transform(el.firstElementChild!, 0, 0, 0, 0, 0, 1 + 0.45 * k * wave(q * 1.7 + 0.5))
      })
    }
  }
  const fruit = children(parts.apples).map((el) => {
    const { e: x, f: y } = (el as SVGGElement).transform.baseVal.getItem(0).matrix
    return { el, x, y }
  })
  const leaves = children(parts.leaves),
    gulls = birds(children(parts.gulls)),
    base = first(parts.fallen)
  const floating = add(svg, 'g')
  add(floating, 'path', { d: 'M-5 0Q-2 -6 6 -1Q1 5 -5 0', fill: '#a1b548' })
  line(floating, 'M-7 1Q-2 -1 5 -1', '#647832', 0.84)
  return (t, m) => {
    gulls(t, m * 0.68)
    fruit.forEach(({ el, x, y }) => {
      const q = localTime(t, 0.32 * (x / 216), 0.67)
      transform(el, 0, 0, m * swell(q) * wave(1.31 * q) * 12, x, y - 4)
    })
    leaves.forEach((e, i) => {
      if (i % 3 === 0) transform(e.firstElementChild!, 0, 0, m * wave(t * 1.54 + i / 60) * swell(t) * 31)
    })
    const q = localTime(t, 0.096, 0.768)
    fade(floating, m * ramp(q, 0, 0.105) * (1 - ramp(q, 0.88, 1)))
    transform(
      floating,
      177 + 19 * q + 9 * wave(1.5 * q),
      97 + 87 * q - 4 * wave(2 * q),
      q * 210 + 30 * wave(q * 2),
      0,
      0,
      1,
      0.89 + 0.48 * wave(2.4 * q)
    )
    transform(base.children[1].firstElementChild!, 0, 0, -24 * m * swell(t, 0.694, 0.832, 1))
  }
}

function orbit(_svg: SVGSVGElement, parts: Parts, dark: boolean): Draw {
  const { little, blue, pink, star4: one, star5: two } = parts
  const ring = first(parts.orbit)
  const trail = add(ring, 'path', { d: 'M-117 0A117 51 0 0 1 29 -49.41', fill: 'none' })
  const points = Array.from({ length: 7 }, (_, i) => dot(ring, 0, 0, 2.5 - 0.32 * i, dark ? '#ffedaf' : '#d69025'))
  const sparkle = glow(ring, 0, 0, 8, dark ? '#ffda71' : '#ffba3e', 1.35, true)
  const len = trail.getTotalLength()
  return (t, m) => {
    const q = m * swell(t, 0, 0.486, 1),
      v = m * swell(t, 0.124, 0.64, 0.98)
    transform(little, 8 * q, 2.7 * q)
    transform(blue, -9.6 * v, 6.32 * v)
    transform(pink, 6.2 * q, -5 * q, 7.2 * q, 51, 80)
    const p = ramp(t, 0.02, 0.97)
    points.forEach((e, i) => {
      const pos = trail.getPointAtLength(Math.max(0, p * len - i * 4))
      const k = m * ramp(p, 0.02, 0.13) * (1 - ramp(p, 0.82, 1))
      transform(e, pos.x, pos.y)
      fade(e, k * (1 - i * 0.127))
      if (!i) sparkle(k, pos.x, pos.y)
    })
    twirl(one, 81, 50, m * swell(t, 0.29, 0.47, 0.665))
    twirl(two, 118, 34, m * swell(t, 0.54, 0.698, 0.931))
  }
}

function spanBridge(svg: SVGSVGElement, parts: Parts, dark: boolean): Draw {
  const gulls = birds(children(parts.gulls))
  const water = ripple(children(parts.water).filter((_, i) => i % 3 === 0))
  const trace = tracer(svg, 'M46 67Q116 195 186 67', dark ? '#ffd680' : '#bc651f', 1.86, 18, 2.2)
  const a = glow(svg, 46, 51.5, 8, '#ffb458', 1.5, true)
  const b = glow(svg, 186, 51.5, 8, '#ffb458', 1.5, true)
  return (t, m) => {
    gulls(t, 0.73 * m)
    trace(localTime(t, 0.065, 0.849), m)
    a(m * swell(t, 0, 0.134, 0.283))
    b(m * swell(t, 0.675, 0.855, 1))
    water(t, m * swell(t))
  }
}

function vase(svg: SVGSVGElement, parts: Parts, dark: boolean): Draw {
  const leaves = children(parts.sprigs)
  const stems = parts.stems,
    light = glow(svg, dark ? 151 : 102, dark ? 156 : 106, 10, dark ? '#ffdf8a' : '#93d2bd', 1.02, true)
  const flowers = children(parts.stems).slice(1)
  return (t, m) => {
    const k = m * swell(t, 0.007, 0.339, 0.79),
      j = m * swell(t, 0.438, 0.684, 0.986)
    const span = k - 0.52 * j
    transform(stems, 0, 0, 4.18 * span, 116, 100)
    leaves.forEach((el, i) => {
      const q = localTime(t, 0.048 * i, 0.9)
      transform(el, 0, 0, m * (i % 2 === 0 ? 4.7 : 3.9) * (swell(q, 0, 0.436, 1) - 0.42 * swell(q, 0.46, 0.736, 1)), 116, 100)
      ;[...el.children]
        .slice(1)
        .forEach((sprig, s) => transform(sprig.firstElementChild!, 0, 0, (s % 2 === 0 ? -1 : 1) * 8 * span))
    })
    flowers.forEach((el, i) => {
      const [x, y] = [
        [159, 33],
        [44, 62],
        [65, 63]
      ][i]
      const p = m * swell(localTime(t, 0.06 * i + 0.113, 0.598))
      transform(el, 0, 0, p * 12, x, y, 1 + 0.09 * p)
    })
    light(m * 0.88 * swell(t, 0.366, 0.617, 0.87), dark ? 0 : 18 * k, dark ? -16 * j : 0)
  }
}

// The outer rules and dots (first group) stay fixed. The central forms
// use their own local coordinates, independent of the editor width.

function foot(svg: SVGSVGElement, id: ColorTheme, dark: boolean): Draw {
  const n = [...svg.children]
  switch (id) {
    case 'catppuccin': {
      const paws = n.slice(1, 4)
      return (t, m) => {
        paws.forEach((paw, i) => {
          const [x, y] = [
              [-19, 3],
              [1, -4],
              [21, 4]
            ][i],
            p = localTime(t, 0.03 + i * 0.19, 0.424)
          const up = m * swell(p, 0, 0.34, 0.575),
            tap = m * swell(p, 0.28, 0.604, 0.83),
            out = m * swell(p, 0.49, 0.72, 1)
          transform(
            paw,
            0,
            -up * 2.75 + tap * 0.97,
            (i % 2 ? 6 : -6) * up,
            x,
            y,
            1 - 0.2 * up + 0.193 * tap,
            1 - 0.145 * up - 0.08 * tap + 0.12 * out
          )
          fade(paw, 1 - 0.52 * up)
          ;[...paw.children].slice(1).forEach((toe, j) => transform(toe, (j - 1.5) * 0.64 * tap, 1.65 * tap - 1.6 * out))
        })
        twirl(n[4], 35, -6, swell(t, 0.602, 0.78, 1) * m, 0.88)
      }
    }
    case 'christmas': {
      const shine = glow(svg, 0, -1, 15, '#ffd168', 1.35, true)
      return (t, m) => {
        const k = m * swell(t, 0.156, 0.51, 0.878),
          l = m * swell(t, 0, 0.365, 0.769),
          r = m * swell(t, 0.24, 0.63, 1)
        transform(n[1], 0, -1.3 * l, 28 * l, -21, 1, 1 + 0.12 * l)
        transform(n[3], 0, -1.3 * r, -28 * r, 21, 1, 1 + 0.12 * r)
        twirl(n[2], 0, -1, k, 0.18)
        shine(k * 0.94)
      }
    }
    case 'new-year-2027': {
      const sparks = [...n[2].children].slice(0, -1)
      const flash = glow(svg, 0, 0, 12, '#ffc965', 1.1, true)
      return (t, m) => {
        sparks.forEach((el, i) => {
          const p = localTime(t, (i % 3) * 0.041, 0.811),
            k = m * swell(p, 0.015, 0.21, 0.434),
            f = m * swell(p, 0.18, 0.47, 1)
          transform(el, 0, 0, 3.5 * f, 0, 0, 1 - 0.75 * k + 0.07 * f)
          fade(el, 1 - 0.65 * k - 0.23 * f)
          transform(el.children[1], 0, -f * 5)
          transform(el.children[2], 0, -f * 3)
        })
        flash(0.94 * m * swell(t, 0.109, 0.293, 0.537))
        twirl(n[1], -21, 2, m * swell(t, 0.305, 0.53, 0.818), 0.47)
        twirl(n[3], 21, -4, m * swell(t, 0.47, 0.679, 1), 0.43)
      }
    }

    case 'stemma':
      return (t, m) => {
        const k = m * swell(t, 0, 0.43, 1),
          q = m * swell(t, 0.133, 0.689, 0.976)
        transform(n[2], 4.2 * k, -3.7 * k + q, -6 * k + 7.5 * q, 8, -1)
        n[1].setAttribute('stroke-dashoffset', String(t === 1 ? 0 : -5 * m * ramp(t)))
        n[1].setAttribute('d', `M-41 4Q-22 -5 -29 -10C-38 -14 -40 5 -14 5L${-1 + 4.2 * k} ${1 - 3.6 * k}`)
        twirl(n[3], 32, 5, m * swell(t, 0.4, 0.622, 0.856), 0.7)
      }
    case 'glacier': {
      if (dark) {
        const lights = [
          [-29, 3],
          [-13, -6],
          [2, 5],
          [21, -6],
          [31, -2]
        ].map(([x, y], i) => ({ x, y, f: glow(svg, x, y, 8, '#ecd4ff', 0.86, true), el: n[i + 2] }))
        return (t, m) =>
          lights.forEach(({ x, y, f, el }, i) => {
            const k = m * swell(localTime(t, 0.143 * i, 0.422))
            twirl(el, x, y, k, 0.61)
            f(k * 0.81)
          })
      }
      const trace = tracer(svg, 'M-30 7L-13 -8L-5 -1L4 -13L28 7', '#f3ba51', 1.25, 6, 1.5)
      return (t, m) => {
        const k = m * swell(t, 0.061, 0.478, 0.94)
        transform(n[1], 2.7 * k, -3.1 * k)
        transform(n[4], 2.65 * k, 0, 0, 0, 10, 1 + 0.04 * k, 1)
        trace(t, m)
      }
    }
    case 'paper': {
      const boat = inkboatMotion(n[1], -3, 3, 0.593),
        gull = birds([n[2]], -1)
      return (t, m) => {
        boat(t, m)
        gull(t, 0.6 * m)
      }
    }
    case 'rose-pine': {
      return (t, m) => {
        ;[
          [7, -2],
          [-12, 4]
        ].forEach(([x, y], i) => {
          const k = m * swell(localTime(t, 0.23 * (1 - i), 0.745))
          transform(n[6 + i], 0, -0.95 * k, 23 * k, x, y, 1 + 0.24 * k)
          ;[...n[6 + i].children].slice(0, -1).forEach((f) => transform(f.firstElementChild!, 0, -0.84 * k))
        })
        ;[-1, 1, -1, 1].forEach((sign, i) =>
          transform(n[2 + i].firstElementChild!, 0, 0, sign * m * 16 * swell(localTime(t, 0.08 * i, 0.724)))
        )
      }
    }
    case 'graph': {
      const satellite = dot(svg, 0, 0, 1.9, dark ? '#ffda87' : '#c66d36')
      const glowSat = glow(svg, 0, 0, 4, dark ? '#ffcf61' : '#ffcf60', 0.73)
      return (t, m) => {
        const p = ramp(t),
          k = m * swell(t, 0, 0.5, 1)
        const x = -21 * Math.cos(Math.PI * p),
          y = 4 * wave(p * 0.5)
        const a = -1 + x * 0.93358 + y * 0.35837,
          b = -x * 0.35837 + y * 0.93358
        const v = m * ramp(t, 0, 0.214) * (1 - ramp(t, 0.789, 1))
        transform(satellite, a, b)
        fade(satellite, v)
        glowSat(v, a, b)
        twirl(n[2], -27, -6, m * swell(t, 0, 0.197, 0.434))
        twirl(n[3], 28, 3, m * swell(t, 0.57, 0.811, 1))
        transform(n[4], 1.2 * k, -1.7 * k)
      }
    }
    case 'blueprint': {
      const trace = tracer(svg, 'M-23 9Q0 -7 23 9', dark ? '#ffd27b' : '#cd7e27', 1.56, 6, 1.33)
      return (t, m) => {
        trace(t, m)
        const k = m * swell(t, 0.03, 0.48, 0.94)
        n[2].setAttribute(
          'd',
          `M${-11 - k * 4} ${10 - k * 2.5}L0 -8L${11 + k * 4} ${10 - k * 2.5}M0 -8V-13M${-7 - 2 * k} 1H${7 + 2 * k}`
        )
        transform(n[3], 0, 0, 0, 0, -7, 1 + 0.28 * k)
      }
    }
    case 'porcelain':
      return (t, m) => {
        const k = m * swell(t, 0, 0.44, 0.936),
          b = m * swell(t, 0.334, 0.588, 1)
        transform(n[1], 0, 0, 9 * k - 5 * b, -11, 11)
        transform(n[2], 2.25 * k, -0.99 * b, 28 * b, 17, -7, 1 + 0.17 * b)
        transform(n[3], 3.1 * k, -2.1 * k, 21 * k, -23, 7)
        ;[...n[1].children].slice(1).forEach((e, i) => transform(e.firstElementChild!, 0, 0, (i % 2 ? -1 : 1) * 14 * k))
      }
    case 'orchard': {
      if (dark) {
        const bug = pack(n.slice(2, 6)),
          fire = glow(svg, 12, 6, 9, '#ffcb5a', 1.54)
        return (t, m) => {
          const q = m * swell(t),
            x = 4 * q * wave(0.86 * t),
            y = -4 * q
          transform(bug, x, y, (-9 * x) / 4, 12, 0)
          transform(n[2], 0, 0, 19 * q * wave(4 * t), 9, 2, 1 - q * 0.12, 1)
          transform(n[3], 0, 0, -19 * q * wave(4 * t), 14, 2, 1 - q * 0.12, 1)
          fire(q, x, y)
          twirl(n[6], 30, 3, m * swell(t, 0.31, 0.675, 0.963))
          n[1].setAttribute('stroke-dashoffset', String(t === 1 ? 0 : -5 * m * ramp(t)))
        }
      }
      return (t, m) => {
        const k = m * swell(t, 0, 0.38, 0.83),
          q = m * swell(t, 0.31, 0.677, 1)
        transform(n[1], 0, -k * 1.15, -11 * k + 8 * q, 0, -7)
        transform(n[1].children[1].firstElementChild!, 0, 0, 22 * k)
        transform(n[2].firstElementChild!, 0, 0, -27 * q)
        transform(n[3].firstElementChild!, 0, 0, 21 * k)
        transform(n[4], 0, 0, 25 * k, -27, 4, 1 + 0.31 * k)
      }
    }
  }
}
