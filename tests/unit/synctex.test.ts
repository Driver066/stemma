import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { normalize, parseSynctex, pdfPlaceOf, sourceAt } from '../../src/shared/synctex'

/**
 * The SyncTeX file pdflatex wrote for this document, whose line 4 runs on
 * into chapters/one.tex on the same line of the page:
 *
 *   % !TeX program = pdflatex
 *   \documentclass{article}
 *   \begin{document}
 *   Hello $x^2$ see \ref{nope}.
 *   \input{chapters/one}
 *   \foo
 *   \end{document}
 *
 * The expected numbers are what the `synctex` command of TeX Live answers.
 */
const synctex = parseSynctex(readFileSync(path.join(__dirname, 'fixtures', 'main.synctex'), 'utf8'))

const close = (actual: number, expected: number): void => expect(actual).toBeCloseTo(expected, 2)

describe('parseSynctex', () => {
  it('reads the inputs and the pages', () => {
    expect(synctex.inputs.get(1)).toBe('/work/paper/./main.tex')
    expect(synctex.inputs.get(6)).toBe('/work/paper/./chapters/one.tex')
    expect(synctex.pages.map((page) => page.number)).toEqual([1])
  })
})

describe('pdfPlaceOf', () => {
  it('finds the line of text on the page that shows a line of the source', () => {
    // `synctex view -i 4:0:main.tex`: h 133.768356, v 136.701797, W 343.711060, H 10.046797
    const place = pdfPlaceOf(synctex, '/work/paper/main.tex', 4)!
    expect(place.page).toBe(1)
    expect(place.rects).toHaveLength(1)
    const [rect] = place.rects
    close(rect.left, 133.768356)
    close(rect.top + rect.height, 136.701797)
    close(rect.width, 343.71106)
    close(rect.height, 10.046797)
  })

  it('finds lines of a file that the document inputs, spelled another way', () => {
    const place = pdfPlaceOf(synctex, '/work/paper/sub/../chapters/one.tex', 1)!
    expect(place.page).toBe(1)
    close(place.rects[0].left, 133.768356)
  })

  it('looks further down for a line that made nothing, and gives up on unknown files', () => {
    // Line 5 is the \input itself; what it brings in is in the other file.
    expect(pdfPlaceOf(synctex, '/work/paper/main.tex', 1)?.page).toBe(1)
    expect(pdfPlaceOf(synctex, '/work/paper/other.tex', 1)).toBeNull()
  })

  it('marks one line for a line with a fraction, whose boxes share the edges of the line', () => {
    // What XeLaTeX (and so Tectonic) wrote for `Kinetic energy $E = \\frac{1}{2} m v^2$.` on line 3.
    const xelatex = parseSynctex(readFileSync(path.join(__dirname, 'fixtures', 'xelatex.synctex'), 'utf8'))
    const place = pdfPlaceOf(xelatex, '/work/paper/main.tex', 3)!
    expect(place.rects).toHaveLength(1)
    close(place.rects[0].left, 133.768373)
    close(place.rects[0].width, 343.711083)
  })
})

describe('sourceAt', () => {
  it('leads from a word on the page to its line, even within a line of the page from two files', () => {
    // `synctex edit -o 1:200:135`: main.tex line 4; `-o 1:270:135`: chapters/one.tex line 1
    expect(sourceAt(synctex, 1, 200, 135)).toEqual({ file: '/work/paper/./main.tex', line: 4 })
    expect(sourceAt(synctex, 1, 270, 135)).toEqual({ file: '/work/paper/./chapters/one.tex', line: 1 })
  })

  it('takes the nearest line for a point between lines or in the margin', () => {
    expect(sourceAt(synctex, 1, 60, 131)).toEqual({ file: '/work/paper/./main.tex', line: 4 })
    expect(sourceAt(synctex, 2, 100, 100)).toBeNull()
  })
})

it('compares paths with . and .. folded, and Windows paths without case', () => {
  expect(normalize('/a/./b/../c.tex')).toBe('/a/c.tex')
  expect(normalize('C:\\Users\\A\\.\\doc.tex')).toBe(normalize('c:/users/a/doc.tex'))
})
