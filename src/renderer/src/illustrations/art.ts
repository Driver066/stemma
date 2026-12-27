import type { ColorTheme } from '../../../shared/colorThemes'
import {
  part,
  rep,
  dot,
  path,
  line,
  g,
  star,
  flake,
  svg,
  rand,
  el,
  rect,
  fade,
  grad,
  fill,
  strokes,
  skyStars,
  moon,
  cloud,
  paw,
  leaf,
  flower,
  apple,
  plane,
  fir,
  dash,
  burst
} from './vector'
import { titleCorner } from './corner'
import { chapterScene } from './manual'

function flight(n: boolean) {
  const r = rand(2641),
    blue = n ? '#9bc7ff' : '#3564bc',
    pale = n ? '#333847' : '#e2e9f2',
    mid = n ? '#384663' : '#ccd9ea',
    dim = n ? '#202736' : '#aec3e1'
  return (
    (n
      ? skyStars('#91b5df', r, 240, 161, 36) + moon(49, 68, 18, '#ffe5a6', '#1c1b1a')
      : dot(51, 77, 21, '#fad48e') + cloud(38, 92, 0.65, '#fffefa')) +
    part('high', cloud(217, 127, 1.19, pale)) +
    part('mid', cloud(59, 157, 1.65, pale)) +
    rect(0, 158, 240, 60, pale) +
    cloud(10, 172, 1.34, mid) +
    part('low', cloud(186, 180, 1.85, mid)) +
    rect(0, 180, 240, 31, mid) +
    cloud(225, 197, 1.3, dim) +
    cloud(47, 204, 1.55, dim) +
    rect(0, 203, 240, 10, dim) +
    part('trail', dash('M-18 176C40 190 117 130 81 118C50 107 53 164 135 98', blue, 1.6, '4 6')) +
    part('plane', plane(154, 77, 1.02, -12, n ? '#accbff' : '#5485d2', n ? '#7291c4' : '#edf7ff', n ? '#5176a9' : '#2e559a')) +
    part('bright', star(122, 42, 5, n ? '#f9db93' : '#78a1e2')) +
    part('spark', star(209, 83, 3.5, blue)) +
    part('wind', line('M84 73l20 -8M98 82l14 -5', blue, 1.4))
  )
}
function glacier(n: boolean) {
  const r = rand(207),
    ice = n ? '#dccfff' : '#f9ffff',
    lit = n ? '#9f91d1' : '#acd7e2',
    stone = n ? '#665989' : '#669db8',
    deep = n ? '#403b69' : '#38839b',
    water = n ? '#283153' : '#70bdcc'
  let aurora =
    grad('veil', ['#5684d500', '#77bbfb88', '#a7fffca8', '#b182e400']) +
    part('veil', path('M-20 43C54 98 129 0 199 36Q216 44 252 8V45C178 119 173 19 93 75C63 89 0 128 -28 68Z', fill('veil'))) +
    part('glow', fade(0.48, line('M-4 86C87 111 130 21 193 55Q214 70 252 34', '#98d5ff', 1.2)))
  return (
    (n
      ? aurora + skyStars('#fbddfd', r, 240, 100, 61)
      : dot(176, 73, 27, '#fff7d8') +
        part('gulls', strokes(36, 68, 0.9, deep) + strokes(55, 54, 0.54, deep) + strokes(48, 79, 0.48, deep))) +
    path('M0 105L36 75L74 112L105 87L136 104L171 83L193 102L229 78L240 83V149H0Z', lit) +
    path('M0 121L42 105L91 45L124 85L139 80L193 137L211 114L240 103V159H0Z', stone) +
    path(
      'M17 125L91 45L82 88L67 84L66 100L50 102L54 113Z M91 45L124 85L138 80L158 102L138 90L130 108L120 90L114 98L103 74L103 82Z M211 114L240 103V118L210 124Z',
      ice
    ) +
    path('M9 140L80 96L91 45L95 96L73 131L122 95L139 80L157 126L165 117L209 153H0Z', deep) +
    path('M-5 105L33 117L52 142L79 145L83 162L0 167Z M153 147L172 137L190 139L208 125L240 119V166L154 161Z', lit) +
    path('M0 103L35 115L45 127L10 119L0 120Z M151 148L171 136L190 137L211 122L240 117L223 129L204 131L195 141L179 139Z', ice) +
    rect(0, 151, 240, 57, water) +
    path('M0 149L47 161L25 166L0 169Z M240 141L187 153L164 168L240 179Z', deep) +
    part(
      'water',
      rep(31, (i) => line(`M${r() * 240} ${154 + r() * 56}h${r() * 23 + 3}`, i % 3 === 0 ? lit : ice + '82', 0.5 + r() * 1.4))
    ) +
    path('M-1 178L31 177L60 186L94 186L81 193H30L-2 187Z M173 186L208 172L246 179V183Z', ice) +
    path('M0 188L30 193H81L62 201H23L0 196Z M174 186L240 182V189L210 191Z', lit) +
    part(
      'boat',
      line('M128 177v-40', n ? '#bda5d1' : '#354f71', 1.5) +
        path('M126 139L109 170H126Z', n ? '#ffb779' : '#d9423a') +
        path('M130 149V170H143Z', ice) +
        path('M106 173H147L140 179H113Z', n ? '#df8598' : '#913650')
    ) +
    part('reflection', line('M117 182h19M123 185h10', n ? '#fcb07a' : '#b14e4b', 1.6))
  )
}

