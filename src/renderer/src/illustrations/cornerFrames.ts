import type { ColorTheme } from '../../../shared/colorThemes'

// Each scene draws a single gesture in the original 114 × 62 viewBox.
// Time is in seconds. Bringing strength to zero restores the artwork even
// halfway through a blink, a shower of sparks, or a falling petal.
type Frame = (time: number, strength: number) => void
type Parts = Record<string, SVGGElement>
type Scene = (svg: SVGSVGElement, parts: Parts, dark: boolean) => Frame

export const cornerScenes: Record<ColorTheme, { duration: number; gap: number; draw: Scene }> = {
  christmas: { duration: 4.35, gap: 26, draw: pendants },
  'new-year-2027': { duration: 2.45, gap: 36, draw: firework },
  catppuccin: { duration: 3, gap: 18, draw: cat },
  'rose-pine': { duration: 3.6, gap: 30, draw: rose },
  paper: { duration: 4, gap: 28, draw: bamboo },
  orchard: { duration: 3.65, gap: 24, draw: orchard },
  glacier: { duration: 3.65, gap: 30, draw: glacier },
  stemma: { duration: 3.5, gap: 28, draw: flight },
  graph: { duration: 3.25, gap: 25, draw: orbit },
  porcelain: { duration: 3.35, gap: 24, draw: lab },
  blueprint: { duration: 3.05, gap: 32, draw: drafting }
}

export function cornerFrames(svg: SVGSVGElement, theme: ColorTheme, dark: boolean): Frame {
  const parts: Parts = {}
  for (const node of svg.querySelectorAll<SVGGElement>('[data-part]')) {
    parts[node.dataset.part!] = node
  }
  return cornerScenes[theme].draw(svg, parts, dark)
}

const PI = Math.PI
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
function fadeIn(t: number, a: number, b: number) {
  const k = clamp((t - a) / (b - a))
  return k * k * (3 - 2 * k)
}

const pulse = (t: number, a: number, b: number, c: number, d: number) => fadeIn(t, a, b) * (1 - fadeIn(t, c, d))
const bell = (t: number, a: number, b: number) => Math.sin(PI * clamp((t - a) / (b - a))) ** 2
const fix = (x: number) => Math.round(x * 1000) / 1000
const attr = (el: Element, k: string, v: number | string) =>
  el.setAttribute(k, typeof v === 'number' ? String(fix(v)) : v)
const alpha = (el: Element, v: number) => attr(el, 'opacity', clamp(v))
const shape = (part: SVGGElement) => part.firstElementChild!

function svgPart<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
  target: SVGElement
) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) attr(el, k, v)
  target.append(el)
  return el
}

function move(el: Element, x: number, y: number, d = 0, cx = 0, cy = 0) {
  attr(el, 'transform', `translate(${fix(x)} ${fix(y)}) rotate(${fix(d)} ${cx} ${cy})`)
}
function size(el: Element, cx: number, cy: number, w: number) {
  attr(el, 'transform', `translate(${cx} ${cy}) scale(${fix(w)}) translate(${-cx} ${-cy})`)
}

function glint(svg: SVGSVGElement, x: number, y: number, r: number, color: string) {
  const d = 'M0 -4L.75 -.7L4 0L.75 .7L0 4L-.75 .7L-4 0L-.75 -.7Z'
  const star = svgPart('path', { d, fill: color, opacity: 0 }, svg)
  return (a: number) => {
    alpha(star, a)
    attr(star, 'transform', `translate(${x} ${y}) scale(${fix(r * 0.25 * (0.35 + a * 0.65))})`)
  }
}
function sparkle(el: Element, x: number, y: number) {
  return (a: number) => size(el, x, y, 1 + 0.36 * a)
}

function gust(t: number, length: number, amp: number, period: number, delay = 0) {
  const f = Math.max(0, t - delay)
  return (
    amp *
    Math.sin((2 * PI * f) / period) *
    Math.exp(-0.55 * f) *
    fadeIn(f, 0, 0.18) *
    (1 - fadeIn(t, length - 0.85, length))
  )
}

