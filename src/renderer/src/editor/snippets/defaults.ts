import { linePrefix } from './mathKeys'
import { SNIPPET_VARIABLES } from './snippet'
import type { SnippetDefinition } from './snippet'

/**
 * The snippets that come with the app.
 *
 * They are adapted from the default snippets of Obsidian LaTeX Suite
 * (https://github.com/artisticat1/obsidian-latex-suite, MIT License,
 * copyright (c) 2022 artisticat1; see THIRD-PARTY-NOTICES.md), so that
 * typing habits carry over. Left out are the snippets for commands that
 * KaTeX does not typeset (\cancelto) and the ones that only pair brackets,
 * which the editor does by itself.
 */

const GREEK = new RegExp(`^(?:${SNIPPET_VARIABLES.GREEK})$`)

/**
 * The placeholder of a new formula inside a line. The formula is never
 * empty, because the parser cannot tell an empty one, `$$`, from the start
 * of a block. The placeholder is selected, so typing replaces it.
 */
export const EMPTY_FORMULA = '□'

const MATH_SNIPPETS: SnippetDefinition[] = [
  // Math mode
  { trigger: 'mk', replacement: `$\${0:${EMPTY_FORMULA}}$`, options: 'tA' },
  {
    trigger: 'dm',
    options: 'tAw',
    description: 'Display math',
    // The dollars go on lines of their own, without leaving an empty line
    // where the trigger was typed on a line by itself. In a list item the
    // block is indented so that it stays part of the item.
    replacement: (_match, { state, pos, matched }) => {
      const line = state.doc.lineAt(pos)
      if (line.text.slice(pos - line.from).trim() !== '') return false
      const quote = linePrefix(state, pos)
      const rest = line.text.slice(quote.length, pos - line.from - (matched.length - 1))
      const marker = /^(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/.exec(rest)?.[0] ?? ''
      const indent = ' '.repeat(marker.length)
      const block = `$$\n${indent}$0\n${indent}$$`
      return rest.slice(marker.length).trim() === '' ? block : `\n${indent}${block}`
    }
  },
  { trigger: /([^\\\w])beg/, replacement: '[[0]]\\begin{$0}\n$1\n\\end{$0}', options: 'MA', example: ' beg' },
  { trigger: /([^\\\w])beg/, replacement: '[[0]]\\begin{$0} $1 \\end{$0}', options: 'nA', example: ' beg' },

  // Greek letters
  { trigger: '@a', replacement: '\\alpha', options: 'mA' },
  { trigger: '@b', replacement: '\\beta', options: 'mA' },
  { trigger: '@g', replacement: '\\gamma', options: 'mA' },
  { trigger: '@G', replacement: '\\Gamma', options: 'mA' },
  { trigger: '@d', replacement: '\\delta', options: 'mA' },
  { trigger: '@D', replacement: '\\Delta', options: 'mA' },
  { trigger: '@e', replacement: '\\epsilon', options: 'mA' },
  { trigger: ':e', replacement: '\\varepsilon', options: 'mA' },
  { trigger: '@z', replacement: '\\zeta', options: 'mA' },
  { trigger: '@t', replacement: '\\theta', options: 'mA' },
  { trigger: '@T', replacement: '\\Theta', options: 'mA' },
  { trigger: ':t', replacement: '\\vartheta', options: 'mA' },
  { trigger: '@i', replacement: '\\iota', options: 'mA' },
  { trigger: '@k', replacement: '\\kappa', options: 'mA' },
  { trigger: '@l', replacement: '\\lambda', options: 'mA' },
  { trigger: '@L', replacement: '\\Lambda', options: 'mA' },
  { trigger: '@s', replacement: '\\sigma', options: 'mA' },
  { trigger: '@S', replacement: '\\Sigma', options: 'mA' },
  { trigger: '@u', replacement: '\\upsilon', options: 'mA' },
  { trigger: '@U', replacement: '\\Upsilon', options: 'mA' },
  { trigger: '@o', replacement: '\\omega', options: 'mA' },
  { trigger: '@O', replacement: '\\Omega', options: 'mA' },
  { trigger: 'ome', replacement: '\\omega', options: 'mA' },
  { trigger: 'Ome', replacement: '\\Omega', options: 'mA' },

  // Text environment
  { trigger: /\n\s*"/, replacement: '\n\\text{$0 } $1', options: 'mrA' },
  { trigger: 'text', replacement: '\\text{$0}$1', options: 'mA', priority: -1 },
  { trigger: '"', replacement: '\\text{$0}$1', options: 'mA', priority: -1 },

  // Basic operations
  { trigger: 'sr', replacement: '^{2}', options: 'mA' },
  { trigger: 'cb', replacement: '^{3}', options: 'mA' },
  { trigger: 'rd', replacement: '^{$0}$1', options: 'mA', description: 'Raise to the power of' },
  { trigger: '_', replacement: '_{$0}$1', options: 'mA' },
  { trigger: 'sts', replacement: '_\\text{$0}', options: 'mA' },
  { trigger: 'sq', replacement: '\\sqrt{ $0 }$1', options: 'mA' },
  { trigger: /(\d)rt/, replacement: '\\sqrt[[[0]]]{ $0 }$1', options: 'mA', description: 'Nth root', example: '3rt' },
  { trigger: '//', replacement: '\\frac{$0}{$1}$2', options: 'mA' },
  { trigger: /\bee/, replacement: 'e^{ $0 }$1', options: 'mA', example: 'ee' },
  { trigger: 'invs', replacement: '^{-1}', options: 'mA' },
  { trigger: /([^\\])(exp|log|ln)/, replacement: '[[0]]\\[[1]]', options: 'rmA', example: ' ln' },
  { trigger: 'conj', replacement: '^{*}', options: 'mA' },
  { trigger: 'Re', replacement: '\\mathrm{Re}', options: 'mA' },
  { trigger: 'Im', replacement: '\\mathrm{Im}', options: 'mA' },
  { trigger: 'bf', replacement: '\\mathbf{$0}', options: 'mA' },
  { trigger: 'rm', replacement: '\\mathrm{$0}$1', options: 'mA' },

  // Linear algebra
  { trigger: /([^\\])(det)/, replacement: '[[0]]\\[[1]]', options: 'rmA', example: ' det' },
  { trigger: 'trace', replacement: '\\mathrm{Tr}', options: 'mA' },

  // Accents and other things put on a letter
  { trigger: '([a-zA-Z])hat', replacement: '\\hat{[[0]]}', options: 'rmA', example: 'xhat' },
  { trigger: '([a-zA-Z])bar', replacement: '\\bar{[[0]]}', options: 'rmA', example: 'xbar' },
  { trigger: '([a-zA-Z])dot', replacement: '\\dot{[[0]]}', options: 'rmA', priority: -1, example: 'xdot' },
  { trigger: '([a-zA-Z])ddot', replacement: '\\ddot{[[0]]}', options: 'rmA', priority: 1, example: 'xddot' },
  { trigger: '([a-zA-Z])tilde', replacement: '\\tilde{[[0]]}', options: 'rmA', example: 'xtilde' },
  { trigger: '([a-zA-Z])und', replacement: '\\underline{[[0]]}', options: 'rmA', example: 'xund' },
  { trigger: '([a-zA-Z])vec', replacement: '\\vec{[[0]]}', options: 'rmA', example: 'xvec' },
  { trigger: '([a-zA-Z]),\\.', replacement: '\\mathbf{[[0]]}', options: 'rmA', example: 'x,.' },
  { trigger: '([a-zA-Z])\\.,', replacement: '\\mathbf{[[0]]}', options: 'rmA' },
  { trigger: '\\\\(${GREEK}),\\.', replacement: '\\boldsymbol{\\[[0]]}', options: 'rmA' },
  { trigger: '\\\\(${GREEK})\\.,', replacement: '\\boldsymbol{\\[[0]]}', options: 'rmA' },

  { trigger: 'hat', replacement: '\\hat{$0}$1', options: 'mA' },
  { trigger: 'bar', replacement: '\\bar{$0}$1', options: 'mA' },
  { trigger: 'dot', replacement: '\\dot{$0}$1', options: 'mA', priority: -1 },
  { trigger: 'ddot', replacement: '\\ddot{$0}$1', options: 'mA' },
  { trigger: 'cdot', replacement: '\\cdot', options: 'mA' },
  { trigger: 'tilde', replacement: '\\tilde{$0}$1', options: 'mA' },
  { trigger: 'und', replacement: '\\underline{$0}$1', options: 'mA' },
  { trigger: 'vec', replacement: '\\vec{$0}$1', options: 'mA' },
  { trigger: 'pmod', replacement: '\\pmod{${0:n}}$1', options: 'mA' },

  // A digit after a letter becomes its subscript: x3 gives x_{3}, and
  // \alpha3 gives \alpha_{3}. After any other command it is set apart
  // instead: \leq1 gives \leq 1.
  {
    trigger: /(\\?)([A-Za-z]+)(\d)/,
    replacement: (match) => {
      const [, backslash, name, digit] = match
      if (backslash === '') return `${name}_{${digit}}`
      return GREEK.test(name) ? `\\${name}_{${digit}}` : `\\${name} ${digit}`
    },
    options: 'rmA',
    priority: -1,
    description: 'Subscript from a digit typed after a letter',
    example: 'x2'
  },
  // x_{3}4 gives x_{34}
  {
    trigger: '(\\\\(?:${GREEK})|[A-Za-z])_\\{(\\d+)\\}(\\d)',
    replacement: '[[0]]_{[[1]][[2]]}',
    options: 'rmA',
    priority: -1
  },
  // \dot{x}3 gives \dot{x}_{3}, and \dot{x}_{3}4 gives \dot{x}_{34}
  {
    trigger: '\\\\(${ACCENT})\\{(\\\\(?:${GREEK})|[A-Za-z])\\}(?:_\\{(\\d+)\\})?(\\d)',
    replacement: '\\[[0]]{[[1]]}_{[[2]][[3]]}',
    options: 'rmA',
    priority: -1
  },
  // \dot{\vec{a}}3 gives \dot{\vec{a}}_{3}
  {
    trigger:
      '\\\\(${ACCENT})\\{\\\\(${ACCENT})\\{(\\\\(?:${GREEK})|[A-Za-z])\\}\\}(?:_\\{(\\d+)\\})?(\\d)',
    replacement: '\\[[0]]{\\[[1]]{[[2]]}}_{[[3]][[4]]}',
    options: 'rmA',
    priority: -1
  },

  { trigger: 'xnn', replacement: 'x_{n}', options: 'mA' },
  { trigger: 'xjj', replacement: 'x_{j}', options: 'mA' },
  { trigger: 'xp1', replacement: 'x_{n+1}', options: 'mA' },
  { trigger: 'ynn', replacement: 'y_{n}', options: 'mA' },
  { trigger: 'yii', replacement: 'y_{i}', options: 'mA' },
  { trigger: 'yjj', replacement: 'y_{j}', options: 'mA' },

  // Symbols
  { trigger: 'ooo', replacement: '\\infty', options: 'mA' },
  { trigger: 'sum', replacement: '\\sum', options: 'mA' },
  { trigger: 'prod', replacement: '\\prod', options: 'mA' },
  { trigger: '\\sum', replacement: '\\sum_{${0:i}=${1:1}}^{${2:N}} $3', options: 'm' },
  { trigger: '\\prod', replacement: '\\prod_{${0:i}=${1:1}}^{${2:N}} $3', options: 'm' },
  { trigger: 'lim', replacement: '\\lim_{ ${0:n} \\to ${1:\\infty} } $2', options: 'mA' },
  { trigger: '+-', replacement: '\\pm', options: 'mA' },
  { trigger: '-+', replacement: '\\mp', options: 'mA' },
  { trigger: '...', replacement: '\\dots', options: 'mA' },
  { trigger: 'nabl', replacement: '\\nabla', options: 'mA' },
  { trigger: 'xx', replacement: '\\times', options: 'mA' },
  { trigger: '**', replacement: '\\cdot', options: 'mA' },
  { trigger: 'para', replacement: '\\parallel', options: 'mA' },
  { trigger: 'deg', replacement: '\\degree', options: 'mA' },

  { trigger: '===', replacement: '\\equiv', options: 'mA' },
  { trigger: '!=', replacement: '\\neq', options: 'mA' },
  { trigger: '>=', replacement: '\\geq', options: 'mA' },
  { trigger: '<=', replacement: '\\leq', options: 'mA' },
  { trigger: '>>', replacement: '\\gg', options: 'mA' },
  { trigger: '<<', replacement: '\\ll', options: 'mA' },
  { trigger: 'simm', replacement: '\\sim', options: 'mA' },
  { trigger: 'sim=', replacement: '\\simeq', options: 'mA' },
  { trigger: 'prop', replacement: '\\propto', options: 'mA' },

  { trigger: '<->', replacement: '\\leftrightarrow ', options: 'mA' },
  { trigger: '->', replacement: '\\to', options: 'mA' },
  { trigger: '!>', replacement: '\\mapsto', options: 'mA' },
  { trigger: '=>', replacement: '\\implies', options: 'mA' },
  { trigger: '=<', replacement: '\\impliedby', options: 'mA' },

  { trigger: 'and', replacement: '\\cap', options: 'wmA' },
  { trigger: 'orr', replacement: '\\cup', options: 'mA' },
  { trigger: 'inn', replacement: '\\in', options: 'mA' },
  { trigger: 'notin', replacement: '\\not\\in', options: 'mA' },
  { trigger: '\\\\\\', replacement: '\\setminus', options: 'mA' },
  { trigger: 'sub=', replacement: '\\subseteq', options: 'mA' },
  { trigger: 'sup=', replacement: '\\supseteq', options: 'mA' },
  { trigger: 'eset', replacement: '\\emptyset', options: 'mA' },
  { trigger: 'set', replacement: '\\{ $0 \\}$1', options: 'wmA' },
  // "exists" passes through \xi on the way.
  { trigger: /(n?)e\\xi sts/, replacement: '\\[[0]]exists', options: 'mA', priority: 1 },
  // So do "epsilon" and "upsilon", through \psi.
  { trigger: /(var)?e\\psi lon/, replacement: '\\[[0]]epsilon', options: 'mA', priority: 1 },
  { trigger: /([uU])\\psi lon/, replacement: '\\[[0]]psilon', options: 'mA', priority: 1 },

  { trigger: 'LL', replacement: '\\mathcal{L}', options: 'mA' },
  { trigger: 'HH', replacement: '\\mathcal{H}', options: 'mA' },
  { trigger: 'CC', replacement: '\\mathbb{C}', options: 'mA' },
  { trigger: 'RR', replacement: '\\mathbb{R}', options: 'mA' },
  { trigger: 'ZZ', replacement: '\\mathbb{Z}', options: 'mA' },
  { trigger: 'NN', replacement: '\\mathbb{N}', options: 'mA' },
  { trigger: 'QQ', replacement: '\\mathbb{Q}', options: 'mA' },

  // The backslash that a name typed without one is missing
  { trigger: '([^\\\\])(${GREEK})', replacement: '[[0]]\\[[1]]', options: 'rmA' },
  { trigger: '([^\\\\])(${SYMBOL})', replacement: '[[0]]\\[[1]]', options: 'rmA' },

  // After a command a space was put before what is typed next: "\alpha sr"
  { trigger: '\\\\(${GREEK}|${SYMBOL}) sr', replacement: '\\[[0]]^{2}', options: 'rmA' },
  { trigger: '\\\\(${GREEK}|${SYMBOL}) cb', replacement: '\\[[0]]^{3}', options: 'rmA' },
  { trigger: '\\\\(${GREEK}|${SYMBOL}) rd', replacement: '\\[[0]]^{$0}$1', options: 'rmA' },
  { trigger: '\\\\(${GREEK}) hat', replacement: '\\hat{\\[[0]]}', options: 'rmA' },
  { trigger: '\\\\(${GREEK}) dot', replacement: '\\dot{\\[[0]]}', options: 'rmA' },
  { trigger: '\\\\(${GREEK}) bar', replacement: '\\bar{\\[[0]]}', options: 'rmA' },
  { trigger: '\\\\(${GREEK}) vec', replacement: '\\vec{\\[[0]]}', options: 'rmA' },
  { trigger: '\\\\(${GREEK}) tilde', replacement: '\\tilde{\\[[0]]}', options: 'rmA' },
  { trigger: '\\\\(${GREEK}) und', replacement: '\\underline{\\[[0]]}', options: 'rmA' },

  // Derivatives and integrals
  { trigger: 'par', replacement: '\\frac{ \\partial ${0:y} }{ \\partial ${1:x} } $2', options: 'm' },
  {
    trigger: /par([0-9])/,
    replacement: '\\frac{ \\partial^{[[0]]} ${0:y} }{ \\partial ${1:x}^{[[0]]} } $2',
    options: 'mA',
    example: 'par2'
  },
  {
    trigger: 'parn',
    replacement: '\\frac{ \\partial^{${0:n}} ${1:y} }{ \\partial ${2:x}^{${0:n}} } $3',
    options: 'mA'
  },
  {
    trigger: /pa([A-Za-z])([A-Za-z])/,
    replacement: '\\frac{ \\partial [[0]] }{ \\partial [[1]] } ',
    options: 'rm',
    example: 'paxy'
  },
  { trigger: 'ddt', replacement: '\\frac{d}{dt} ', options: 'mA' },

  { trigger: /([^\\])int/, replacement: '[[0]]\\int', options: 'mA', priority: -1, example: ' int' },
  { trigger: '\\int', replacement: '\\int $0 \\, d${1:x} $2', options: 'm' },
  {
    trigger: 'dint',
    replacement: '\\int_{${0:0}}^{${1:1}} $2 \\, d${3:x} $4',
    options: 'mA',
    description: 'Definite integral'
  },
  { trigger: 'oint', replacement: '\\oint', options: 'mA' },
  { trigger: 'iint', replacement: '\\iint', options: 'mA' },
  { trigger: 'iiint', replacement: '\\iiint', options: 'mA' },
  { trigger: 'oinf', replacement: '\\int_{0}^{\\infty} $0 \\, d${1:x} $2', options: 'mA' },
  { trigger: 'infi', replacement: '\\int_{-\\infty}^{\\infty} $0 \\, d${1:x} $2', options: 'mA' },

  // Trigonometry
  {
    trigger: /([^\\])(arcsin|sin|arccos|cos|arctan|tan|csc|sec|cot)/,
    replacement: '[[0]]\\[[1]]',
    options: 'rmA',
    example: ' sin'
  },
  {
    trigger: /(arccsc|arcsec|arccot)/,
    replacement: '\\operatorname{[[0]]}$0',
    options: 'mA',
    priority: 1
  },

  // Typed over a selection
  { trigger: 'U', replacement: '\\underbrace{ ${VISUAL} }_{ $0 }', options: 'mv' },
  { trigger: 'O', replacement: '\\overbrace{ ${VISUAL} }^{ $0 }', options: 'mv' },
  { trigger: 'B', replacement: '\\underset{ $0 }{ ${VISUAL} }', options: 'mv' },
  { trigger: 'C', replacement: '\\cancel{ ${VISUAL} }', options: 'mv' },
  { trigger: 'S', replacement: '\\sqrt{ ${VISUAL} }', options: 'mv' },

  // Physics
  { trigger: 'kbt', replacement: 'k_{B}T', options: 'mA' },
  { trigger: 'msun', replacement: 'M_{\\odot}', options: 'mA' },

  // Quantum mechanics
  { trigger: 'dag', replacement: '^{\\dagger}', options: 'mA' },
  { trigger: 'o+', replacement: '\\oplus ', options: 'mA' },
  { trigger: 'ox', replacement: '\\otimes ', options: 'wmA' },
  { trigger: 'bra', replacement: '\\bra{$0} $1', options: 'mA' },
  { trigger: 'ket', replacement: '\\ket{$0} $1', options: 'mA' },
  { trigger: 'brk', replacement: '\\braket{ $0 | $1 } $2', options: 'mA' },
  { trigger: 'outer', replacement: '\\ket{${0:\\psi}} \\bra{${0:\\psi}} $1', options: 'mA' },

  // Environments: on lines of their own in a block, on one line inside a line
  {
    trigger: /([pbBvV]mat)/,
    replacement: '\\begin{[[0]]rix}\n$0\n\\end{[[0]]rix}',
    options: 'rMA',
    example: 'pmat'
  },
  {
    trigger: /(matrix|cases|array)/,
    replacement: '\\begin{[[0]]}\n$0\n\\end{[[0]]}',
    options: 'rMA',
    example: 'cases'
  },
  { trigger: /([pbBvV]mat)/, replacement: '\\begin{[[0]]rix}$0\\end{[[0]]rix}', options: 'rnA', example: 'pmat' },
  { trigger: /(matrix|cases|array)/, replacement: '\\begin{[[0]]}$0\\end{[[0]]}', options: 'rnA', example: 'cases' },
  { trigger: 'align', replacement: '\\begin{aligned}\n$0\n\\end{aligned}', options: 'MA' },
  { trigger: 'align', replacement: '\\begin{aligned}$0\\end{aligned}', options: 'nA' },

  // Brackets
  { trigger: 'avg', replacement: '\\langle $0 \\rangle $1', options: 'mA' },
  { trigger: 'norm', replacement: '\\lvert $0 \\rvert $1', options: 'mA', priority: 1 },
  { trigger: 'Norm', replacement: '\\lVert $0 \\rVert $1', options: 'mA', priority: 1 },
  { trigger: 'ceil', replacement: '\\lceil $0 \\rceil $1', options: 'mA' },
  { trigger: 'floor', replacement: '\\lfloor $0 \\rfloor $1', options: 'mA' },
  { trigger: 'mod', replacement: '|$0|$1', options: 'mA' },
  { trigger: 'lr(', replacement: '\\left( $0 \\right) $1', options: 'mA' },
  { trigger: 'lr{', replacement: '\\left\\{ $0 \\right\\} $1', options: 'mA' },
  { trigger: 'lr[', replacement: '\\left[ $0 \\right] $1', options: 'mA' },
  { trigger: 'lr|', replacement: '\\left| $0 \\right| $1', options: 'mA' },
  { trigger: 'lra', replacement: '\\left< $0 \\right> $1', options: 'mA' },

  // Longer pieces
  {
    trigger: 'tayl',
    replacement:
      "${0:f}(${1:x} + ${2:h}) = ${0:f}(${1:x}) + ${0:f}'(${1:x})${2:h} + ${0:f}''(${1:x}) \\frac{${2:h}^{2}}{2!} + \\dots$3",
    options: 'mA',
    description: 'Taylor expansion'
  },
  {
    trigger: /iden(\d)/,
    replacement: (match) => {
      const size = Number(match[1])
      const rows = Array.from({ length: size }, (_, row) =>
        Array.from({ length: size }, (_, column) => (row === column ? 1 : 0)).join(' & ')
      )
      return `\\begin{pmatrix}\n${rows.join(' \\\\\n')}\n\\end{pmatrix}`
    },
    options: 'mA',
    description: 'Identity matrix',
    example: 'iden3'
  }
]

/**
 * The commands of mhchem, whose braces hold chemistry rather than math:
 * `\ce{H2O}`, where a digit is a count of atoms and `->` an arrow, and
 * `\pu{25 mL}`. The math snippets do not expand inside them, or `H2`
 * would become `H_{2}` and `->` would become `\to`.
 */
export const CHEMISTRY_COMMANDS = ['ce', 'pu']

/** Chemistry, with the triggers of LaTeX Suite. */
const CHEMISTRY_SNIPPETS: SnippetDefinition[] = [
  { trigger: 'cee', replacement: '\\ce{$0}$1', options: 'mA', description: 'Chemical formula or equation' },
  { trigger: 'pu', replacement: '\\pu{$0}$1', options: 'mA', description: 'Physical unit (mhchem)' },
  // In the text of a note the formula comes with its dollars.
  { trigger: 'cee', replacement: '$\\ce{$0}$$1', options: 'tAw', description: 'Chemical formula or equation' }
]

export const DEFAULT_SNIPPETS: SnippetDefinition[] = [
  ...MATH_SNIPPETS.map((snippet) => ({
    ...snippet,
    excludedMacros: [...(snippet.excludedMacros ?? []), ...CHEMISTRY_COMMANDS]
  })),
  ...CHEMISTRY_SNIPPETS.map((snippet) => ({ ...snippet, excludedMacros: CHEMISTRY_COMMANDS }))
]