function inkboat(x: number, y: number, s: number, c: string, red: string) {
  return g(
    x,
    y,
    s,
    0,
    path('M-26 -4Q0 2 29 -6L20 1Q11 4 -17 3Z', c) +
      line('M11 -12L35 6', c, 1.15) +
      path('M6 -2L11 -14L15 -13L17 -4Z', red) +
      path('M5 -13L11 -17L18 -14Z', c) +
      line('M-16 -1Q-13 -11 -5 -9Q-1 -8 0 -2M-6 -9L2 -9L7 -3', c, 1.5) +
      line('M-25 6h39M-11 9h17', c + '91', 0.8)
  )
}
function ink(n: boolean) {
  const r = rand(56),
    s = n ? '#d5ceb3' : '#292e2c',
    c = n ? '#77756b' : '#787e74',
    paper = n ? '#1c1b1a' : '#f2f0e5',
    red = n ? '#dd6a51' : '#bf4133'
  function hill(id: string, pts: number[][], b: number, col: string) {
    const drawing = pts
      .map(([x, y], i) => {
        if (!i) return ''
        const [x0, y0] = pts[i - 1]
        return rep(7, (j) => {
          let t = (j + 1) / 7
          return `L${(x0 + t * (x - x0)).toFixed(1)} ${(y0 + t * (y - y0) + (r() - 0.5) * 5).toFixed(1)}`
        })
      })
      .join('')
    return (
      grad('ink' + id, [col, col + 'a9', col + '00']) +
      path('M' + pts[0].join(' ') + drawing + 'L240 ' + b + 'H0Z', fill('ink' + id))
    )
  }
  const pine = (x: number, y: number, a: number) =>
    g(
      x,
      y,
      a,
      0,
      path('M-4 0Q4 -23 -2 -41Q-5 -53 9 -66Q-2 -53 1 -43Q8 -23 3 0Z', s) +
        line('M4 -26L-14 -43L-19 -43M0 -46L17 -51L20 -59M3 -32L20 -37L23 -43', s, 1.8) +
        [
          [9, -64, 16],
          [-17, -45, 16],
          [22, -43, 12],
          [20, -55, 13],
          [-6, -54, 15]
        ]
          .map(([x, y, w]) => el(x, y, w, 3.8, s) + rep(14, () => dot(x + r() * w * 2 - w, y - 5 * r(), r() * 3.8 + 1, s)))
          .join('')
    )
  return (
    dot(89, 65, 18, n ? '#f8e7bd' : '#dc6346') +
    hill(
      'a',
      [
        [0, 77],
        [17, 70],
        [42, 93],
        [66, 81],
        [98, 110],
        [119, 95],
        [139, 77],
        [150, 83],
        [171, 63],
        [207, 107],
        [220, 95],
        [240, 104]
      ],
      148,
      n ? '#595957' : '#c7c6ba'
    ) +
    hill(
      'b',
      [
        [0, 62],
        [20, 89],
        [37, 49],
        [53, 87],
        [63, 93],
        [76, 112],
        [103, 123],
        [129, 132],
        [153, 111],
        [194, 103],
        [211, 65],
        [227, 83],
        [240, 78]
      ],
      156,
      n ? '#706c5f' : '#8c9186'
    ) +
    fade(
      0.72,
      hill(
        'c',
        [
          [0, 104],
          [17, 91],
          [36, 118],
          [53, 110],
          [73, 132],
          [115, 156],
          [142, 158],
          [195, 117],
          [215, 124],
          [240, 86]
        ],
        169,
        n ? '#92907d' : '#49564e'
      )
    ) +
    rep(45, (i) => {
      const x = r() * 240,
        y = 143 + r() * 66
      return line(`M${x} ${y}h${r() * 31}`, i % 4 === 0 ? c + '91' : c + '42', r() * 0.8 + 0.3)
    }) +
    fade(0.75, path('M0 158Q43 146 73 164L87 165H0Z M146 154L240 153V136Q179 153 146 154Z', c)) +
    part('boat', inkboat(132, 177, 0.9, s, red)) +
    path('M0 176L9 174L24 167L45 176L56 190L79 197L93 208H0Z M240 177V208H195L204 199L217 195L221 184Z', s) +
    pine(25, 178, 0.91) +
    pine(48, 186, 0.54) +
    pine(238, 194, 0.72) +
    part('gulls', strokes(124, 68, 0.55, s) + strokes(140, 52, 0.68, s) + strokes(144, 64, 0.36, s) + strokes(160, 44, 0.42, s)) +
    rect(19, 30, 9, 14, red, 1.1) +
    line('M21 33h5v8h-5v-5h3m0 -4v3m-1 4h3', paper, 0.7)
  )
}
function kitten(n: boolean) {
  const r = rand(955),
    lilac = n ? '#bda8f8' : '#aaa0e5',
    milk = n ? '#ebe4fa' : '#fff7ee',
    ink = '#493d62',
    pink = n ? '#f6a8cc' : '#e995a8',
    peach = '#fec39f',
    blue = n ? '#8392d1' : '#758bcc',
    green = n ? '#97d6c7' : '#81c2bb'
  function book(x: number, y: number, w: number, c: string, a: number) {
    return g(
      x,
      y,
      1,
      a,
      rect(0, 0, w, 18, c, 5) +
        rect(11, 3, w - 9, 12, milk, 1.6) +
        rect(4, 0.7, 39, 16, c, 4) +
        line(`M49 7H${w - 4} M63 11h${w - 72}`, ink + '25', 1) +
        line('M9 2v14M37 2v14', milk, 0.85) +
        star(23, 9, 5, milk)
    )
  }
  const cat =
    part('back', el(137, 130, 57, 26, lilac)) +
    path(
      'M62 134Q57 121 66 109L67 78Q68 74 72 77L91 94Q102 91 115 95L135 80Q139 79 138 85L136 109Q149 146 119 150Q68 158 62 134Z',
      lilac
    ) +
    path('M71 86L71 104L83 97Z M132 88L120 98L130 104Z', pink) +
    path('M87 131Q100 123 110 131Q132 130 130 141C127 156 72 156 71 141Q70 128 87 131Z', milk) +
    g(98, 97, 0.9, 0, path('M-10 -2q0 13 5 12l2 -13M0 -3q1 20 5 13l2 -13M10 -2q0 16 5 11l3 -10', blue)) +
    (n
      ? part('eyes', dot(81, 121, 5.5, ink) + dot(117, 121, 5.5, ink) + dot(80, 119, 1.8, milk) + dot(116, 119, 1.8, milk))
      : line('M74 121q6 7 13 0M112 121q7 7 13 0', ink, 2.1)) +
    el(75, 131, 6, 2.6, pink) +
    el(124, 131, 6, 2.6, pink) +
    path('M94 130Q99 128 103 130L99 134Z', ink) +
    line('M99 133q-3 6 -7 2M99 133q3 6 7 2', ink, 1.6) +
    line('M69 131l-15 -2 M70 135l-13 3M132 131l13 -3M132 135l15 3', ink, 1.1) +
    part('tail', line('M170 130C212 136 198 75 180 88', lilac, 14)) +
    part('tip', line('M185 87Q182 87 180 88', milk, 14)) +
    part('stripes', line('M164 108l3 9M154 107l2 7', blue, 5.4)) +
    el(77, 151, 13, 6.7, milk) +
    el(121, 151, 13, 6.7, milk) +
    line('M75 153v4M80 153v4M118 153v4M123 153v4', pink, 1.1)
  return (
    (n
      ? moon(86, 49, 15, '#fbdfac', '#181825') + skyStars('#d6c5fe', r, 234, 105, 21)
      : cloud(139, 61, 0.78, '#ffffffaa') + cloud(41, 93, 0.44, '#fff')) +
    el(118, 191, 107, 9, n ? '#121221' : '#d1d5e3') +
    book(28, 173, 169, green, 0) +
    book(43, 156, 160, blue, -0.7) +
    path('M167 156H180V183L173 177L167 183Z', pink) +
    g(
      51,
      116,
      0.84,
      -4,
      line('M-12 9C-41 -6 -42 31 -14 28', peach, 7) +
        path('M-23 0H26Q28 45 1 47Q-23 44 -23 0Z', peach) +
        el(1, 1, 25, 5, milk) +
        el(1, 2, 20, 3.5, '#92604a') +
        star(-7, 24, 6, milk) +
        part(
          'steam',
          line('M-4 -11C-17 -21 8 -26 -5 -39', n ? '#faedef9a' : '#fff', 3) +
            line('M7 -17C-1 -24 16 -28 9 -37', n ? '#faedef9a' : '#fff', 3)
        )
    ) +
    cat +
    star(160, 69, 7, n ? peach : blue) +
    star(22, 69, 5, pink) +
    star(210, 55, 4.5, lilac) +
    star(55, 55, 4, green) +
    (n
      ? dot(155, 44, 2, pink)
      : part('sleep', line('M109 74l7 -6 -8 -1 8 -7', ink, 1.7) + line('M122 53l12 -10 -10 -1 10 -9', ink, 1.7)))
  )
}

