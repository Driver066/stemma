// Writes src/renderer/src/fontsCjk.css: the Chinese fonts of the font
// settings under names that cover only Chinese characters and punctuation,
// so that a note can take its Chinese from one font and its Latin letters
// from another whichever comes first in the font list. Run it after updating
// the @fontsource packages: node scripts/generate-cjk-fonts.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = 'src/renderer/src/fontsCjk.css'
// From the stylesheet's folder to node_modules.
const modules = '../../../node_modules/'

/** Chinese characters, their punctuation and full-width forms. */
const CJK_RANGE = 'U+2E80-2FDF, U+3000-303F, U+3100-312F, U+31A0-31EF, U+3200-9FFF, U+F900-FAFF, U+FE30-FE4F, U+FF00-FFEF, U+20000-2FA1F'

const parts = ['/* Written by scripts/generate-cjk-fonts.mjs: do not edit. */']

/** A unicode-range as [from, to] pairs. */
const ranges = (text) =>
  text.split(',').map((part) => {
    const [from, to] = part.trim().replace(/^U\+/i, '').split('-')
    return [parseInt(from, 16), parseInt(to ?? from, 16)]
  })

const CJK = ranges(CJK_RANGE)

/** The part of a unicode-range that is Chinese, as a unicode-range, or null if none is. */
function cjkPart(text) {
  const kept = []
  for (const [from, to] of ranges(text)) {
    for (const [low, high] of CJK) {
      const start = Math.max(from, low)
      const end = Math.min(to, high)
      if (start <= end) kept.push(start === end ? `U+${start.toString(16)}` : `U+${start.toString(16)}-${end.toString(16)}`)
    }
  }
  return kept.length ? kept.join(',') : null
}

// The chunks of the variable Noto fonts, without their Latin, Cyrillic and Vietnamese ones.
for (const [pkg, family] of [
  ['@fontsource-variable/noto-sans-sc', 'Stemma CJK Noto Sans'],
  ['@fontsource-variable/noto-serif-sc', 'Stemma CJK Noto Serif']
]) {
  const css = readFileSync(`${root}node_modules/${pkg}/index.css`, 'utf8')
  for (const block of css.split(/(?=\/\* )/)) {
    const name = /^\/\* (\S+) \*\//.exec(block)?.[1]
    if (!name || !/-\[\d+\]-/.test(name)) continue
    // Only the Chinese of each chunk: others also hold emoji and symbols.
    const range = cjkPart(/unicode-range: ([^;]+);/.exec(block)?.[1] ?? '')
    if (!range) continue
    parts.push(
      block
        .trim()
        .replace(/font-family: '[^']+'/, `font-family: '${family}'`)
        .replace(/url\(\.\/files\//g, `url(${modules}${pkg}/files/`)
        .replace(/unicode-range: [^;]+;/, `unicode-range: ${range};`)
    )
  }
}

// Fonts in one file, and the system's own, by their names on macOS and Windows.
const single = [
  ['Stemma CJK WenKai', 400, `url(${modules}@fontsource/lxgw-wenkai/files/lxgw-wenkai-latin-500-normal.woff2) format('woff2')`],
  ['Stemma CJK WenKai', 700, `url(${modules}@fontsource/lxgw-wenkai/files/lxgw-wenkai-latin-700-normal.woff2) format('woff2')`],
  ['Stemma CJK System', 400, "local('PingFang SC Regular'), local('PingFangSC-Regular'), local('Microsoft YaHei'), local('Noto Sans CJK SC Regular'), local('NotoSansCJKsc-Regular')"],
  ['Stemma CJK System', 700, "local('PingFang SC Semibold'), local('PingFangSC-Semibold'), local('Microsoft YaHei Bold'), local('Noto Sans CJK SC Bold'), local('NotoSansCJKsc-Bold')"],
  ['Stemma CJK Songti', 400, "local('Songti SC Regular'), local('STSongti-SC-Regular'), local('STSong'), local('SimSun'), local('Noto Serif CJK SC Regular'), local('NotoSerifCJKsc-Regular')"],
  ['Stemma CJK Songti', 700, "local('Songti SC Bold'), local('STSongti-SC-Bold'), local('Noto Serif CJK SC Bold'), local('NotoSerifCJKsc-Bold')"],
  ['Stemma CJK Kaiti', 400, "local('Kaiti SC Regular'), local('STKaiti-SC-Regular'), local('STKaiti'), local('KaiTi'), local('AR PL UKai CN')"],
  ['Stemma CJK Kaiti', 700, "local('Kaiti SC Bold'), local('STKaiti-SC-Bold')"]
]
for (const [family, weight, src] of single) {
  parts.push(
    `@font-face {\n  font-family: '${family}';\n  font-style: normal;\n  font-display: swap;\n  font-weight: ${weight};\n  src: ${src};\n  unicode-range: ${CJK_RANGE};\n}`
  )
}

writeFileSync(root + out, parts.join('\n\n') + '\n')
console.log(`Wrote ${out}`)
