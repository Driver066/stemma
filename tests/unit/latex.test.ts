import { describe, expect, it } from 'vitest'
import { dedupeProblems, isTexFile, parseTexLog, texBuildStep, texDirectives, texVersion } from '../../src/shared/latex'
import { normalizeSettings } from '../../src/shared/settings'

describe('texVersion', () => {
  it('finds the version even with the Windows console messages around it', () => {
    const output = 'Initial Win CP for console in/out: 936\r\nLatexmk, John Collins, 27 Dec. 2024. Version 4.86a\r\nReverting Windows console CPs'
    expect(texVersion('latexmk', output)).toBe('latexmk 4.86a')
    expect(texVersion('latexmk', 'Latexmk 4.85')).toBe('latexmk 4.85')
    expect(texVersion('tectonic', 'Tectonic 0.17.0')).toBe('Tectonic 0.17.0')
  })

  it('rejects an error, an empty reply or a different program even if the command exited successfully', () => {
    expect(texVersion('latexmk', 'Sorry, but latexmk did not succeed for the following reason:\nMissing Perl')).toBeNull()
    expect(texVersion('tectonic', '')).toBeNull()
    expect(texVersion('tectonic', 'latexmk 4.85')).toBeNull()
  })
})

/** Part of a real pdflatex log of a document with mistakes in it and in a file it inputs. */
const LOG = `LaTeX Font Info:    External font \`cmex10' loaded for size
(Font)              <5> on input line 4.


LaTeX Warning: Reference \`nope' on page 1 undefined on input line 4.

(./chapters/one.tex
./chapters/one.tex:1: Missing $ inserted.
<inserted text>
                $
l.1 Chapter text \\bar
                     {x
I've inserted a begin-math/end-math symbol since I think
you left one out. Proceed, with fingers crossed.

./chapters/one.tex:2: Missing $ inserted.
<inserted text>
                $
l.2

)
./main.tex:6: Undefined control sequence.
l.6 \\foo

The control sequence at the end of the top line
of your error message was never \\def'ed.

Package hyperref Warning: Token not allowed in a PDF string (Unicode):
(hyperref)                removing \`math shift' on input line 12.


LaTeX Warning: There were undefined references.
`

describe('parseTexLog', () => {
  it('finds errors by file and line, and warnings by line', () => {
    expect(parseTexLog(LOG)).toEqual([
      {
        severity: 'warning',
        file: null,
        line: 4,
        message: "LaTeX Warning: Reference `nope' on page 1 undefined on input line 4."
      },
      { severity: 'error', file: './chapters/one.tex', line: 1, message: 'Missing $ inserted.' },
      { severity: 'error', file: './chapters/one.tex', line: 2, message: 'Missing $ inserted.' },
      { severity: 'error', file: './main.tex', line: 6, message: 'Undefined control sequence: \\foo' },
      {
        severity: 'warning',
        file: null,
        line: 12,
        message:
          "Package hyperref Warning: Token not allowed in a PDF string (Unicode): removing `math shift' on input line 12."
      },
      { severity: 'warning', file: null, line: null, message: 'LaTeX Warning: There were undefined references.' }
    ])
  })

  it('reads errors without -file-line-error from their l. line', () => {
    expect(parseTexLog('! Missing } inserted.\n<inserted text>\n}\nl.9 x^{2\n')).toEqual([
      { severity: 'error', file: null, line: 9, message: 'Missing } inserted.' }
    ])
  })

  it("reads Tectonic's messages and leaves out its summary", () => {
    const output = [
      'note: Running TeX ...',
      'error: main.tex:4: Undefined control sequence',
      'warning: main.tex:7: Overfull \\hbox (12.0pt too wide) in paragraph',
      'error: halted on potentially-recoverable error as specified',
      'warning: errors were issued by the TeX engine, but were ignored; use --print and/or --keep-logs for details.'
    ].join('\n')
    expect(parseTexLog(output)).toEqual([
      { severity: 'error', file: 'main.tex', line: 4, message: 'Undefined control sequence' },
      { severity: 'warning', file: 'main.tex', line: 7, message: 'Overfull \\hbox (12.0pt too wide) in paragraph' }
    ])
  })

  it('names the unknown command in a log written without file and line', () => {
    expect(parseTexLog('! Undefined control sequence.\nl.6 \\foo\n')).toEqual([
      { severity: 'error', file: null, line: 6, message: 'Undefined control sequence: \\foo' }
    ])
  })

  it('lists a problem once even if the output and the log both have it', () => {
    expect(parseTexLog('./a.tex:3: Oops.\n./a.tex:3: Oops.\n')).toHaveLength(1)
  })

  it('does not take ordinary text with a colon for an error', () => {
    expect(parseTexLog('Latexmk: Run number 1 of rule pdflatex\nOutput written on main.pdf (1 page).\n')).toEqual([])
  })
})