function pendants(_svg: SVGSVGElement, n: Parts): Frame {
  const west = sparkle(n.west, 12, 41),
    east = sparkle(n.east, 48, 48)
  return (t, m) => {
    // The strings pivot at the edge of the page, with a slower swing on the long one.
    move(n.gold, 0, 0, gust(t, 4.35, 9.2, 1.62) * m, 33, 0)
    move(n.red, 0, 0, gust(t, 4.35, 7.9, 2.13, 0.13) * m, 70, 0)
    move(n.ice, 0, 0, gust(t, 4.35, 8.5, 1.54, 0.32) * m, 97, 0)
    move(n.snow, 0, 0, gust(t, 4.35, 11, 2.35, 0.45) * m, 97, 24)
    attr(shape(n.shine), 'cx', 66 - 0.85 * gust(t, 4.35, 1, 2.13, 0.13) * m)
    west(m * bell(t, 0.65, 1.4))
    east(m * bell(t, 1.22, 2.1))
  }
}

function firework(svg: SVGSVGElement, n: Parts, dark: boolean): Frame {
  const gold = dark ? '#ffda90' : '#a8631b',
    bright = dark ? '#fff2c7' : '#da8528'
  const violet = dark ? '#c6ccff' : '#706bb1'
  const rays = svgPart('g', { 'stroke-linecap': 'round' }, svg)
  const flecks: {
    angle: number
    r: number
    mark: SVGPathElement
    spark: SVGCircleElement
    cinder: SVGCircleElement
    lag: number
    speed: number
  }[] = []
  const origin = [93, 20.5]
  const comet = svgPart('path', { fill: 'none', stroke: gold, 'stroke-width': 0.9, opacity: 0 }, rays)
  const head = svgPart('circle', { r: 1.3, fill: bright }, rays)
  const halo = svgPart('circle', { cx: 93, cy: 20.5, r: 2, fill: bright }, rays)
  const star = glint(svg, 93, 20.5, 5.2, bright)
  for (let i = 0; i < 19; i++) {
    const angle = (PI * 2 * i) / 19 + 0.025 * Math.sin(i * 5)
    const r = 14.2 + ((i * 13) % 7) * 0.74
    const shade = i % 6 === 2 ? violet : i % 2 === 0 ? bright : gold
    const mark = svgPart('path', { fill: 'none', stroke: shade, 'stroke-width': i % 3 ? 0.74 : 1.05 }, rays)
    const spark = svgPart('circle', { r: i % 3 ? 0.68 : 1.02, fill: shade }, rays)
    const cinder = svgPart('circle', { r: 0.49, fill: gold }, rays)
    flecks.push({ angle, r, mark, spark, cinder, lag: (i % 4) * 0.023, speed: 0.86 + (i % 5) * 0.068 })
  }
  const stars = [sparkle(n.west, 15, 30), sparkle(n.south, 86, 50), sparkle(n.east, 102, 41)]
  function shot(t: number) {
    return [86 + 7 * (2 * t - t * t), 34 - 13.5 * (2 * t - t * t)]
  }
  return (t, m) => {
    const on = pulse(t, 0, 0.05, 1.91, 2.18)
    alpha(rays, on * m)
    alpha(n.bloom, 1 - 0.94 * m * pulse(t, 0, 0.35, 1.37, 2.23))
    const p = clamp((t - 0.08) / 0.53),
      [x, y] = shot(p),
      [xx, yy] = shot(clamp(p - 0.39))
    const visible = pulse(t, 0.05, 0.16, 0.47, 0.66)
    attr(comet, 'd', 'M' + xx + ' ' + yy + ' Q' + mix(xx, x, 0.47) + ' ' + mix(yy, y, 0.63) + ' ' + x + ' ' + y)
    alpha(comet, visible * 0.67)
    attr(head, 'cx', x)
    attr(head, 'cy', y)
    alpha(head, visible)
    star(m * bell(t, 0.39, 0.95))
    alpha(halo, 0.13 * bell(t, 0.46, 1.12))
    attr(halo, 'r', 1 + 10 * fadeIn(t, 0.44, 1.2))
    stars[0](m * bell(t, 1.08, 1.83))
    stars[1](m * bell(t, 1.37, 2.11))
    stars[2](m * bell(t, 0.76, 1.52))
    if (!on || !m) return
    for (const { angle: a, r, mark, spark, cinder, lag, speed } of flecks) {
      const u = clamp((t - 0.56 - lag) / (1.25 * speed))
      const pt = (k: number) => {
        const radius = r * (1 - (1 - k) ** 3.3)
        return [fix(origin[0] + Math.cos(a) * radius), fix(origin[1] + Math.sin(a) * radius + 5.1 * k * k)]
      }
      const tail = pt(clamp(u - 0.24 + 0.09 * u)),
        tip = pt(u),
        mid = pt(clamp(u - 0.08))
      attr(mark, 'd', 'M' + tail.join(' ') + 'Q' + mid.join(' ') + ' ' + tip.join(' '))
      alpha(mark, pulse(u, 0, 0.055, 0.26, 0.76))
      attr(spark, 'cx', tip[0])
      attr(spark, 'cy', tip[1])
      alpha(spark, pulse(u, 0, 0.1, 0.54, 1))
      attr(cinder, 'cx', tail[0])
      attr(cinder, 'cy', tail[1] - 1)
      alpha(cinder, 0.9 * bell(u, 0.22, 0.98))
    }
  }
}

