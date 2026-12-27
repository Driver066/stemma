// Small vector primitives shared by the eleven original landscapes, page
// endpieces, chapter illustrations and code landmarks. Random details are
// seeded so switching the system appearance never shuffles the composition.

// Attach each moving part to its drawing. The same groups are inert in
// static images, and don't depend on the order of the other shapes.
export const part = (name: string, drawing: string) => `<g data-part="${name}">${drawing}</g>`

export const rep = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, j) => f(j)).join('')
export const dot = (x: number, y: number, r: number, c: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
export const path = (d: string, c: string) => `<path fill="${c}" d="${d}"/>`
export const line = (d: string, c: string, w = 1) =>
  `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" d="${d}"/>`
export const g = (x: number, y: number, s: number, ang: number, stuff: string) =>
  `<g transform="translate(${x} ${y}) rotate(${ang}) scale(${s})">${stuff}</g>`
export function star(x: number, y: number, r: number, c: string, n = 4) {
  return g(
    x,
    y,
    r,
    0,
    path(
      'M' +
        rep(n * 2, (i) => {
          let a = (i * Math.PI) / n,
            rr = i % 2 ? (n === 5 ? 0.46 : 0.27) : 1
          return ' ' + (Math.sin(a) * rr).toFixed(3) + ' ' + (-Math.cos(a) * rr).toFixed(3)
        }) +
        'Z',
      c
    )
  )
}
export const flake = (x: number, y: number, s: number, c: string) =>
  g(
    x,
    y,
    s,
    0,
    rep(6, (i) => g(0, 0, 1, 60 * i, line('M0 0V-12M-3 -9L0 -6 3 -9M-2 -5L0 -3 2 -5', c, 1.12)))
  )
export const svg = (kind: string, box: string, stuff: string) =>
  `<svg viewBox="${box}" class="${kind}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${stuff}</svg>`
export const rand = (seed: number) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

export const el = (x: number, y: number, rx: number, ry: number, c: string) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`
export const rect = (x: number, y: number, w: number, h: number, c: string, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
export const fade = (o: number, stuff: string) => `<g opacity="${o}">${stuff}</g>`
export function grad(id: string, colors: string[], rad = false, hor = false) {
  const type = rad ? 'radialGradient' : 'linearGradient'
  return `<defs><${type} id="v_${id}" ${rad ? '' : hor ? 'x2="1" y2="0"' : 'x2="0" y2="1"'}>${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</${type}></defs>`
}
export const fill = (id: string) => 'url(#v_' + id + ')'
export const strokes = (x: number, y: number, s: number, c: string) => g(x, y, s, 0, line('M-8 1Q-4 -2 0 3Q3 -3 9 -4', c, 1.65))
export const skyStars = (col: string, r: () => number, wide = 240, h = 120, n = 42) =>
  rep(n, (i) => {
    let x = r() * wide,
      y = r() * h
    return i % 10 === 1 ? star(x, y, 2 + r() * 3, col) : dot(x, y, r() * 0.8 + 0.36, col)
  })
export const moon = (x: number, y: number, r: number, c: string, base: string) =>
  dot(x, y, r, c) + dot(x + r * 0.46, y - r * 0.25, r * 0.9, base)
export const cloud = (x: number, y: number, s: number, c: string) =>
  g(x, y, s, 0, path('M-45 0q3 -5 13 -5q5 -9 16 -6C-11 -27 10 -26 14 -12Q31 -14 34 -5Q43 -5 47 0Z', c))
export const paw = (x: number, y: number, s: number, ang: number, c: string) =>
  g(
    x,
    y,
    s,
    ang,
    path('M-7 4C-4 -3 -1 -6 3 -3Q10 1 8 6C5 10 2 5 -1 7Q-9 10 -7 4Z', c) +
      [
        [-9, -3],
        [-4, -8],
        [3, -9],
        [9, -4]
      ]
        .map(([j, k]) => el(j, k, 2.45, 3.4, c))
        .join('')
  )
export const leaf = (x: number, y: number, s: number, a: number, c: string) => g(x, y, s, a, path('M0 0Q-1 -13 18 -12Q16 0 0 0Z', c))
export const flower = (x: number, y: number, s: number, a: number, c: string, core: string) =>
  g(x, y, s, a, rep(5, (i) => g(0, 0, 1, 72 * i, el(0, -5.5, 3.7, 5, c))) + dot(0, 0, 3.4, core))
export const apple = (x: number, y: number, s: number, a: number, b: string, c: string) =>
  g(
    x,
    y,
    s,
    a,
    line('M0 1Q0 -4 -3 -8', b, 1.65) +
      leaf(0, -3, 0.47, -6, b) +
      path('M0 0C13 -7 14 9 7 16Q5 18 0 16C-4 19 -9 16 -10 9C-12 0 -7 -3 0 0Z', c) +
      el(-5, 4, 1.7, 2.4, '#fff1bdad')
  )
export function plane(x: number, y: number, s: number, a: number, c: string, c2: string, c3: string) {
  return g(
    x,
    y,
    s,
    a,
    path('M-49 -6L53 -26L-17 7Z', c) +
      path('M-17 7L-18 31L53 -26Z', c3) +
      path('M-18 31L-6 12L53 -26Z', c2) +
      path('M-12 9L53 -26L13 31Z', c)
  )
}
export const fir = (x: number, y: number, s: number, c: string) =>
  g(
    x,
    y,
    s,
    0,
    path(
      'M-2 0V-7L-25 -6L-14 -19L-21 -17L-10 -36L-16 -33L-7 -50L-11 -49L0 -79L11 -49L7 -50L17 -31L10 -34L21 -17L14 -20L24 -6L2 -7V0Z',
      c
    )
  )
export const dash = (d: string, c: string, w = 1, a = '3 4') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${a}"/>`
export function burst(x: number, y: number, r: number, c: string, c2: string, n = 21, seed = 7) {
  const dice = rand(seed)
  return g(
    x,
    y,
    r / 50,
    0,
    rep(n, (i) => {
      const w = 33 + dice() * 13,
        B = i % 3 === 0 ? c2 : c
      return g(
        0,
        0,
        1,
        (360 * i) / n + dice() * 2.8,
        line(`M0 ${-5 - dice() * 9}Q${3 * dice()} -19 ${1 + dice() * 4} ${-w + 6}`, B, i % 4 == 0 ? 2.1 : 1.45) +
          dot(3, -w + 1, 1.6, B) +
          dot(4, -w - 5, 0.86, c2) +
          dot(-1, -w / 2, 0.8, B)
      )
    }) + star(0, 0, 6, c2)
  )
}