function rose(n: boolean) {
  const r = rand(326),
    sun = n ? '#ffdbaf' : '#ffe4b5',
    sky = n ? '#232136' : '#f2e9e1',
    c = n ? '#a18ac5' : '#d48485',
    a = n ? '#443b65' : '#e6b6a9',
    b = n ? '#65557f' : '#c78083',
    d = n ? '#353351' : '#877287',
    e = n ? '#151f34' : '#386070',
    mist = n ? '#dfaab9' : '#ffe2b8'
  const grove = (col: string, base: number, h: number) =>
    rep(22, (i) => {
      let x = i * 12 - 4,
        y = base - (x - 120) ** 2 * 0.001
      return fir(x, y, 0.16 + r() * 0.27 + (Math.abs(x - 114) / 119) * h, col)
    })
  return (
    grad('sunset', [sky + '00', n ? '#734b7a' : '#f6c2a5', n ? '#dc8e9c' : '#f8ceac']) +
    rect(0, 15, 240, 131, fill('sunset')) +
    (n ? skyStars('#efced0', r, 230, 92, 30) + moon(119, 62, 22, sun, '#453052') : dot(119, 91, 31, sun)) +
    part('clouds', fade(0.65, cloud(36, 75, 0.85, a) + cloud(211, 52, 0.76, a) + cloud(164, 87, 0.76, a))) +
    line('M14 84h74M167 65h58M181 96h38', mist, 1.1) +
    path('M0 83Q34 67 81 104Q120 122 144 98Q185 67 245 77V147H0Z', b) +
    path('M0 97C69 88 105 143 155 112C197 87 209 104 240 97V160H0Z', d) +
    grove(d, 144, 0.12) +
    grad('pool', [n ? '#bb799a' : '#efaca1', n ? '#65537d' : '#ab8290', n ? '#49406b' : '#679097']) +
    rect(0, 146, 240, 62, fill('pool')) +
    part(
      'water',
      rep(27, (i) =>
        line(
          `M${119 + (r() - 0.5) * (15 + 1.18 * i) - r() * 7} ${148 + i * 2.24}h${3 + r() * 17}`,
          sun + (i % 3 ? 'c2' : '8c'),
          1.15
        )
      )
    ) +
    path('M0 127Q89 136 105 147L0 161Z M240 124L141 147L240 157Z', e) +
    fade(
      0.4,
      '<g transform="translate(0 300) scale(1 -.9)">' +
        [2, 29, 48, 71, 179, 198, 222].map((x, i) => fir(x, 163, [0.99, 1.5, 0.71, 0.48, 0.5, 0.84, 1.6][i], e)).join('') +
        '</g>'
    ) +
    [2, 29, 48, 71, 179, 198, 222].map((x, i) => fir(x, 148, [1.09, 1.5, 0.71, 0.48, 0.51, 0.84, 1.6][i], e)).join('') +
    path('M0 175L94 208H0Z M240 165L165 208H240Z', e) +
    rep(10, (i) => {
      const x = i % 2 ? r() * 47 : 192 + r() * 47
      return flower(x, 190 + r() * 23, 0.41 + r() * 0.55, i * 24, i % 3 ? c : mist, sun)
    }) +
    (n ? '' : part('gulls', strokes(74, 51, 0.64, d) + strokes(95, 44, 0.4, d)))
  )
}
function saturn(x: number, y: number, sc: number, c: string, band: string, ring: string, m: string) {
  return g(
    x,
    y,
    sc,
    -21,
    el(0, 0, 34, 34, c) +
      path('M-32 -12Q0 -1 32 -12L34 -4Q0 9 -34 -4Z M-30 16Q0 24 30 16L24 24Q0 30 -24 24Z', band) +
      line('M-33 -9 C-88 -9 -88 15 0 15S88 -6 33 -9', ring, 3) +
      line('M-33 -13C-106 -8 -88 20 0 20S106 -9 33 -13', m, 1.2) +
      line('M-24 -19Q-16 -28 -8 -28', m, 2)
  )
}
function chalk(n: boolean) {
  const r = rand(615),
    c = n ? '#a4d3f6' : '#36588d',
    yellow = n ? '#ffda74' : '#e3a131',
    pink = n ? '#f1a5af' : '#bb6356',
    m = n ? '#e6eed6' : '#608769',
    s = n ? '#304a3e' : '#ffedb8'
  return (
    (n
      ? skyStars('#c1e4ce', r, 240, 190, 40)
      : rep(12, (i) => line(`M${5 + i * 21} 24v171`, m + '42', 0.74)) +
        rep(9, (i) => line(`M5 ${25 + i * 21}h231`, m + '42', 0.74))) +
    part(
      'orbit',
      g(
        119,
        108,
        1,
        -23,
        `<ellipse rx="117" ry="51" fill="none" stroke="${m}" stroke-width="1.1" stroke-dasharray="6 4"/><ellipse rx="130" ry="72" fill="none" stroke="${c}" stroke-width=".75" opacity=".74"/>`
      )
    ) +
    saturn(118, 108, 1.11, n ? '#dfac62' : s, n ? '#eec982' : '#f3c66f', c, n ? '#f8f1e0' : '#456a9c') +
    part('pink', dot(51, 80, 11, pink) + path('M42 78Q51 85 61 78Q54 91 44 87Z', '#ffddaa99')) +
    part('blue', dot(174, 153, 6.6, c)) +
    part('little', dot(205, 47, 4.4, pink)) +
    [
      [27, 126],
      [174, 39],
      [151, 177],
      [214, 96],
      [81, 50],
      [118, 34],
      [69, 158]
    ]
      .map(([x, y], i) => part('star' + i, star(x, y, i % 2 ? 5 : 7, i % 2 ? pink : yellow)))
      .join('') +
    line('M34 164q-7 -10 1 -17M31 150l4 -4 2 6 M154 53l6 -4m-3 9 10 -4', m, 1.45) +
    line('M177 121l11 5m-4 -6 5 6 -7 1', c, 1.5) +
    (n
      ? g(146, 199, 1, -4, rect(0, -5, 36, 7, '#ebeddb', 2) + rect(40, -6, 21, 7, pink, 2))
      : g(
          22,
          193,
          1,
          -12,
          rect(3, -4, 53, 8, yellow, 1) +
            rect(0, -4, 10, 8, pink, 1) +
            path('M56 -4L69 0L56 4Z', '#eacda3') +
            path('M64 -1.6L69 0L64 1.6Z', c)
        ))
  )
}
function bridge(n: boolean) {
  const c = n ? '#a9e3ff' : '#326790',
    d = n ? '#588fbd' : '#7c9aab',
    a = n ? '#f5ca76' : '#b86937',
    f = n ? '#113456' : '#d2e1e8',
    r = rand(11)
  let draft = fade(
    0.7,
    rep(10, (i) => line(`M${i * 26 + 3} 43v157`, d, 0.5)) + rep(6, (i) => line(`M8 ${45 + i * 29}h224`, d, 0.5))
  )
  const pier = (x: number) =>
    g(
      x,
      0,
      1,
      0,
      rect(-8, 62, 16, 109, f) +
        line('M-8 170V59h16v111M-4 59V46h8v13M-8 77H8M-8 80H8M-8 138H8M-10 66H10 M-10 68H10 M-9 163H9', c, 1.4) +
        line('M-5 140V87L0 80L5 87V140M-6 65H6M0 46V36', c, 0.95) +
        rect(-13, 168, 26, 8, c) +
        rect(-6, 50, 12, 3, a)
    )
  let hang = rep(13, (i) => {
    let x = 56 + 10 * i,
      y = 67 + 64 * (1 - ((x - 116) / 70) ** 2)
    return line(`M${x} ${y}V145`, d, 0.9)
  })
  return (
    draft +
    fade(0.78, dot(155, 79, 24, n ? '#f7cd812e' : '#f6d9ad')) +
    line('M46 35V22M186 35V22M46 28H186M52 25L46 28L52 31 M180 25L186 28L180 31', a, 1) +
    line('M18 50v115M11 46h18M11 168h18M14 50l8 -8 M14 172l8 -8', d, 1) +
    hang +
    rep(4, (i) => line(`M${i * 10} ${131 - i * 11}V144 M${240 - i * 11} ${127 - i * 11}V144`, d)) +
    line('M-3 133Q22 108 46 67Q116 195 186 67Q213 109 243 130M-3 128Q22 102 46 62Q116 190 186 62Q213 104 243 125', c, 1.45) +
    pier(46) +
    pier(186) +
    rect(0, 144, 240, 10, f) +
    rep(20, (i) => line(`M${i * 12} 154l6 -10l6 10`, d, 1)) +
    line('M-2 144H244 M0 154H240', c, 1.8) +
    line('M0 139H240M8 179H235', a, 1) +
    part(
      'water',
      rep(36, () => line(`M${r() * 240} ${183 + r() * 24}h${3 + 20 * r()}`, d, 0.9))
    ) +
    part('gulls', strokes(83, 68, 0.61, c) + strokes(101, 59, 0.37, c) + strokes(91, 81, 0.35, c))
  )
}