function cat(svg: SVGSVGElement, n: Parts, dark: boolean): Frame {
  const closed = dark
    ? n.sleep
    : svgPart(
        'path',
        {
          d: 'M35.5 28q2.5 3.5 5 0M52.5 28q2.5 3.5 5 0',
          fill: 'none',
          stroke: '#433956',
          'stroke-width': 1.37,
          'stroke-linecap': 'round'
        },
        svg
      )
  const open = dark
    ? [37.5, 55.5].map((cx) => svgPart('ellipse', { cx, cy: 28, rx: 1.55, ry: 2.05, fill: '#433956' }, svg))
    : [shape(n.leftEye), shape(n.rightEye)]
  const tail = shape(n.tail),
    tip = shape(n.tip),
    sleep = sparkle(n.east, 87, 18)
  const left = sparkle(n.west, 16, 24)
  return (t, m) => {
    const blink = pulse(t, 0.47, 0.58, 0.69, 0.86) + pulse(t, 1.02, 1.12, 1.17, 1.33)
    const awake = pulse(t, 0.36, 0.68, 1.01, 1.31) * (1 - pulse(t, 0.77, 0.83, 0.86, 0.96) * 0.6)
    const openness = dark ? 0.91 * awake * m : 1 - m * blink
    for (const eye of open) {
      attr(eye, 'ry', Math.max(0.1, 2.05 * openness))
      attr(eye, 'rx', 1.55 + 0.6 * (1 - openness))
      alpha(eye, fadeIn(openness, 0.1, 0.41))
    }
    alpha(closed, 1 - fadeIn(openness, 0.13, 0.54))
    const twitch = m * (0.96 * bell(t, 0.85, 2.21) - 0.26 * bell(t, 2.05, 2.89))
    const x = 92 - 1.7 * twitch
    const y = 27 - 4.2 * twitch
    attr(tail, 'd', `M72 36C95 51 ${107 - 2 * twitch} ${23 - 6 * twitch} ${95 - 2 * twitch} ${24 - 5 * twitch}Q${92 - 2.4 * twitch} ${24 - 5 * twitch} ${x} ${y}`)
    attr(tip, 'cx', x)
    attr(tip, 'cy', y)
    const breath = m * bell(t, 0, 2.76)
    attr(shape(n.back), 'cy', 31 - 0.55 * breath)
    attr(shape(n.back), 'ry', 8.5 + 0.55 * breath)
    const ear = m * (bell(t, 0.11, 0.57) - 0.27 * bell(t, 0.55, 0.87))
    attr(shape(n.ear), 'd', `M27 30L${29 - 1.65 * ear} ${11 + 1.5 * ear}Q${30 - 1.6 * ear} ${8 + ear} 40 18Q47 16 53 18Q63 9 64 12L66 30Z`)
    attr(shape(n.pink), 'd', `M31 22L${32 - ear} ${15 + ear}L37 20ZM55 20L61 15L62 23Z`)
    sleep(m * bell(t, 1.45, 2.43))
    left(m * bell(t, 0, 0.91))
  }
}

