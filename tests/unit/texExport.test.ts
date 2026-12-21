import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { labKinds } from '../../src/shared/lab/catalog'
import { labMarkdown } from '../../src/shared/lab/report'
import { initial } from '../../src/shared/lab/session'
import { escapeTex, isExported, noteToTex, plotPictureName, plotSources, texFileName } from '../../src/shared/texExport'
import { valueTex } from '../../src/shared/plot/svg'
import { tickTex } from '../../src/shared/plot/tikz'
import { DEFAULT_TEX_PROFILES, calloutEnvironments } from '../../src/shared/texProfiles'
import type { TexProfile } from '../../src/shared/texProfiles'

const article = DEFAULT_TEX_PROFILES[0]
const body: TexProfile = { ...article, standalone: false }
const context = {
  notePath: 'notes/kinematics.md',
  files: [
    'notes/kinematics.md',
    'attachments/cart.png',
    'notes/Other.md',
    'notes/plot%1.png',
    'attachments/Pasted image 20260927025841.png',
    'attachments/图 1.png',
    'attachments/a&b~c.png'
  ],
  calloutTitle: (kind: string) => kind[0].toUpperCase() + kind.slice(1)
}

/** The body of a note, without the comment at the top. */
const convert = (text: string, profile: Partial<TexProfile> = {}): string =>
  noteToTex(text, { ...body, ...profile }, context).split('\n\n').slice(1).join('\n\n').trim()