function sprig(x: number, y: number, s: number, a: number, green: string, soft: string) {
  return g(
    x,
    y,
    s,
    a,
    line('M0 0Q5 -28 32 -45', green, 1.7) +
      leaf(3, -11, 1.2, 34, green) +
      leaf(6, -18, 1.2, -97, soft) +
      leaf(13, -26, 1.17, 18, soft) +
      leaf(19, -34, 0.87, -80, green) +
      leaf(26, -40, 0.95, -5, green)
  )
}
function vase(n: boolean) {
  const r = rand(1998),
    c = n ? '#ffc87c' : '#438576',
    mint = n ? '#80b497' : '#4d9585',
    leafy = n ? '#abc4a2' : '#32685e',
    petal = n ? '#ffb27b' : '#f2ac76',
    white = n ? '#ffe5b9' : '#ffffff',
    dark = n ? '#633512' : '#a2c5bd',
    shadow = n ? '#140f0c' : '#c5ddd3'
  const bottle = n
    ? 'M97 91H137V110C137 119 158 118 158 136V177Q158 188 145 189H89Q76 188 76 177V136C76 119 97 119 97 110Z'
    : 'M96 93H137Q127 115 149 126C180 146 168 178 147 189H86C55 170 58 141 83 125Q104 113 96 93Z'
  return (
    grad(
      'glass',
      n ? ['#74390f', '#c56e19', '#844514', '#4f260e', '#b4610e'] : ['#92bfb9', '#e2f1ea', '#ffffff', '#fbfffd', '#96bdb8'],
      false,
      true
    ) +
    grad('sunbeam', [n ? '#f3ae4420' : '#fff7cfbe', n ? '#f3ae4400' : '#ffffff00'], true) +
    dot(117, 114, 105, fill('sunbeam')) +
    fade(
      0.6,
      rep(13, (i) => {
        let x = r() * 188 + 26,
          y = r() * 150 + 26
        return i % 4 === 0 ? star(x, y, 4.3, c) : dot(x, y, 1.1, c)
      })
    ) +
    el(122, 190, 94, 8, shadow) +
    el(118, 188, 49, 5, n ? '#291609' : '#7eb2a5') +
    part(
      'sprigs',
      sprig(119, 111, 1.62, -51, mint, leafy) + sprig(107, 102, 1.33, 21, leafy, mint) + sprig(125, 105, 1.07, 62, mint, leafy)
    ) +
    part(
      'stems',
      line('M119 110Q128 35 157 33 M106 111Q75 51 44 62', leafy, 1.6) +
        flower(159, 33, 1.45, 15, petal, white) +
        flower(44, 62, 1.1, -15, white, petal) +
        flower(65, 63, 0.72, 36, petal, white)
    ) +
    path(bottle, fill('glass')) +
    el(117, 93, 21.5, 4, n ? '#99551f' : '#5c8b86') +
    rect(95, 92, 44, 6, fill('glass'), 3) +
    (n
      ? line('M104 98L116 164M122 98L109 174', '#ffd0854f', 1.8) +
        rect(89, 134, 55, 35, '#f4d9a7', 4) +
        rect(92, 137, 49, 29, '#f4e6be', 2) +
        sprig(108, 161, 0.4, 0, '#754c28', '#93724b') +
        line('M84 136v37m66 -46v42 M101 108v-7', '#ffd489b0', 2.65)
      : line('M100 107Q117 111 132 107M102 110Q117 114 130 110M80 181Q114 187 154 181', mint, 1.6) +
        sprig(98, 173, 0.84, 2, c, '#73b1a6') +
        flower(135, 134, 0.75, 14, '#267668', '#f5c580') +
        flower(97, 147, 0.59, -11, '#62a39b', white)) +
    line('M30 178Q81 201 111 191', leafy, 1.3) +
    leaf(56, 187, 1.45, -109, mint) +
    leaf(74, 190, 1, 53, leafy) +
    leaf(72, 189, 1.3, -131, leafy) +
    flower(53, 185, 1, -17, petal, white) +
    g(
      179,
      143,
      1,
      0,
      el(7, 45, 28, 3.5, dark) +
        path('M-17 6H24L28 36Q30 45 19 45H-12Q-23 45 -21 36Z', n ? '#745030' : '#c4845f') +
        rect(-17, 1, 42, 10, n ? '#a67a4c' : '#efb580', 3) +
        line('M-12 16h30M-12 37h30', white, 1) +
        leaf(-3, 33, 0.75, -2, white)
    )
  )
}
function orchard(n: boolean) {
  const r = rand(609),
    f = n ? '#452a38' : '#dcc180',
    d = n ? '#5c4640' : '#b1bb6e',
    field = n ? '#725539' : '#e9b75d',
    shade = n ? '#382431' : '#91a252',
    ground = n ? '#32202a' : '#7b904e',
    ink = n ? '#2b171c' : '#67401c',
    glow = n ? '#ffe781' : '#fff3a3'
  let layers = [n ? '#354535' : '#557b3b', n ? '#465739' : '#739442', n ? '#596540' : '#a2b94e']
  let fruit = [
    [75, 90],
    [82, 122],
    [102, 103],
    [114, 74],
    [134, 85],
    [157, 125],
    [175, 105],
    [187, 85],
    [152, 63],
    [150, 105],
    [54, 111],
    [202, 120]
  ]
  const fire = (x: number, y: number, s: number) => g(x, y, s, 0, dot(0, 0, 16, fill('fly')) + dot(0, 0, 2.2, '#fff699'))
  const boughs =
    path(
      'M100 205Q122 200 121 166Q92 137 72 113Q112 145 121 144L113 100L130 135L148 90L138 142L181 110Q172 132 139 155Q133 193 154 205Z',
      ink
    ) + line('M128 181Q134 124 88 99 M137 155Q170 136 172 89', ink, 5)
  return (
    grad('fly', ['#ffe970a8', '#ffbf4130', '#ffb20000'], true) +
    (n
      ? skyStars('#e5b581', r, 230, 107, 32) + moon(44, 52, 19, '#ffe4a4', '#201519')
      : dot(43, 66, 21, '#f7bc52') +
        cloud(29, 84, 0.8, '#fff9e4') +
        cloud(196, 44, 0.61, '#fff8e5') +
        part('gulls', strokes(62, 35, 0.61, '#906838')) +
        strokes(77, 28, 0.45, '#906838')) +
    path('M0 129Q54 98 109 143T240 111V208H0Z', f) +
    path('M0 153Q108 131 164 153Q207 130 240 134V208H0Z', d) +
    path('M0 152Q117 165 240 146V208H0Z', field) +
    rep(5, (i) => line(`M${-41 + i * 27} 192Q${60 + i * 16} 158 ${137 + i * 5} 154`, f, 2.7)) +
    path('M0 184Q96 158 156 180T240 171V208H0Z', shade) +
    rep(7, (i) =>
      g(
        i * 18 - 5,
        156 + i * 1.5,
        0.96,
        1,
        rect(0, 0, 4, 22, n ? '#987558' : '#b28145') + line('M0 6l20 2 M0 14l20 2', n ? '#ba9162' : '#e8c075', 2.6)
      )
    ) +
    path('M0 200Q123 178 240 186V208H0Z', ground) +
    el(141, 196, 77, 6, n ? '#211621' : '#576e35') +
    [
      [125, 98, 55],
      [83, 108, 39],
      [175, 99, 43],
      [194, 113, 26],
      [100, 79, 35],
      [140, 69, 39]
    ]
      .map(
        ([x, y, m]) =>
          el(x, y, m, m * 0.8, layers[0]) +
          rep(12, (i) => {
            const a = r() * Math.PI * 2,
              k = m * (0.65 + r() * 0.23)
            return dot(
              x + k * Math.cos(a),
              y + 0.84 * k * Math.sin(a),
              m * (0.2 + r() * 0.22),
              layers[Math.sin(a) > 0.2 ? 0 : i % 6 === 2 ? 2 : 1]
            )
          })
      )
      .join('') +
    boughs +
    [
      [95, 80, 25],
      [126, 63, 21],
      [159, 93, 24],
      [131, 110, 23],
      [69, 103, 21],
      [182, 78, 19],
      [192, 113, 19],
      [123, 77, 18]
    ]
      .map(([x, y, s]) => dot(x, y, s, layers[1]) + el(x - 3, y - 10, s * 0.77, s * 0.62, layers[2]))
      .join('') +
    part(
      'leaves',
      rep(64, (i) => {
        const a = r() * Math.PI * 2,
          k = r() ** 0.55
        return leaf(
          128 + k * 74 * Math.cos(a),
          93 + k * 42 * Math.sin(a),
          0.2 + r() * 0.28,
          r() * 360,
          n ? '#a9aa655a' : i % 2 ? '#c9d775b8' : '#37562b78'
        )
      })
    ) +
    part(
      'apples',
      fruit
        .map(([x, y]) => apple(x, y, 0.49 + r() * 0.18, r() * 27 - 14, n ? '#afbc69' : '#354a20', n ? '#b75237' : '#ce4131'))
        .join('')
    ) +
    part('fallen', apple(168, 188, 0.78, 27, n ? '#ccce74' : '#365828', n ? '#ae5345' : '#cc3c27')) +
    rep(16, (i) =>
      flower(r() * 238, 190 + r() * 21, 0.15 + r() * 0.23, i * 15, n ? '#be9455' : i % 2 ? '#fffae0' : '#f9cb67', glow)
    ) +
    (n
      ? part(
          'flies',
          [
            [26, 118],
            [39, 165],
            [62, 142],
            [51, 193],
            [81, 172],
            [91, 60],
            [99, 152],
            [138, 41],
            [147, 131],
            [160, 168],
            [185, 147],
            [197, 54],
            [220, 175],
            [221, 92]
          ]
            .map(([x, y]) => fire(x, y, 0.55 + r() * 0.7))
            .join('')
        )
      : '')
  )
}
export function tailpiece(i: ColorTheme, n: boolean) {
  const gold = n ? '#ffd685' : '#c28739',
    mint = n ? '#a7d3ad' : '#397767',
    blue = n ? '#a9d3ff' : '#39688b',
    rose = n ? '#eea1a8' : '#c36a73',
    lav = n ? '#c7aff8' : '#967fbe'
  let out = ''
  switch (i) {
    case 'christmas':
      out = flake(-21, 1, 0.73, mint) + star(0, -1, 11, gold, 5) + flake(21, 1, 0.73, mint)
      break
    case 'new-year-2027':
      out = star(-21, 2, 5, lav) + burst(0, 0, 16, gold, rose, 13) + star(21, -4, 5, gold)
      break

    case 'stemma':
      out =
        dash('M-41 4Q-22 -5 -29 -10C-38 -14 -40 5 -14 5L-1 1', blue, 1.28, '2 3') +
        plane(8, -1, 0.39, -8, n ? '#9ebef5' : '#5983cd', n ? '#7994c6' : '#b0c6e7', n ? '#5f81b9' : '#2e558a') +
        star(32, 5, 3, gold)
      break
    case 'glacier':
      out = n
        ? line('M-29 3L-13 -6L2 5L21 -6L31 -2', '#9982c6') +
          [
            [-29, 3],
            [-13, -6],
            [2, 5],
            [21, -6],
            [31, -2]
          ]
            .map(([x, y], i) => star(x, y, i % 2 === 0 ? 3.2 : 5.8, i % 2 ? lav : '#ffdfab'))
            .join('')
        : dot(14, -6, 6, '#f2bf66') +
          path('M-30 7L-13 -8L-5 -1L4 -13L28 7Z', '#75adbf') +
          path('M-27 6L-13 -8L-15 4L-9 -1L-5 -1L4 -13L-1 7Z', '#3c839c') +
          line('M-30 10H7M15 10h8', '#79aebb', 1.3)
      break
    case 'paper':
      out =
        inkboat(-3, 3, 0.85, n ? '#cecab9' : '#49544f', '#b5362e') +
        strokes(-25, -6, 0.51, n ? '#b3afa3' : '#49544f') +
        rect(32, -9, 5, 9, '#b53828', 0.6)
      break
    case 'catppuccin':
      out = paw(-19, 3, 0.76, -24, lav) + paw(1, -4, 0.77, 9, rose) + paw(21, 4, 0.74, 22, lav) + star(35, -6, 3, gold)
      break
    case 'rose-pine':
      out =
        line('M-30 9Q-9 -3 17 2M23 7L-7 2', mint, 1.5) +
        leaf(-19, 5, 0.61, -84, mint) +
        leaf(-5, 1, 0.68, -38, mint) +
        leaf(17, 3, 0.64, 4, mint) +
        leaf(20, 5, 0.5, 71, mint) +
        flower(7, -2, 1.02, -7, rose, gold) +
        flower(-12, 4, 0.6, 16, n ? '#ffd7ca' : '#dca49b', gold)
      break
    case 'graph':
      out =
        saturn(-1, 0, 0.3, n ? '#d79963' : '#fcde98', gold, blue, blue) +
        star(-27, -6, 4.3, gold) +
        star(28, 3, 5.4, n ? '#e9c7ca' : '#bf6763') +
        dot(-34, 5, 1.5, mint)
      break
    case 'blueprint':
      out =
        dash('M-23 9Q0 -7 23 9', blue, 1.1, '2 2') +
        line('M-11 10L0 -8L11 10M0 -8V-13M-7 1H7', blue, 2.1) +
        dot(0, -7, 3.5, gold) +
        line('M-26 -5h8M-22 -9v8M19 -5h8M23 -9v8', blue)
      break
    case 'porcelain':
      out =
        sprig(-11, 11, 0.53, 13, mint, n ? '#ccda99' : '#7ba69c') +
        flower(17, -7, 0.67, 14, n ? '#fdb668' : '#c78956', n ? '#714b24' : '#fff0b7') +
        el(-23, 7, 3.7, 1.4, n ? '#edc17e' : '#7fa199')
      break
    case 'orchard':
      out = n
        ? dash('M-35 5Q-18 -12 -11 0T3 6', '#d6a355', 1.1, '2 3') +
          el(7, -4, 4, 8, '#e4d3a8') +
          g(18, -3, 1, 37, el(0, 0, 4, 8, '#fbdf99')) +
          el(12, 4, 4.6, 6.6, '#ffd47e') +
          dot(12, -2, 3.7, '#b87a4c') +
          star(30, 3, 5, gold) +
          dot(-29, -6, 1.8, gold)
        : apple(0, -6, 1.02, 0, '#526d30', '#b74230') +
          leaf(16, 3, 0.67, 14, '#7f9b41') +
          leaf(-13, 3, 0.66, -119, '#6d8b41') +
          flower(-27, 4, 0.51, 10, '#c79842', '#fff0a2')
      break
  }
  return svg(
    'footmark',
    '-102 -18 204 36',
    fade(
      0.47,
      line('M-98 0h52M46 0H98', 'var(--soft)', 0.87) + dot(-45, 0, 1.43, 'var(--soft)') + dot(45, 0, 1.43, 'var(--soft)')
    ) + out
  )
}
function grain(id: string) {
  return `<defs><filter id="grain${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".62" numOctaves="3" stitchTiles="stitch"/></filter><linearGradient id="blend${id}" x2="0" y2="1"><stop stop-color="white" stop-opacity="0"/><stop offset=".35" stop-color="white"/></linearGradient><mask id="fade${id}"><rect width="220" height="248" fill="url(#blend${id})"/></mask></defs><rect mask="url(#fade${id})" width="220" height="248" filter="url(#grain${id})" opacity=".24" style="mix-blend-mode:overlay"/>`
}
function glimmer(x: number, y: number, r: number, c: string) {
  if (r < 7) return dot(x, y, r, c + '28')
  const id = 'light' + x + '_' + y
  return (
    `<defs><radialGradient id="${id}"><stop stop-color="${c}" stop-opacity=".3"/><stop offset=".52" stop-color="${c}" stop-opacity=".09"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>` +
    dot(x, y, r, 'url(#' + id + ')')
  )
}
function snow(l: boolean) {
  const rng = rand(922)
  const a = l ? '#21423f' : '#dfe6d7',
    b = l ? '#29534c' : '#bbcec0',
    d = l ? '#3b6760' : '#93b4a1',
    s = l ? '#c6ddce' : '#fffdf3',
    sn = l ? '#82afa4' : '#e5eddf',
    c = l ? '#ffd174' : '#e2a237'
  const distant = (x: number, y: number, h: number, col: string) =>
    g(
      x,
      y,
      h / 100,
      0,
      path('M0 -100L-9 -72L-5 -73L-16 -53L-9 -56L-22 -30L-13 -34L-27 0H26L13 -34L22 -31L9 -55L15 -52L4 -73L9 -71Z', col)
    )
  const house = g(
    39,
    200,
    0.96,
    -2,
    path('M-24 -2V-31L-11 -50L7 -31L27 -24V0Z', '#a53228') +
      path('M-11 -50L11 -49L28 -28L5 -28Z', '#6e3927') +
      path('M-22 -30L-10 -48L6 -28V-1H-22Z', '#ce482e') +
      path('M7 -53H13V-43H7Z', '#923521') +
      line('M6 -54h8', s, 2.7) +
      line('M-28 -28L-11 -53L11 -52L29 -28H6L-11 -53', s, 4.5) +
      path('M-14 -37h6v7h-6Z M-17 -23h12v13h-12Z M12 -21h8v9h-8Z', '#ffd992') +
      line('M-11 -23v13M-17 -17h12 M16 -21v9 M12 -17h8', '#be422d', 1.4) +
      part('smoke', path('M9 -60Q-2 -67 17 -73Q34 -83 19 -94Q44 -82 22 -70Q8 -64 13 -60Z', l ? '#b2cfc155' : '#ccd5c5aa'))
  )
  let tree = ''
  const pine = l ? ['#32695b', '#115046', '#0e4839', '#0b392f'] : ['#31805b', '#287452', '#1c6246', '#11533d']
  for (let i = 3; i >= 0; i--) {
    const w = [23, 39, 51, 66][i],
      y = [65, 88, 116, 143][i],
      h = [53, 59, 64, 76][i]
    tree += g(
      145,
      y,
      w / 60,
      -2 + i,
      `<g transform="scale(1 ${(h * 60) / (w * 68)})">` +
        path(
          'M0 0Q-17 41 -56 55 Q-64 61 -45 62L-36 61Q-37 69 -21 65L-10 63Q-4 69 7 65L19 62Q29 68 42 62Q62 64 58 57Q21 37 0 0Z',
          pine[i]
        ) +
        path('M-56 54Q-35 47 -18 29Q-19 37 -33 46Q-42 54 -51 56Z', s) +
        path('M30 39Q42 47 55 53Q45 55 36 49T30 39Z', s) +
        path('M-36 61Q-27 56 -14 52Q-20 60 -36 61Z', s) +
        path('M12 55Q19 56 29 60Q20 62 13 58Z', s) +
        '</g>'
    )
  }
  const wire = Array.from({ length: 3 }, (_, i) => {
    let w = [15, 28, 42][i],
      y = [100, 131, 164][i]
    return (
      line(`M${145 - w} ${y} q${w} ${w * 0.88} ${w * 2} -4`, '#efbd62', 1.35) +
      rep(5 + i * 3, (j) => {
        const t = (j + 0.49) / (5 + i * 3)
        let px = 145 - w + 2 * t * w,
          py = y + 2 * (1 - t) * t * w * 0.88 - 4 * t * t
        return glimmer(px, py, 5, '#ffdd61') + part('bulb', dot(px, py, 1.85, '#ffed91'))
      })
    )
  }).join('')
  const balls = [
    [141, 98, 3.7],
    [154, 117, 4.8],
    [122, 131, 5],
    [168, 144, 5.6],
    [141, 155, 5.7],
    [108, 175, 6],
    [182, 177, 5.3],
    [153, 195, 6.4],
    [128, 201, 4]
  ]
    .map(([x, y, r]) => dot(x, y, r, '#c83328') + dot(x - r * 0.31, y - r * 0.38, r * 0.27, '#ff9e70'))
    .join('')
  return (
    rep(37, () => dot(rng() * 220, 12 + rng() * 162, 0.5 + rng() * 1.55, l ? '#cfe5d9aa' : '#829c8a7a')) +
    star(40, 72, 5, c) +
    star(193, 83, 5, c) +
    star(83, 117, 3.5, c) +
    star(111, 37, 3, c) +
    star(209, 29, 2.6, c) +
    part('flakes', flake(76, 57, 0.85, b) + flake(16, 101, 0.73, d) + flake(182, 40, 0.52, d)) +
    path('M0 123Q23 103 55 125T149 132 Q174 103 220 113V248H0Z', a) +
    rep(22, (i) => distant(i * 11 - 3, 171, 24 + rng() * 63, b)) +
    path('M0 147Q83 158 220 122V243H0Z', sn) +
    rep(12, (i) => distant(i * 22, 196, 30 + rng() * 55, d)) +
    path('M0 177Q115 168 220 189V248H0Z', s) +
    house +
    path('M0 195Q60 200 87 187Q158 165 220 184V248H0Z', s) +
    path('M41 198Q92 205 51 216Q26 226 91 250H125Q41 226 62 218Q103 204 41 198Z', sn) +
    path('M139 207h12v25h-12Z', '#623d2d') +
    part(
      'tree',
      g(
        -10,
        -17,
        1.07,
        0,
        tree + wire + balls + glimmer(145, 63, 26, '#ffd679') + star(145, 63, 15, c, 5) + star(145, 62, 9, '#ffce65', 5)
      )
    ) +
    path('M82 227Q141 215 220 222V248H172Z', sn) +
    path('M112 246Q180 220 220 227V248H100Z', s) +
    distant(4, 258, 75, l ? '#264a42' : '#6b9180') +
    distant(18, 264, 55, l ? '#185044' : '#2b6045') +
    distant(216, 262, 73, l ? '#246459' : '#527e66') +
    grain('snow')
  )
}