function rose(_svg: SVGSVGElement, n: Parts, dark: boolean): Frame {
  const flowers = [n.flower1, n.flower2, n.flower3]
  const petal = n.petal
  const moon = dark ? sparkle(n.north, 81, 16) : null
  const first = sparkle(n.west, 41, 18)
  return (t, m) => {
    const f = fadeIn(t, 0.28, 2.94)
    const drift = Math.sin(PI * f) * 5
    move(petal, (drift - 8 * f + 2 * Math.sin(2 * PI * f)) * m, 16 * f * m, 146 * f * m, 20, 36)
    alpha(petal, 1 - m * fadeIn(f, 0.52, 0.99))
    if (t > 2.94) {
      move(petal, 0, 0)
      alpha(petal, 1 - m * (1 - fadeIn(t, 2.94, 3.55)))
    }
    for (const [i, [x, y]] of [
      [39, 44],
      [60, 44],
      [90, 35]
    ].entries()) {
      move(flowers[i], 0, 0, m * gust(t, 3.55, 11, 2.55, 0.12 + i * 0.19), x, y)
    }
    if (moon) moon(m * bell(t, 1.1, 2.77))
    else move(n.cloud, 4 * m * bell(t, 0, 3.55), 0)
    first(m * bell(t, 0.36, 1.48))
  }
}
function bird(node: SVGGElement, t: number, m: number) {
  const path = node.querySelector('path')!
  const s = m * Math.sin(t * 9) * Math.sin(PI * clamp(t / 2.9)) ** 2
  attr(path, 'd', 'M-8 ' + (1 + 3.7 * s) + ' Q-4 ' + (-2 + 3 * s) + ' 0 3Q3 ' + (-3 + 3.1 * s) + ' 9 ' + (-4 + 4 * s))
}

function bamboo(_svg: SVGSVGElement, n: Parts): Frame {
  const birds = [n.high, n.low]
  const sway = n.stem
  // Keep each ink wash as a single path, including where two leaves touch.
  let index = 0
  const leaves = [shape(n.leaves), shape(n.wash)].map((path) => {
    const parts = path
      .getAttribute('d')!
      .split('M')
      .slice(1)
      .map((curve) => {
        const [x, y, x1, y1, x2, y2, x3, y3] = curve.match(/-?\d+(?:\.\d+)?/g)!.map(Number)
        const i = index++
        return (t: number, m: number) => {
          const angle = (m * gust(t, 3.95, 8 + (i % 3), 2.2 + i * 0.065, 0.12 + i * 0.055) * PI) / 180
          if (!angle) return 'M' + curve
          const cos = Math.cos(angle),
            sin = Math.sin(angle)
          const pt = (u: number, v: number) =>
            fix(x + cos * (u - x) - sin * (v - y)) + ' ' + fix(y + sin * (u - x) + cos * (v - y))
          return 'M' + x + ' ' + y + 'Q' + pt(x1, y1) + ' ' + pt(x2, y2) + 'Q' + pt(x3, y3) + ' ' + x + ' ' + y + 'Z'
        }
      })
    return (t: number, m: number) => attr(path, 'd', parts.map((draw) => draw(t, m)).join(''))
  })
  return (t, m) => {
    move(sway, 0, 0, m * gust(t, 3.96, 3.5, 2.85, 0.14), 109, 8)
    for (const draw of leaves) draw(t, m)
    birds.forEach((g, i) => {
      const p = bell(t, 0.3 * i, 3.35 + 0.3 * i) * m
      move(g, p * (i ? 3.3 : 2.8), p * (i ? -1 : -1.5))
      bird(g, Math.max(0, t - 0.21 * i), m * 0.74)
    })
  }
}