describe('noteToTex', () => {
  it('exports simulated data in place of the lab setup', () => {
    for (const kind of labKinds) {
      const table = convert('```lab ' + kind + '\n```\n')
      expect(table).toContain('Simulated data')
      expect(table).not.toMatch(/verbatim|undefined|NaN|Infinity/)
    }
    const tex = convert('```lab pendulum\n```\n')
    expect(tex).toContain('Simulated data')
    expect(tex).toContain('\\theta_0')
    expect(tex).toContain('2.1529')
    expect(tex).not.toContain('verbatim')
  })

  it('exports domain, range, roots and maps in tables of functions', () => {
    const setup = initial('transform')
    if (setup.kind !== 'transform') throw new Error('Expected a function bench')
    const data = labMarkdown([setup, { ...setup, family: 'reciprocal' }, { ...setup, family: 'sin', d: 0 }], createTranslator('en'))
    const tex = convert(data)
    expect(tex).toContain('\\mathbb{R}')
    expect(tex).toContain('\\mapsto')
    expect(tex).toContain('\\setminus')
    expect(tex).toContain('\\mathbb{Z}')
    expect(tex).not.toMatch(/[ℝℤ∅−∞∖∈∪≥≠∣±π√∛³ᵏ↦∘]/)
  })

  it('translates measurement symbols in static lab tables without touching formulas or code', () => {
    const t = createTranslator('en')
    for (const kind of labKinds) {
      const s = initial(kind)
      if (s.kind === 'circuit') s.probe = 4 // the resistance cell contains Ω
      const tex = convert(labMarkdown([s], t))
      expect(tex).toContain('\\begin{tabular}')
      expect(tex).not.toMatch(/[θμµλℓᴄ₀ΩΔₐₑₛₖωₜᵣₘₓ⁻¹\u0307]/)
      if (kind === 'rolling') expect(tex).toContain('$\\omega$R (m/s)')
      if (kind === 'photoelectric') {
        expect(tex).toContain('$\\dot N$ (s$^{-1}$)')
        expect(tex).toContain('$K_{\\max}$ (eV)')
      }
      if (kind === 'rc') expect(tex).toContain('R (k$\\Omega$) & C ($\\mu$F) & U$_0$')
      if (kind === 'circuit') expect(tex).toContain('100 $\\Omega$')
    }
    const mixed = convert('| θ₀ | $λ$ | `μ` |\n|---|---|---|\n| 1 | 2 | 3 |')
    expect(mixed).toContain('$\\theta_0$ & $λ$ & \\texttt{μ}')
  })

  it('writes a whole document by the profile, from the note and its name', () => {
    const tex = noteToTex('Hello.\n', { ...article, program: 'xelatex' }, context)
    const lines = tex.split('\n')
    expect(lines[0]).toBe('% !TeX program = xelatex')
    expect(isExported(tex)).toBe(true)
    expect(tex).toContain('\\documentclass[11pt,a4paper]{article}')
    expect(tex).toContain('\\usepackage{amsmath,amssymb,amsthm}')
    expect(tex).toContain('\\title{kinematics}')
    expect(tex.indexOf('\\maketitle')).toBeGreaterThan(tex.indexOf('\\begin{document}'))
    expect(tex.trimEnd().endsWith('Hello.\n\n\\end{document}')).toBe(true)
  })

  it('writes only the body when the profile says so', () => {
    const tex = noteToTex('Hello.\n', body, context)
    expect(tex).not.toContain('\\documentclass')
    expect(tex).not.toContain('\\begin{document}')
    expect(tex.trimEnd().endsWith('Hello.')).toBe(true)
  })

  it('gives Markdown and HTML highlights a background in both built-in profiles', () => {
    for (const profile of DEFAULT_TEX_PROFILES) {
      const tex = noteToTex('==判别式==决定了根的个数[^1]。 <mark>**key**</mark>\n\n[^1]: 在实数范围内。', profile, context)
      expect(tex).toContain('\\usepackage{xcolor}')
      expect(tex).toMatch(/\\providecommand\{\\hl\}\[1\].*\\colorbox\[HTML\]\{FFF3A3\}\{.*#1\}/)
      expect(tex).toContain('\\hl{判别式}决定了根的个数\\footnote{在实数范围内。')
      expect(tex).toContain('\\textbf{\\hl{key}}')
    }
  })

  it('keeps breaks and footnotes outside highlight boxes', () => {
    const tex = noteToTex('==two words[^1]\n判别式决定了二次方程有多少个实数根。==\n\n[^1]: See $x$.', article, context)
    expect(tex).toContain('\\hl{two} \\hl{words}\\footnote{See $x$.\\label{stemma-fn-1}}\\\\\n\\hl{')
    expect(tex).toMatch(/\}\\hspace\{[^}]+\}\\hl\{/)
  })

  it('adds no highlight package to plain notes or body-only exports', () => {
    const plain = noteToTex('plain\n\n```tex\n\\hl{example}\n```', article, context)
    expect(plain).not.toContain('\\usepackage{xcolor}')
    expect(plain).not.toContain('\\providecommand{\\hl}')
    expect(convert('==key==')).toBe('\\providecommand{\\hl}[1]{#1}\n\\hl{key}')
  })

  it('turns headings into the commands of the profile', () => {
    expect(convert('# A\n## B\n####### not a heading\n')).toBe('\\section{A}\n\n\\subsection{B}\n\n\\#\\#\\#\\#\\#\\#\\# not a heading')
    expect(convert('# A\n## B\n', { headings: ['chapter', 'section'], numbered: false })).toBe(
      '\\chapter*{A}\n\n\\section*{B}'
    )
  })

  it('keeps math as it is, and writes display math by the profile', () => {
    expect(convert('Speed $v = \\frac{dx}{dt}$, 5% of $c$.')).toBe('Speed $v = \\frac{dx}{dt}$, 5\\% of $c$.')
    expect(convert('$$\nF = ma\n$$')).toBe('\\[\nF = ma\n\\]')
    expect(convert('$$\nF = ma\n$$', { displayMath: 'equation' })).toBe('\\begin{equation}\nF = ma\n\\end{equation}')
    expect(convert('$$\\begin{align} a &= b \\end{align}$$')).toBe('\\begin{align} a &= b \\end{align}')
  })

  it('escapes what LaTeX would read as commands', () => {
    expect(escapeTex('a_b & {c} #1 ~ ^ \\ % $')).toBe(
      'a\\_b \\& \\{c\\} \\#1 \\textasciitilde{} \\textasciicircum{} \\textbackslash{} \\% \\$'
    )
    expect(convert('**bold** *it* ~~gone~~ `x_1`')).toBe('\\textbf{bold} \\emph{it} \\sout{gone} \\texttt{x\\_1}')
  })

  it('keeps line breaks inside a paragraph, or joins them', () => {
    expect(convert('one\ntwo')).toBe('one\\\\\ntwo')
    expect(convert('one\ntwo', { keepLineBreaks: false })).toBe('one\ntwo')
  })

  it('turns callouts into the environments of the profile, and others into quotes', () => {
    expect(convert('> [!theorem] Newton\n> $F = ma$.')).toBe('\\begin{theorem}[{Newton}]\n$F = ma$.\n\\end{theorem}')
    expect(convert('> [!theorem] On $[0,1]$\n> x')).toBe('\\begin{theorem}[{On $[0,1]$}]\nx\n\\end{theorem}')
    expect(convert('> [!proof]\n> Clear.')).toBe('\\begin{proof}\nClear.\n\\end{proof}')
    expect(convert('> [!tip]- Units\n> Check them.')).toBe('\\begin{quote}\n\\textbf{Units}\\par\nCheck them.\n\\end{quote}')
    expect(convert('> [!warning]\n> Hot.')).toBe('\\begin{quote}\n\\textbf{Warning}\\par\nHot.\n\\end{quote}')
    expect(convert('> Plain.')).toBe('\\begin{quote}\nPlain.\n\\end{quote}')
    // `---` under the title is a rule, not the underline of a heading.
    expect(convert('> [!proof]\n> ---\n> Clear.')).toBe(
      '\\begin{proof}\n\\par\\noindent\\rule{\\linewidth}{0.4pt}\\par\n\nClear.\n\\end{proof}'
    )
  })

  it('writes lists, tasks and code', () => {
    expect(convert('- a\n- [ ] b\n- [x] c\n- [link](https://x.org)')).toBe(
      '\\begin{itemize}\n\\item a\n\\item[$\\square$] b\n\\item[$\\boxtimes$] c\n\\item \\href{https://x.org}{link}\n\\end{itemize}'
    )
    expect(convert('3. a\n4. b')).toBe('\\begin{enumerate}\n\\setcounter{enumi}{2}\n\\item a\n\\item b\n\\end{enumerate}')
    // A nested numbered list that starts elsewhere sets its own counter, not the outer one's.
    const nested = convert('1. a\n\n   3. b\n   4. c\n\n2. d')
    expect(nested).toContain('\\setcounter{enumii}{2}')
    expect(nested).not.toContain('{enumi}')
    expect(convert('```python\nprint(1)\n```')).toBe('\\begin{lstlisting}[language=Python]\nprint(1)\n\\end{lstlisting}')
    expect(convert('```js\nx\n```', { code: 'minted' })).toBe('\\begin{minted}{js}\nx\n\\end{minted}')
    expect(convert('```\nx\n```', { code: 'verbatim' })).toBe('\\begin{verbatim}\nx\n\\end{verbatim}')
  })

  it('places pictures by their path from the note, at the size the note gives', () => {
    expect(convert('![[cart.png]]')).toBe(
      '\\begin{center}\n\\includegraphics[width=0.8\\linewidth]{../attachments/cart.png}\n\\end{center}'
    )
    expect(convert('![[plot%1.png]]', {})).not.toContain('includegraphics')
    expect(convert('See ![[cart.png|200]] here.')).toBe('See \\includegraphics[width=150pt]{../attachments/cart.png} here.')

  })

  it('hands LaTeX a picture name with spaces or Chinese letters as it is', () => {
    expect(convert('![[Pasted image 20260927025841.png]]', { imageWidth: '' })).toBe(
      '\\begin{center}\n\\includegraphics{\\detokenize{../attachments/Pasted image 20260927025841.png}}\n\\end{center}'
    )
    expect(convert('See ![[图 1.png|200]] here.')).toBe(
      'See \\includegraphics[width=150pt]{\\detokenize{../attachments/图 1.png}} here.'
    )
    expect(convert('![[a&b~c.png]]')).toContain('{\\detokenize{../attachments/a&b~c.png}}')
    expect(texFileName('../figs/plot-1_a.png')).toBe('../figs/plot-1_a.png')
  })

  it('writes wiki links as their text, and leaves out front matter and comments', () => {
    expect(convert('---\ntags: [a]\n---\n[[Other]] and [[Other|that]] %%hidden%%')).toBe('Other and that')
  })

  it('writes tables with their alignment', () => {
    expect(convert('| a | b |\n|:-:|--:|\n| 1 | $x$ |')).toBe(
      '\\begin{center}\n\\begin{tabular}{c r}\n\\hline\na & b \\\\ \\hline\n1 & $x$ \\\\\n\\hline\n\\end{tabular}\n\\end{center}'
    )
  })
})

it('reads callout environments one a line', () => {
  expect([...calloutEnvironments('Theorem: theorem\nbad line\nnote : remark\n')]).toEqual([
    ['theorem', 'theorem'],
    ['note', 'remark']
  ])
})

describe('handlesCjk', () => {
  it('knows the profiles that can show Chinese', async () => {
    const { handlesCjk, hasCjk } = await import('../../src/shared/texProfiles')
    expect(handlesCjk(DEFAULT_TEX_PROFILES[0])).toBe(false)
    expect(handlesCjk(DEFAULT_TEX_PROFILES[1])).toBe(true)
    expect(handlesCjk({ ...DEFAULT_TEX_PROFILES[0], preamble: '\\usepackage{xeCJK}' })).toBe(true)
    // Only the body: the document that takes it in decides.
    expect(handlesCjk({ ...DEFAULT_TEX_PROFILES[0], standalone: false })).toBe(true)
    expect(hasCjk('Newton 第一定律')).toBe(true)
    expect(hasCjk('F = ma，')).toBe(true)
    expect(hasCjk('F = ma, café')).toBe(false)
  })

  it('counts only the Chinese that the LaTeX puts on the page', async () => {
    const { typesetsCjk } = await import('../../src/shared/texExport')
    const article = DEFAULT_TEX_PROFILES[0]
    const tex = (note: string, files: string[] = [], notePath = '图/hw.md'): string =>
      noteToTex(note, article, { notePath, files, calloutTitle: (kind) => kind })
    // A picture's name and the note's folder in the opening comment are not on the page.
    expect(typesetsCjk(tex('A picture: ![[图 1.png]]\n', ['图 1.png']))).toBe(false)
    // The title made from the note's name is.
    expect(typesetsCjk(tex('Plain words.\n', [], 'notes/作业.md'))).toBe(true)
    // Words are, also in code and in embeds that are not pictures.
    expect(typesetsCjk(tex('See `![图](plot.png)`.\n'))).toBe(true)
    expect(typesetsCjk(tex('See ![[中文笔记]].\n'))).toBe(true)
    expect(typesetsCjk(tex('See [笔记](notes.md).\n'))).toBe(true)
    expect(typesetsCjk(tex('Plain words.\n'))).toBe(false)
  })
})

describe('plots and := in the LaTeX', () => {
  const note = '$g = 9.8$\n\n```plot\ny = g x\n```\n\n> [!note]\n> ```plot\n> y = \\sin x\n> ```\n\n```plot\nnothing here\n```\n'

  it('writes := as \\coloneqq, with mathtools or a stand-in for it', () => {
    expect(convert('Let $f := 2$.\n\n$$\nx:=1\n$$\n')).toBe(
      '\\providecommand{\\coloneqq}{\\mathrel{\\mathop:}=}\nLet $f \\coloneqq 2$.\n\n\\[\nx\\coloneqq 1\n\\]'
    )
    expect(noteToTex('$f := 2$\n', article, context)).toContain('\\usepackage{mathtools}')
    expect(noteToTex('$f = 2$\n', article, context)).not.toContain('mathtools')
  })

  it('lists the plot blocks in the order the export meets them, in quotes too', () => {
    expect(plotSources(note)).toEqual(['y = g x', 'y = \\sin x', 'nothing here'])
  })

  it('draws plots with TikZ, with the values the note gave them', () => {
    const tex = noteToTex(note, { ...article, plots: 'tikz' }, { ...context, plotValues: () => new Map([['g', 9.8]]) })
    expect(tex.match(/\\begin\{tikzpicture\}/g)).toHaveLength(2)
    expect(tex).toContain('\\usepackage{tikz}')
    expect(tex).toContain('$g = 9.8$')
    // A block with nothing to draw stays code.
    expect(tex).toContain('\\begin{lstlisting}\nnothing here\n\\end{lstlisting}')
  })

  it('puts in the pictures made of plots, or their code where there are none', () => {
    const values = { plotValues: () => new Map([['g', 9.8]]) }
    const named = noteToTex(note, article, { ...context, ...values, plotPicture: (index) => `kinematics-plot-${index + 1}.png` })
    expect(named).toContain('\\includegraphics[width=0.8\\linewidth]{kinematics-plot-1.png}')
    expect(named).toContain('\\includegraphics[width=0.8\\linewidth]{kinematics-plot-2.png}')
    expect(noteToTex(note, article, { ...context, ...values })).toContain('\\begin{lstlisting}\ny = g x\n\\end{lstlisting}')
  })
})

describe('the pictures of plots', () => {
  it('are named after the LaTeX file, without what TeX cannot read in a name', () => {
    expect(plotPictureName('fall', 0)).toBe('fall-plot-1.png')
    expect(plotPictureName('100% {done}', 1)).toBe('100_ _done_-plot-2.png')
    expect(plotPictureName('fall', 0, 1)).toBe('fall-plot-1-2.png')
  })

  it('show values in the legend as math, with powers of ten', () => {
    expect(valueTex(9.8)).toBe('9.8')
    expect(valueTex(1e-8)).toBe('10^{-8}')
    expect(valueTex(-2.5e12)).toBe('-2.5 \\times 10^{12}')
    const tex = noteToTex('```plot\ny = k x\n```\n', { ...article, plots: 'tikz' }, { ...context, plotValues: () => new Map([['k', 1e-8]]) })
    expect(tex).toContain('$k = 10^{-8}$')
  })
})

describe('a tick as math', () => {
  it('writes minus signs, π and powers of ten for LaTeX', () => {
    expect(tickTex('−π/2')).toBe('$-\\pi/2$')
    expect(tickTex('3π/4')).toBe('$3\\pi/4$')
    expect(tickTex('2×10⁻³')).toBe('$2\\times 10^{-3}$')
    expect(tickTex('−1.5')).toBe('$-1.5$')
  })
})

describe('numbered equations in LaTeX', () => {
  it('puts a labeled formula in an equation and keeps references', () => {
    const tex = convert('See \\eqref{eq:a}.\n\n$$\na = b \\label{eq:a}\n$$\n\n$$\nc = d\n$$')
    expect(tex).toContain('See \\eqref{eq:a}.')
    expect(tex).toContain('\\begin{equation}\na = b \\label{eq:a}\n\\end{equation}')
    expect(tex).toContain('\\[\nc = d\n\\]')
  })
})