function town(l: boolean) {
  const rng = rand(509)
  const navy = l ? '#0d1631' : '#5c6d9d',
    far = l ? '#2a3a65' : '#d6d9f1',
    near = l ? '#3d528c' : '#b1b9dc',
    gold = l ? '#ffd074' : '#bf7228',
    glow = l ? '#fff0a9' : '#ffdf9f',
    coral = l ? '#ff957c' : '#c36371',
    cyan = l ? '#a6b6ff' : '#747cc1'
  const houses = rep(16, (j) => {
    let x = j * 15 - 3,
      y = 195 - h(j),
      w = 12 + rng() * 6,
      hex = [navy, l ? '#182546' : '#6773a2', l ? '#1a2e58' : '#808eb9'][j % 3]
    function h(j: number) {
      return j === 3 ? 16 : 9 + rng() * 25
    }
    return g(
      x,
      y,
      1,
      0,
      path(`M0 0L${w * 0.48} -10L${w} -1V46H0Z`, hex) +
        line(`M-1 0L${w * 0.48} -10l${w * 0.56} 10`, l ? '#5b6582' : '#e7e9ff', 0.9) +
        rep(6, (i) =>
          rng() > 0.36 ? path(`M${3 + 6 * (i % 2)} ${3 + Math.floor(i / 2) * 7}h2.8v4h-2.8Z`, rng() > 0.5 ? glow : gold) : ''
        )
    )
  })
  const tower = g(
    45,
    206,
    1,
    0,
    path('M-13 0v-54h3v-26h20v26h3V0Z', navy) +
      path('M-9 -55v-24H8v24Z', '#bd865b') +
      path('M-12 -81L-6 -90L0 -114L6 -90L12 -81Z', navy) +
      path('M-11 -82L-6 -90L0 -114L-2 -89L0 -82Z', gold) +
      line('M0 -121v9 M-11 -81h22M-12 -55h24M-13 -51h26', gold, 1.3) +
      dot(0, -121, 1.7, gold) +
      dot(0, -67, 8.2, navy) +
      dot(0, -67, 6.9, glow) +
      line('M0 -67v-5', navy, 1.3) +
      dot(0, -67, 1, navy) +
      rep(6, (i) => path(`M${i % 2 ? 3 : -6} ${-45 + Math.floor(i / 2) * 12}h3v7h-3Z`, gold))
  )
  return (
    rep(52, (i) => dot(rng() * 220, 6 + rng() * 152, 0.32 + rng() * 0.63, i % 3 ? gold : cyan)) +
    star(14, 39, 4, gold) +
    star(75, 61, 5, cyan) +
    star(198, 123, 4.4, gold) +
    star(167, 15, 3.9, gold) +
    star(63, 12, 3, gold) +
    star(85, 30, 2.7, coral) +
    glimmer(137, 77, 76, '#ffc475') +
    glimmer(33, 62, 27, '#f67860') +
    part('burst', burst(137, 77, 64, gold, l ? '#ffdda0' : '#e99d51', 28, 131)) +
    burst(33, 62, 27, coral, l ? '#ffba99' : '#ec9363', 18, 117) +
    burst(78, 116, 16, cyan, l ? '#d4d5ff' : '#8982c9', 15, 54) +
    line('M126 155q11 -17 10 -28 M47 95q-3 -13 -9 -21', gold, 1.1) +
    path('M0 151Q31 131 81 154T155 152Q172 137 220 147V212H0Z', far) +
    path('M0 168Q36 149 103 168T220 157V211H0Z', near) +
    houses +
    tower +
    path('M0 196H220V248H0Z', l ? '#142445' : '#8799c8') +
    path('M0 196V190H68Q113 165 184 190H220V208H171Q169 182 148 181Q127 181 122 207H112Q110 184 93 185Q76 185 71 207H0Z', navy) +
    line('M0 193H68Q119 167 184 193H220', gold, 0.9) +
    part(
      'lamps',
      rep(12, (i) => dot(65 + i * 11, 190 - Math.sin(Math.PI * (i / 11)) * 13, 1.5, glow))
    ) +
    part(
      'water',
      rep(110, (i) => {
        let x = [15, 43, 84, 131, 150, 203][i % 6] + (rng() - 0.5) * 32,
          y = 210 + rng() * 37
        return line(`M${x} ${y}h${2 + rng() * 10}`, i % 4 < 2 ? near : i % 3 === 0 ? coral : gold, 0.5 + rng() * 1.7)
      })
    ) +
    grain('town')
  )
}