function flight(_svg: SVGSVGElement, n: Parts, dark: boolean): Frame {
  const { plane, cloud, wind } = n
  const stars = dark ? sparkle(n.north, 46, 14) : null
  return (t, m) => {
    const p = m * bell(t, 0, 3.45),
      q = m * gust(t, 3.45, 5, 3.48)
    move(plane, 3.4 * p, -3.5 * p, -q, 82, 26)
    move(wind, 1.25 * p, -1.85 * p)
    alpha(wind, 1 - 0.63 * p)
    move(cloud, -3 * p, 0)
    attr(shape(n.trail), 'stroke-dashoffset', -6.4 * p)
    if (stars) stars(m * bell(t, 1.25, 2.87))
  }
}

function glacier(svg: SVGSVGElement, n: Parts, dark: boolean): Frame {
  const cloud = dark ? null : n.cloud
  const stars = dark
    ? [
        [14, 31],
        [32, 15],
        [44, 21],
        [60, 9]
      ].map(([x, y], i) => sparkle(n['star' + (i + 1)], x, y))
    : []
  const sheen = glint(svg, 73, 13, 4.7, dark ? '#fff0ca' : '#fffbf6')
  return (t, m) => {
    const p = bell(t, 0.02, 3.6) * m
    if (cloud) move(cloud, 6 * p, 0)
    stars.forEach((glow, i) => glow(m * bell(t, 0.16 + 0.43 * i, 1.24 + 0.43 * i)))
    move(n.sunlight, p * 2.5, 0)
    alpha(n.sunlight, 1 - 0.42 * p)
    bird(n.bird, t, m)
    sheen(bell(t, dark ? 2.05 : 0.8, dark ? 3.25 : 2.07) * m)
  }
}

function orchard(_svg: SVGSVGElement, n: Parts, dark: boolean): Frame {
  const wings = [n.leftWing, n.rightWing],
    insect = n.insect
  const fireflies = dark
    ? [
        [23, 31],
        [44, 14],
        [103, 40],
        [37, 49]
      ].map(([x, y], i) => [n['glow' + (i + 1)], x, y] as const)
    : []
  const flame = dark ? null : sparkle(n.star, 99, 42)
  return (t, m) => {
    const p = m * bell(t, 0.05, 3.58),
      w = 2 * PI * clamp((t - 0.05) / 3.53)
    const x = p * 5.4 * Math.sin(w - 0.2),
      y = -p * (5.5 + 2 * Math.sin(w * 2))
    move(insect, x, y, p * 9 * Math.sin(w), 27, 29)
    for (const [i, wing] of wings.entries()) move(wing, 0, 0, (i ? 1 : -1) * p * (11 + 13 * Math.sin(29 * t)), 0, -2)
    if (flame) {
      attr(shape(n.trail), 'stroke-dashoffset', -p * 4.98)
      flame(m * bell(t, 1.45, 2.39))
    } else {
      for (const [i, [orb, cx, cy]] of fireflies.entries()) {
        const q = m * bell(t, 0.07 + 0.48 * i, 1.99 + 0.48 * i)
        if (i === 0) move(orb, x, y)
        else move(orb, (i % 2 ? 1 : -1) * q * 1.28, -q * 2.6)
        const glow = shape(orb),
          dim = m * bell(t, 0.59 * i, 2.12 + 0.42 * i)
        size(glow, cx, cy, 1 + q * (i ? 0.46 : 0.12) - dim * 0.12)
        alpha(glow, 1 - 0.72 * dim)
        alpha(orb.lastElementChild!, 1 - 0.37 * dim)
      }
    }
  }
}