describe('texDirectives', () => {
  it('reads the root and the program from the comments at the top', () => {
    expect(texDirectives('% !TeX root = ../main.tex\n%!TEX program = XeLaTeX\n\\section{A}')).toEqual({
      root: '../main.tex',
      program: 'xelatex'
    })
    expect(texDirectives('% !TEX TS-program = lualatex\n')).toEqual({ root: null, program: 'lualatex' })
  })

  it('stops at the first line that is not a comment, and ignores unknown programs', () => {
    expect(texDirectives('\\documentclass{article}\n% !TeX root = other.tex')).toEqual({ root: null, program: null })
    expect(texDirectives('% !TeX program = context\n')).toEqual({ root: null, program: null })
  })
})

describe('texBuildStep', () => {
  it('runs latexmk with the engine, SyncTeX and its own output folder', () => {
    expect(
      texBuildStep({ tool: 'latexmk', engine: 'xelatex', command: 'latexmk', file: 'main.tex', outDir: '/b/1' })
    ).toEqual({
      command: 'latexmk',
      args: ['-pdfxe', '-interaction=nonstopmode', '-file-line-error', '-synctex=1', '-outdir=/b/1', 'main.tex']
    })
  })

  it('runs Tectonic with SyncTeX, keeping its log', () => {
    expect(
      texBuildStep({ tool: 'tectonic', engine: 'pdflatex', command: '/bin/tectonic', file: 'a.tex', outDir: '/b/2' })
    ).toEqual({
      command: '/bin/tectonic',
      args: ['-Z', 'continue-on-errors', '--synctex', '--keep-logs', '--keep-intermediates', '--outdir', '/b/2', 'a.tex']
    })
  })
})

describe('LaTeX settings', () => {
  it('defaults to latexmk with pdflatex, building again on save', () => {
    const settings = normalizeSettings({})
    expect(settings.texTool).toBe('latexmk')
    expect(settings.texEngine).toBe('pdflatex')
    expect(settings.texCommand).toBe('')
    expect(settings.texBuildOnSave).toBe(true)
  })

  it('refuses tools and engines it does not know', () => {
    const settings = normalizeSettings({ texTool: 'make', texEngine: 'context', texCommand: 'a\nb' })
    expect(settings.texTool).toBe('latexmk')
    expect(settings.texEngine).toBe('pdflatex')
    expect(settings.texCommand).toBe('')
  })
})

it('knows LaTeX files by their extension', () => {
  expect(isTexFile('a/main.tex')).toBe(true)
  expect(isTexFile('a/MAIN.TEX')).toBe(true)
  expect(isTexFile('style.sty')).toBe(false)
  expect(isTexFile('notes.md')).toBe(false)
})

describe('dedupeProblems', () => {
  const problem = (message: string, path: string | null, line: number | null = 6) => ({
    severity: 'error' as const,
    file: path,
    path,
    line,
    message
  })

  it('takes a problem that Tectonic and its log tell in other words as one, told the fuller way', () => {
    expect(
      dedupeProblems([
        problem('Undefined control sequence.', 'main.tex'),
        problem('Undefined control sequence: \\foo', 'main.tex'),
        problem('Undefined control sequence.', null)
      ])
    ).toEqual([problem('Undefined control sequence: \\foo', 'main.tex')])
  })

  it('keeps problems on other lines, in other files, or that say something else', () => {
    const problems = [
      problem('Undefined control sequence.', 'main.tex'),
      problem('Undefined control sequence.', 'main.tex', 7),
      problem('Undefined control sequence.', 'parts/second.tex'),
      problem('Missing $ inserted.', 'main.tex')
    ]
    expect(dedupeProblems(problems)).toEqual(problems)
  })
})