export function emblem(i: ColorTheme, n: boolean) {
  const a = n ? '#f8c985' : '#b87721',
    c = 'var(--acc)',
    m = 'var(--tip)',
    p = n ? '#fca8b4' : '#ba475c'
  return svg(
    'symbol',
    '-19 -19 38 38',
    {
      stemma: plane(0, 0, 0.307, -13, c, 'var(--paper)', 'var(--fn)'),
      glacier: n
        ? star(0, 0, 14, c) + star(-10, -7, 4, a) + star(11, 7, 4, '#ffabcf')
        : path('M-17 10L-3 -12L3 -5L7 -9L18 10Z', c) + path('M-12 2L-3 -12L-3 -1L-6 -3Z', '#ebfeff'),
      paper: rect(-13, -14, 26, 28, '#ba4336', 2) + line('M-8 -9H8V9H-8V-4H3V3H-3M-1 -10V-5M1 3V9', '#fff4d9', 1.6),
      catppuccin: paw(0, 1, 1.36, -13, 'var(--purple)'),
      'rose-pine': leaf(0, 8, 0.85, 6, m) + flower(-2, -3, 1.16, 12, p, a),
      graph: saturn(0, 0, 0.24, a, c, c, 'var(--soft)'),
      blueprint:
        line('M-13 13L0 -8L13 13M-7 4H7M0 -8V-15', c, 2.1) + dot(0, -7, 3.5, a) + dash('M-17 10Q0 1 17 10', c, 1.2, '2 3'),
      porcelain: sprig(-11, 13, 0.5, 7, m, c) + flower(10, -9, 0.65, 0, a, 'var(--paper)'),
      orchard: n ? star(0, 1, 13, a) + star(-10, -10, 4, c) : apple(0, -5, 1.28, -5, '#598139', '#bf4235'),
      christmas:
        leaf(-2, 3, 0.89, 9, '#217553') +
        leaf(-1, 2, 0.84, -98, '#3c9965') +
        dot(1, 3, 5, p) +
        dot(-6, 8, 4, '#c23d32') +
        dot(6, 9, 3.5, p),
      'new-year-2027': burst(0, -1, 16, a, c, 15)
    }[i]
  )
}
function ribbon(i: ColorTheme) {
  const v = {
    stemma: 'M1 11H133Q149 11 149 5T144 3Q136 14 159 11L184 4',
    glacier: 'M0 15H45L55 6L61 11L73 2L94 15H193',
    paper: 'M0 10H190M0 14H190',
    catppuccin: 'M0 11Q8 3 16 11T32 11T48 11T64 11T80 11T96 11T112 11T128 11T144 11T160 11T176 11',
    'rose-pine': 'M0 12C59 12 114 21 189 3',
    graph: 'M1 9Q122 3 188 9M7 14Q82 8 143 13',
    blueprint: 'M1 1V17M189 1V17M1 9H189M9 5L1 9 9 13M181 5L189 9 181 13',
    porcelain: 'M0 9H83M108 9H190',
    orchard: 'M0 12Q77 12 182 5',
    christmas: 'M1 3Q100 24 189 3',
    'new-year-2027': 'M1 8H78M112 8H189'
  }[i]
  const extra = {
    stemma: plane(185, 4, 0.16, -8, 'currentColor', '#e4edff', 'var(--soft)'),
    glacier: star(127, 4, 3.1, 'currentColor'),
    paper: rect(162, 5, 12, 12, '#be392d'),
    catppuccin: dot(190, 9, 2.8, 'currentColor'),
    'rose-pine': leaf(163, 8, 0.65, 52, 'currentColor'),
    graph: '',
    blueprint: rep(13, (j) => line('M' + (35 + j * 10) + ' 9v4', 'currentColor', 0.7)),
    porcelain: star(95, 9, 6, 'currentColor'),
    orchard: leaf(144, 7, 0.58, -12, 'currentColor') + leaf(152, 7, 0.63, 74, 'currentColor'),
    christmas: rep(8, (j) =>
      dot(13 + j * 23, 4 + Math.sin(((j + 0.5) * Math.PI) / 8) * 9, 2.4, j % 2 ? '#d09b3c' : 'currentColor')
    ),
    'new-year-2027': star(95, 8, 8, 'currentColor')
  }[i]
  return svg(
    'titleRule',
    '-1 -1 202 21',
    (i === 'stemma' || i === 'catppuccin'
      ? dash(v, 'currentColor', 1.4, '3 3')
      : line(v, 'currentColor', i === 'graph' ? 2.1 : 1.1)) + extra
  )
}

