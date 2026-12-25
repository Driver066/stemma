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
  fir,
  flake,
  flower,
  g,
  grad,
  leaf,
  line,
  path,
  plane,
  rand,
  rect,
  rep,
  star,
  strokes,
  svg
} from './vector'

// Chapter vignettes have their own wide compositions. Keep the sky transparent
// and taper both ends of the landscape to the baseline so the title can breathe.
function vignette(theme: ColorTheme, dark: boolean): string {
  const sky = dark ? '#fff0bc' : '#efad43'
  const ink = 'var(--acc)'
  const thin = 'var(--mid)'
  const paper = 'var(--paper)'
  const random = rand(2027)
  const specks = (hue: string) =>
    rep(25, (i) => {
      const x = 117 + random() * 282
      const y = 12 + random() * 85
      return i % 6 === 0 ? star(x, y, 4, hue) : dot(x, y, random() + 0.55, hue)
    })
  switch (theme) {
    case 'stemma': {
      const blue = dark ? '#a6c8ff' : '#3664bb'
      const haze = dark ? '#434e70' : '#c7dcf6'
      return (
        fade(0.6, cloud(164, 69, 1.12, haze) + cloud(326, 94, 1.7, haze) + cloud(96, 96, 0.58, haze)) +
        (dark ? specks(sky) : dot(220, 44, 16, sky)) +
        dash('M16 108C102 111 213 77 165 43C128 18 104 83 176 92Q231 101 285 59', blue, 2, '5 6') +
        plane(320, 42, 0.96, -13, blue, dark ? '#7592d2' : '#a6c5fc', dark ? '#5264a0' : '#254e91') +
        line('M251 41l19 -5 M257 31l27 -6', haze, 2)
      )
    }
    case 'glacier': {
      const low = dark ? '#534d83' : '#69aab9',
        shade = dark ? '#8875b0' : '#3194ab',
        snow = dark ? '#e2defe' : '#d3f1f7'
      return (
        (dark
          ? specks('#decbff') +
            fade(
              0.7,
              line('M88 59L144 23L172 47L224 15', snow, 1) +
                star(88, 59, 5, sky) +
                star(144, 23, 6, sky) +
                star(172, 47, 4, sky) +
                star(224, 15, 5, sky)
            )
          : dot(165, 39, 24, sky) + cloud(119, 55, 0.84, snow)) +
        path('M34 109L145 62L179 87L265 17L335 85L364 62L413 110Z', shade) +
        path('M163 107L265 17L250 68L231 58L216 90L201 83ZM265 17L303 54L274 42L260 51Z M330 95L364 62L377 79L361 74Z', snow) +
        path('M49 110L120 93L143 99L180 92L203 108L268 56L252 100L329 86L359 102L389 94L420 110Z', low) +
        line('M96 116H338M158 121H269', shade, 1.5) +
        path('M150 109H198L190 115H157Z M172 102V71L152 102Z', dark ? '#f3a978' : '#be483e') +
        path('M176 80V102H191Z', snow)
      )
    }
    case 'paper': {
      const rock = dark ? '#baae91' : '#353e3c'
      return (
        dot(253, 36, 22, dark ? '#efdebb' : '#bb4a38') +
        strokes(164, 42, 0.86, rock) +
        strokes(189, 31, 0.56, rock) +
        grad('mountains', [rock, rock + '06']) +
        fade(0.43, path('M25 105Q105 99 169 54L186 64L209 58L249 83L325 26L360 61L382 49L420 106Z', fill('mountains'))) +
        path('M76 110L147 82L163 88L193 70L246 102L267 99L306 75L323 79L342 55L401 104Z', fill('mountains')) +
        g(
          307,
          88,
          1,
          0,
          line('M0 22Q-4 -6 10 -28M0 5L-16 -7M5 -9L27 -16', rock, 2.6) +
            el(14, -29, 21, 5, rock) +
            el(-17, -9, 20, 4, rock) +
            el(29, -17, 19, 3, rock)
        ) +
        line('M89 113H348M124 119H205M256 123H293', rock, 0.9) +
        path('M183 104Q215 110 244 103L233 112H194Z', rock) +
        path('M211 101L222 87L231 104Z', '#bb4536') +
        dot(222, 86, 3, rock)
      )
    }
    case 'catppuccin': {
      const fur = dark ? '#aca5ec' : '#9991e4',
        eye = '#41395d',
        pink = '#f6abbb'
      const book = (x: number, y: number, w: number, color: string) =>
        rect(x, y, w, 15, color, 6) + rect(x + 9, y + 3, w - 7, 9, '#f9eadd', 3)
      return (
        (dark ? specks('#e9caef') : fade(0.5, cloud(163, 69, 0.85, '#bfcde6'))) +
        book(135, 103, 219, '#88afd6') +
        book(174, 87, 155, pink) +
        book(156, 71, 188, '#7cbab4') +
        path('M307 81Q325 98 325 126L337 117L349 124Q347 99 329 80Z', '#cf7195') +
        line('M315 57Q385 99 376 49Q374 34 361 37', fur, 16) +
        dot(365, 37, 9, '#fff1dd') +
        el(282, 57, 62, 24, fur) +
        path('M180 55L183 12L207 34Q228 30 240 38L260 16L264 59Z', fur) +
        path('M188 37L188 23L202 36ZM245 39L257 26L257 43Z', pink) +
        el(222, 56, 44, 25, fur) +
        line('M197 55q6 7 12 0M233 55q7 7 13 0M215 63q2 5 7 1q4 4 7 -1', eye, 2.6) +
        el(193, 63, 6, 3, pink) +
        el(249, 63, 6, 3, pink) +
        el(254, 78, 12, 7, '#fff1dd') +
        el(287, 78, 12, 7, '#fff1dd') +
        star(123, 54, 7, sky) +
        star(146, 34, 4, ink)
      )
    }
    case 'rose-pine': {
      // Mountains recede into open water. No rectangular sky or cropped trees.
      const mist = dark ? '#bd80a2' : '#efa58d',
        pine = dark ? '#756293' : '#447180',
        ridge = dark ? '#524c75' : '#a693a5'
      return (
        grad('evening', [mist + '00', mist + '80', mist]) +
        path('M47 102Q116 85 175 35C223 -6 298 3 359 71Q379 95 415 105Z', fill('evening')) +
        (dark ? specks('#f2cee3') + path('M266 14A25 25 0 1 0 296 45A23 23 0 0 1 266 14', '#ffdbb3') : dot(252, 47, 24, '#ffebc3')) +
        fade(0.55, line('M157 55H209M197 48H224M305 34H355M317 28H339', sky, 1.6)) +
        path('M25 109C143 91 128 36 215 78Q257 99 297 67Q335 44 369 83T426 109Z', pine) +
        path('M38 109Q107 63 168 89Q232 127 318 78Q354 67 413 109Z', ridge) +
        grad('lake', [mist, ridge + '00']) +
        path('M76 108Q250 92 402 108Q232 148 76 108Z', fill('lake')) +
        [96, 119, 144, 167, 325, 349, 372, 388]
          .map((x, i) => fir(x, 105, [0.29, 0.55, 0.87, 0.41, 0.62, 1.12, 0.77, 0.39][i], dark ? '#191e39' : '#355467'))
          .join('') +
        line('M245 102h24m-27 4h31m-23 5h15m-22 5h35m-23 5h8', sky, 1.7) +
        flower(113, 106, 0.78, 12, '#edb3bf', sky) +
        flower(135, 103, 0.57, -20, '#ead5df', sky) +
        flower(333, 107, 0.64, 10, '#edb3bf', sky)
      )
    }
    case 'graph': {
      return (
        fade(
          0.3,
          rep(16, (i) => line('M' + (76 + i * 20) + ' 27v78', ink, 0.7)) +
            rep(5, (i) => line('M69 ' + (28 + i * 19) + 'h320', ink, 0.7))
        ) +
        g(
          249,
          62,
          1,
          -17,
          dot(0, 0, 42, dark ? '#e6ae60' : '#c9894d') +
            path('M-42 0H42Q38 31 10 39H-10Q-39 32 -42 0Z', sky) +
            '<ellipse rx="118" ry="17" stroke="' +
            ink +
            '" stroke-width="2" fill="none"/>' +
            line('M-102 8Q-17 35 103 10', ink, 1.5) +
            dot(-86, 11, 6, ink)
        ) +
        star(130, 38, 9, sky) +
        star(365, 84, 8, ink) +
        line('M64 116Q129 107 197 114M80 121L160 118', ink, 2)
      )
    }
    case 'blueprint': {
      const steel = dark ? '#92dbff' : '#356496'
      return (
        line(
          'M25 103H417M65 75V116M174 29V120M334 31V120M380 82V116M173 19H335M184 15L174 19L184 23M324 15L334 19L324 23',
          thin,
          1.4
        ) +
        rep(13, (i) => line('M' + (193 + i * 10) + ' 19v4', ink, 1)) +
        line('M48 93H407M63 93Q140 89 173 36Q250 136 334 36Q363 82 403 93', steel, 2) +
        rep(15, (i) => line('M' + (181 + i * 10) + ' ' + (86 - ((i - 7) / 7) ** 2 * 40) + 'V93', steel, 1)) +
        [174, 334]
          .map((x) =>
            g(
              x,
              0,
              1,
              0,
              path('M-6 111V35H6V111Z', paper) +
                line('M-7 110V33H7V110M-11 33H11M-8 41H8M-13 111H13', steel, 2) +
                line('M0 7V25M-8 16H8', ink, 1.4)
            )
          )
          .join('') +
        line('M103 117h36m71 -5h37m28 9h47m-80 -4h19', steel, 1.5) +
        strokes(122, 42, 0.85, steel)
      )
    }
    case 'porcelain': {
      const glass = dark ? '#a6622b' : '#94c6c0',
        rim = dark ? '#f8cea2' : '#206859'
      const jar = (x: number, y: number, s: number) =>
        g(
          x,
          y,
          s,
          0,
          path('M-14 -70H14V-56Q36 -50 36 -40V-5Q36 1 28 1H-28Q-36 1 -36 -5V-40Q-36 -50 -14 -56Z', glass) +
            rect(-17, -73, 34, 7, rim, 2) +
            rect(-27, -41, 54, 32, '#fcf2d7', 4) +
            leaf(-8, -20, 0.9, 3, '#28726a') +
            line('M-31 -30V-12', rim, 3)
        )
      return (
        el(254, 117, 143, 6, thin) +
        line('M260 62Q269 16 323 13M259 74Q239 35 187 33M263 59Q287 43 352 50', ink, 2) +
        leaf(284, 26, 1.4, -83, ink) +
        leaf(297, 48, 1.4, 1, ink) +
        leaf(223, 43, 1.4, -78, ink) +
        leaf(318, 45, 1.28, 63, ink) +
        flower(188, 31, 1.55, -15, '#d99256', sky) +
        flower(325, 18, 1.25, 15, '#d9a366', sky) +
        flower(355, 49, 1.17, -16, rim, sky) +
        jar(258, 114, 1.03) +
        jar(345, 118, 0.66) +
        jar(172, 119, 0.48) +
        flower(113, 111, 0.95, -6, '#c78c66', sky)
      )
    }
    case 'orchard': {
      const wood = dark ? '#91615a' : '#775043',
        green = dark ? '#678152' : '#77a255'
      return (
        line('M28 110Q263 128 420 103', thin, 2) +
        path('M240 116Q264 98 239 55L258 84L307 48L271 94L275 117Z', wood) +
        [213, 250, 301, 268, 328, 181]
          .map((x, i) => el(x, [50, 30, 45, 58, 65, 73][i], i === 3 ? 58 : 43, i === 1 ? 26 : 30, i % 2 ? green : ink))
          .join('') +
        [175, 221, 254, 263, 310, 338]
          .map((x, i) => apple(x, [63, 41, 61, 25, 47, 67][i], 0.88, i * 15 - 30, wood, dark ? '#ce5e42' : '#bb3929'))
          .join('') +
        (dark
          ? rep(17, () => {
              const x = 80 + random() * 305,
                y = 12 + random() * 102
              return fade(0.17, dot(x, y, 9, sky)) + dot(x, y, 2.3, sky)
            })
          : apple(166, 104, 1.03, 22, wood, '#bf4028'))
      )
    }
    case 'christmas': {
      const pine = dark ? '#45836d' : '#22765c',
        snow = dark ? '#cadfd8' : '#add1d1'
      return (
        specks(snow) +
        path('M20 116Q144 83 247 105Q344 114 421 106Q318 133 20 116Z', snow) +
        fir(102, 108, 0.57, pine) +
        fir(375, 110, 0.84, pine) +
        path('M145 109V77L174 46L202 78V109Z', '#b9473e') +
        path('M174 47H218L246 79V109H202V78Z', '#8c4241') +
        line('M138 80L174 45H218L246 78H201L174 45', snow, 6) +
        rect(165, 79, 18, 22, '#ffda88') +
        rect(219, 85, 11, 14, '#ffda88') +
        fir(295, 114, 1.35, pine) +
        star(295, 17, 11, '#ffbf53', 5) +
        line('M282 56Q296 64 308 55M272 78Q292 91 318 77', sky, 1.6) +
        rep(8, (i) => dot(275 + i * 6, 79 + Math.sin(i * 0.48) * 5, 3, i % 2 ? '#ffe090' : '#e66152')) +
        flake(71, 70, 0.82, snow) +
        flake(238, 26, 0.91, snow)
      )
    }
    case 'new-year-2027': {
      const navy = dark ? '#465988' : '#586496'
      return (
        specks(ink) +
        burst(300, 50, 49, ink, dark ? '#ff9991' : '#ac5c7f', 18) +
        burst(386, 66, 28, navy, ink, 12) +
        burst(130, 59, 23, ink, navy, 10) +
        rep(16, (i) => {
          const h = 12 + random() * 24
          return g(66 + i * 21, 115, 1, 0, path('M0 0V-' + h + 'l10 -7 10 7V0Z', navy) + rect(8, -h + 5, 4, 6, sky))
        }) +
        path('M174 117V45H212V117Z', navy) +
        path('M171 46L194 8L216 46Z', ink) +
        dot(193, 65, 16, sky) +
        line('M194 65V53M194 65L187 60', navy, 2) +
        line('M35 117H420M108 123H248M270 124H382', ink, 1.6)
      )
    }
  }
}

export function chapterScene(theme: ColorTheme, dark: boolean): string {
  return svg('chapter', '0 0 440 132', vignette(theme, dark))
}