function orbit(_svg: SVGSVGElement, n: Parts): Frame {
  const vessel = n.rocket
  const flame = shape(n.flame),
    glow = sparkle(n.star, 97, 16)
  return (t, m) => {
    const p = m * bell(t, 0.25, 3.12)
    const tip = m * bell(t, 0.04, 1.5)
    const tilt = m * gust(t, 3.2, 6.4, 2.5, 0.08)
    move(vessel, 4.5 * p, -4.9 * p, tilt, 32, 28)
    attr(flame, 'd', 'M-2 11L0 ' + fix(19 + tip * (4.3 + 1.7 * Math.sin(30 * t))) + 'L2 11Z')
    attr(shape(n.trail), 'stroke-dashoffset', -2 * p)
    glow(m * bell(t, 1.31, 2.65))
  }
}

function drafting(svg: SVGSVGElement, n: Parts, dark: boolean): Frame {
  const ink = dark ? '#ffcd7f' : '#bf6327'
  const guide = svgPart(
    'path',
    {
      d: 'M58 31L32 20L58 9L84 20L58 31L58 54',
      stroke: ink,
      'stroke-linejoin': 'round',
      'stroke-width': 1.62,
      'stroke-linecap': 'round',
      fill: 'none',
      opacity: 0
    },
    svg
  )
  const len = guide.getTotalLength()
  const cursor = svgPart('circle', { cx: 58, cy: 31, r: 1.65, fill: ink, opacity: 0 }, svg)
  const glintAt = glint(svg, 92, 11, 5, ink)
  return (t, m) => {
    const p = fadeIn(t, 0.09, 2.18)
    const k = pulse(t, 0.02, 0.32, 1.92, 2.6) * m
    const place = guide.getPointAtLength(len * p)
    attr(guide, 'stroke-dasharray', '20 200')
    attr(guide, 'stroke-dashoffset', 20 - p * len)
    attr(cursor, 'cx', place.x)
    attr(cursor, 'cy', place.y)
    alpha(guide, k * 0.78)
    alpha(cursor, k)
    glintAt(bell(t, 1.73, 2.96) * m)
    attr(shape(n.center), 'r', 2.2 + bell(t, 0.02, 0.6) * m)
  }
}

function lab(svg: SVGSVGElement, n: Parts, dark: boolean): Frame {
  const air = svgPart('circle', { r: 1.65, cx: 43, cy: 24, fill: dark ? '#f9d48d' : '#4ba89f', opacity: 0 }, svg)
  const mark = sparkle(n.star, 63, 17)
  return (t, m) => {
    const q = m * bell(t, 0.4, 2.69) * Math.sin((t - 0.4) * 3.6)
    attr(
      shape(n.fluid),
      'd',
      'M30 35C39 ' + fix(30 + q * 3.5) + ' 46 ' + fix(40 - q * 4) + ' 58 35A14.1 14.1 0 1 1 30 35Z'
    )
    const up = clamp((t - 0.31) / 1.5)
    attr(air, 'cy', 35 - 27 * up ** 1.3)
    attr(air, 'cx', 43 + 0.95 * Math.sin(up * PI * 2))
    attr(air, 'r', 1.12 + up * 0.61)
    alpha(air, m * pulse(up, 0, 0.13, 0.78, 1))
    for (const [i, [delay, h]] of [
      [0, 6],
      [0.31, 4],
      [0.93, 6],
      [1.17, 3.9]
    ].entries()) {
      const z = clamp((t - delay) / 1.36)
      const el = n['air' + (i + 1)]
      const p = 1 - fadeIn(z, 0.7, 1)
      move(el, Math.sin(PI * z) * 0.63 * m, z === 1 ? 0 : -h * z * m)
      alpha(el, 1 - (1 - p) * m * (1 - fadeIn(t, delay + 1.36, delay + 2.06)))
    }
    mark(m * bell(t, 1.45, 2.73))
  }
}