// Connect two bookmarks in the margin without touching the source.
function connector(i: ColorTheme, n: boolean) {
  const m = 'var(--mid)',
    p = 'var(--tip)',
    c = 'var(--acc)',
    a = 'var(--orange)',
    z = 'var(--purple)'
  const seed = rand(114)
  let scene
  switch (i) {
    case 'stemma':
      scene =
        dash('M32 0C32 23 56 17 49 41C39 73 10 52 20 37C30 22 40 50 32 91', c, 1.35, '3 4') + fade(0.27, cloud(13, 70, 0.26, m))
      break
    case 'glacier':
      scene =
        line('M32 0L12 38L45 55L55 32L12 38L32 90', m, 1) +
        star(12, 38, 5, p) +
        star(45, 55, 4, c) +
        dot(55, 32, 2, c) +
        fade(0.46, skyStars(p, seed, 60, 88, 12))
      break
    case 'paper':
      scene =
        line('M30 0V90M34 0V90', m, 1) +
        fade(
          0.68,
          line('M16 63L43 37M25 55L17 38M27 52L50 48', p, 1.1) +
            leaf(42, 38, 0.73, -14, p) +
            leaf(31, 52, 0.78, 41, p) +
            leaf(23, 49, 0.81, -92, p)
        )
      break
    case 'catppuccin':
      scene =
        fade(0.57, paw(46, 24, 0.5, -190, z) + paw(21, 46, 0.59, -159, z) + paw(36, 69, 0.53, -196, z)) +
        star(16, 19, 3, a) +
        star(52, 55, 4, a)
      break
    case 'rose-pine':
      scene =
        line('M32 0C5 41 51 60 32 90', m, 1.6) +
        leaf(23, 32, 0.88, -102, p) +
        leaf(27, 49, 1, -8, p) +
        leaf(31, 65, 0.68, -136, m) +
        flower(47, 34, 0.61, 14, 'var(--pink)', a)
      break
    case 'graph':
      scene = fade(
        0.76,
        dash('M32 0Q6 45 32 90', m, 1.3, '2 3') +
          g(23, 42, 1, 19, `<ellipse rx="22" ry="8" fill="none" stroke="${m}"/>`) +
          dot(22, 42, 5, c) +
          dot(39, 52, 2.5, p) +
          star(55, 22, 4, a)
      )
      break
    case 'blueprint':
      scene =
        line('M32 0V90M7 5V85M2 5H15M2 85H15M4 11L7 5L10 11M4 79L7 85L10 79', m, 1) +
        rep(15, (j) => line('M32 ' + (3 + 6 * j) + ' h' + (j % 5 === 2 ? 14 : 6), m, 0.9)) +
        line('M50 45H60M55 40V50', c, 0.85)
      break
    case 'porcelain':
      scene =
        line('M23 0V75Q23 89 32 89T41 75V0', m, 1.1) +
        rep(7, (j) => line('M23 ' + (8 + 10 * j) + 'h' + (j % 2 === 0 ? 8 : 5), p, 0.9)) +
        dot(35, 52, 2, c) +
        dot(30, 61, 2.5, m) +
        fade(0.22, path('M24 64Q29 60 34 64T40 64V75Q40 87 32 87T24 75Z', p))
      break
    case 'orchard':
      scene =
        line('M32 0C34 28 17 57 32 90', m, 1.6) +
        leaf(30, 23, 0.88, -106, m) +
        leaf(25, 45, 1.23, 0, p) +
        leaf(27, 69, 0.92, -123, m) +
        (n ? star(53, 56, 5, a) + dot(12, 16, 2, c) : apple(46, 59, 0.51, -16, p, '#c74730'))
      break
    case 'christmas':
      scene =
        line('M32 0Q13 23 32 45T32 90', m, 1.3) +
        flake(52, 23, 0.56, p) +
        flake(10, 68, 0.47, c) +
        rep(5, (j) => dot(32 - 9 * Math.sin(((j + 1) * Math.PI) / 3), 15 * (j + 1), 2.7, [p, c, a][j % 3]))
      break
    case 'new-year-2027':
      scene =
        line('M32 0V26M32 64V90', m, 1) +
        rep(12, (j) => g(32, 45, 1, 30 * j, line('M0 -16v' + (j % 3 ? 2.7 : 5), c, 1.1))) +
        line('M38 46L32 45L32 36', c, 1.4) +
        star(10, 23, 4, p) +
        star(53, 66, 5, c)
      break
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="trailLink" viewBox="0 0 64 90" preserveAspectRatio="none">' +
    scene +
    '</svg>'
  )
}

const landscapes: Record<ColorTheme, (dark: boolean) => string> = {
  stemma: flight,
  glacier,
  paper: ink,
  catppuccin: kitten,
  'rose-pine': rose,
  graph: chalk,
  blueprint: bridge,
  porcelain: vase,
  orchard,
  christmas: snow,
  'new-year-2027': town
}

export function landscape(theme: ColorTheme, dark: boolean): string {
  return svg('scene', theme === 'christmas' || theme === 'new-year-2027' ? '0 0 220 248' : '0 0 240 208', landscapes[theme](dark))
}

export function workspaceDrawings(theme: ColorTheme, dark: boolean): Record<string, string> {
  return {
    landscape: landscape(theme, dark),
    chapter: chapterScene(theme, dark),
    endpiece: tailpiece(theme, dark),
    symbol: emblem(theme, dark),
    ribbon: ribbon(theme),
    corner: titleCorner(theme, dark),
    trail: connector(theme, dark)
  }
}
