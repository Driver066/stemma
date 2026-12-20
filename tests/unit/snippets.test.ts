import { python } from '@codemirror/lang-python'
import { docMath } from '../../src/renderer/src/editor/snippets/docMath'
import { history, undo } from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState, StateEffect } from '@codemirror/state'
import type { TransactionSpec } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { contextAt, environmentAt, inTextCommand } from '../../src/renderer/src/editor/snippets/context'
import { DEFAULT_SNIPPETS } from '../../src/renderer/src/editor/snippets/defaults'
import { ALL_AIDS, onEnter, onShiftTab, onTab, onType } from '../../src/renderer/src/editor/snippets/index'
import type { Step } from '../../src/renderer/src/editor/snippets/index'
import { autoFraction, bracketsToEnlarge, trimSnippetEnd } from '../../src/renderer/src/editor/snippets/mathKeys'
import { compileSnippets, findSnippet } from '../../src/renderer/src/editor/snippets/snippet'
import type { SnippetDefinition } from '../../src/renderer/src/editor/snippets/snippet'
import { insertExpansion, moveStop, tabstopField } from '../../src/renderer/src/editor/snippets/tabstops'
import { parseTemplate } from '../../src/renderer/src/editor/snippets/template'
import { formulaExpansion } from '../../src/shared/formulas/latex'

const snippets = compileSnippets(DEFAULT_SNIPPETS)

/** An editor on `text`, in which `|` marks the cursor. */
function editor(text: string): EditorState {
  const cursor = text.indexOf('|')
  return EditorState.create({
    doc: text.replace('|', ''),
    selection: { anchor: cursor === -1 ? text.length : cursor },
    extensions: [
      markdown({ base: markdownLanguage, extensions: [mathSyntax] }),
      history(),
      tabstopField,
      EditorState.allowMultipleSelections.of(true)
    ]
  })
}

function apply(state: EditorState, steps: Step[]): EditorState {
  for (const step of steps) state = state.update(step(state)).state
  return state
}

/** Types `text` one character at a time, as the keyboard would. */
function type(state: EditorState, text: string): EditorState {
  for (const char of text) {
    const steps = onType(state, char, snippets)
    state = steps
      ? apply(state, steps)
      : state.update({ ...state.replaceSelection(char), userEvent: 'input.type' }).state
  }
  return state
}

function tab(state: EditorState, times = 1): EditorState {
  for (let count = 0; count < times; count++) {
    const steps = onTab(state, snippets)
    if (!steps) throw new Error('Tab was left to the editor')
    state = apply(state, steps)
  }
  return state
}

function enter(state: EditorState, shift = false): EditorState {
  const steps = onEnter(state, shift)
  return steps ? apply(state, steps) : state.update(state.replaceSelection('\n')).state
}

/** The text with `|` at each cursor and `[...]` around each selection. */
function show(state: EditorState): string {
  let text = state.doc.toString()
  const ranges = [...state.selection.ranges].sort((a, b) => b.from - a.from)
  for (const range of ranges) {
    text = range.empty
      ? text.slice(0, range.from) + '|' + text.slice(range.from)
      : text.slice(0, range.from) + '[' + text.slice(range.from, range.to) + ']' + text.slice(range.to)
  }
  return text
}

/** Types into an empty formula inside a line and shows the formula. */
function inline(text: string): string {
  return show(type(editor('$|$'), text))
}

describe('templates', () => {
  it('finds stops, placeholders and the selection', () => {
    expect(parseTemplate('\\frac{$0}{$1}$2')).toEqual({
      text: '\\frac{}{}',
      stops: [
        { number: 0, from: 6, to: 6 },
        { number: 1, from: 8, to: 8 },
        { number: 2, from: 9, to: 9 }
      ]
    })
    expect(parseTemplate('\\lim_{ ${0:n} \\to ${1:\\infty} }')).toEqual({
      text: '\\lim_{ n \\to \\infty }',
      stops: [
        { number: 0, from: 7, to: 8 },
        { number: 1, from: 13, to: 19 }
      ]
    })
    expect(parseTemplate('\\sqrt{ ${VISUAL} }', 'x+y').text).toBe('\\sqrt{ x+y }')
  })

  it('leaves dollars that are not stops alone', () => {
    expect(parseTemplate('$$\n$0\n$$')).toEqual({
      text: '$$\n\n$$',
      stops: [{ number: 0, from: 3, to: 3 }]
    })
    expect(parseTemplate('${0:{a}b}').text).toBe('{a}b')
  })
})

describe('matching', () => {
  const find = (definitions: SnippetDefinition[], before: string, after = '') =>
    findSnippet(compileSnippets(definitions), {
      before,
      after,
      mode: 'inline',
      auto: true,
      context: { state: editor(''), pos: 0 }
    })

  it('tries the higher priority first, then the longer trigger', () => {
    const definitions: SnippetDefinition[] = [
      { trigger: 'dot', replacement: 'short', options: 'mA' },
      { trigger: 'ddot', replacement: 'long', options: 'mA' },
      { trigger: 'ot', replacement: 'first', options: 'mA', priority: 1 }
    ]
    expect(find(definitions, 'xddot')?.template).toBe('first')
    expect(find(definitions.slice(0, 2), 'xddot')).toEqual({ length: 4, template: 'long' })
  })

  it('fills in groups and variables of a pattern', () => {
    const definitions: SnippetDefinition[] = [
      { trigger: '([^\\\\])(${GREEK})', replacement: '[[0]]\\[[1]]', options: 'rmA' }
    ]
    expect(find(definitions, 'a beta')).toEqual({ length: 5, template: ' \\beta' })
    expect(find(definitions, 'a \\gamma')).toBeNull()
  })

  it('keeps a word-only trigger out of longer words', () => {
    const definitions: SnippetDefinition[] = [
      { trigger: 'and', replacement: '\\cap', options: 'wmA' }
    ]
    expect(find(definitions, 'A and')?.template).toBe('\\cap')
    expect(find(definitions, 'land')).toBeNull()
    expect(find(definitions, 'A and', 'y')).toBeNull()
  })

  it('skips a snippet whose function declines', () => {
    const definitions: SnippetDefinition[] = [
      { trigger: 'ab', replacement: () => false, options: 'mA', priority: 1 },
      { trigger: 'b', replacement: 'plain', options: 'mA' }
    ]
    expect(find(definitions, 'ab')).toEqual({ length: 1, template: 'plain' })
  })
})

describe('where the cursor is', () => {
  const mode = (text: string) => {
    const state = editor(text)
    return contextAt(state, state.selection.main.head).mode
  }

  it('tells text, math inside a line, math on its own and code apart', () => {
    expect(mode('some |text')).toBe('text')
    expect(mode('so $a + |b$ holds')).toBe('inline')
    expect(mode('so $|a$ holds')).toBe('inline')
    expect(mode('so $a|$ holds')).toBe('inline')
    expect(mode('so $a$| holds')).toBe('text')
    expect(mode('$a$|$b$')).toBe('text')
    expect(mode('$$\na + |b\n$$')).toBe('block')
    expect(mode('$$\n|\n$$')).toBe('block')
    expect(mode('so $$a + |b$$ here')).toBe('block')
    expect(mode('`a + |b`')).toBe('code')
    expect(mode('```\n$a + |b$\n```')).toBe('code')
  })

  it('takes an empty pair of dollars for a formula, also at the start of a line', () => {
    expect(mode('so $|$ holds')).toBe('inline')
    expect(mode('$|$')).toBe('inline')
    expect(mode('$ | $')).toBe('inline')
    expect(mode('a \\$|$ b')).toBe('text')
  })

  it('takes a formula that ends in a space for math', () => {
    expect(mode('so $a + |$ holds')).toBe('inline')
  })

  it('knows a block that is not closed yet', () => {
    expect(mode('$$\na + |b\n\nmore')).toBe('block')
  })

  it('knows the words inside math', () => {
    expect(mode('$x \\text{if |} y$')).toBe('mathText')
    expect(mode('$x \\text{if} |y$')).toBe('inline')
    expect(mode('$$\n\\begin{ca|}\n$$')).toBe('mathText')
    expect(inTextCommand('\\text{a \\textbf{b} c')).toBe(true)
    expect(inTextCommand('\\mathrm{a')).toBe(false)
    expect(inTextCommand('\\text{a} \\{ b')).toBe(false)
  })

  it('finds the environment around a place', () => {
    expect(environmentAt('\\begin{pmatrix} a & ')).toBe('pmatrix')
    expect(environmentAt('\\begin{pmatrix} a \\end{pmatrix} + ')).toBeNull()
    expect(environmentAt('\\begin{aligned} x \\begin{cases} 1 \\end{cases} ')).toBe('aligned')
  })
})

describe('starting a formula', () => {
  it('makes a formula inside a line with something to type over', () => {
    const state = type(editor('so |'), 'mk')
    expect(show(state)).toBe('so $[□]$')
    expect(show(type(state, 'x'))).toBe('so $x|$')
    // The first letter typed is not taken for a command on the selection.
    expect(show(type(state, 'S'))).toBe('so $S|$')
  })

  it('makes a block on lines of its own', () => {
    expect(show(type(editor('|'), 'dm'))).toBe('$$\n|\n$$')
    expect(show(type(editor('so |'), 'dm'))).toBe('so \n$$\n|\n$$')
    expect(show(type(editor('> so |'), 'dm'))).toBe('> so \n> $$\n> |\n> $$')
    expect(show(type(editor('- |'), 'dm'))).toBe('- $$\n  |\n  $$')
    // Not in the middle of a line, and not inside a word.
    expect(show(type(editor('a | b'), 'dm'))).toBe('a dm| b')
    expect(show(type(editor('a|'), 'dm'))).toBe('adm|')
  })

  it('leaves text, code and words inside math alone', () => {
    expect(show(type(editor('the |'), 'sum xx alpha'))).toBe('the sum xx alpha|')
    expect(show(type(editor('`|`'), 'sum'))).toBe('`sum|`')
    expect(show(type(editor('$\\text{|}$'), 'sum and x3'))).toBe('$\\text{sum and x3|}$')
  })
})

describe('typing plot lines', () => {
  it('uses block snippets for both dimensions, local plots and quoted or unfinished blocks', () => {
    expect(show(type(editor('```plot\n|\n```'), 'xsr+ysr<=4'))).toBe('```plot\nx^{2}+y^{2}\\leq 4|\n```')
    expect(show(type(editor('```plot\n|\n```'), 'sin xsr'))).toBe('```plot\n\\sin x^{2}|\n```')
    expect(show(type(editor('~~~plot3d local\nz = |\n~~~'), '@o'))).toBe('~~~plot3d local\nz = \\omega|\n~~~')
    expect(show(type(editor('> ```plot2d\n> y = |\n> ```'), 'xsr'))).toBe('> ```plot2d\n> y = x^{2}|\n> ```')
    expect(show(type(editor('```plot\ny = |'), 'x/'))).toBe('```plot\ny = \\frac{x}{|}')
    const state = editor('```plot\nf|\n```')
    const own = compileSnippets([{ trigger: 'f', replacement: 'f(x)', options: 'M' }])
    expect(show(apply(state, onTab(state, own)!))).toBe('```plot\nf(x)|\n```')
    expect(contextAt(state, state.selection.main.head).mode).toBe('code')
  })

  it('limits a fraction to one coordinate or bound while keeping nested commas and TeX spacing', () => {
    const fraction = (line: string) => show(type(editor('```plot\n' + line + '|\n```'), '/'))
    expect(fraction('A = (1,2')).toContain('A = (1,\\frac{2}{|}')
    expect(fraction('x \\in [0,1')).toContain('x \\in [0,\\frac{1}{|}')
    expect(fraction('A = (1,2,3')).toContain('A = (1,2,\\frac{3}{|}')
    expect(fraction('y = f(x,y)')).toContain('y = \\frac{f(x,y)}{|}')
    expect(fraction('y = 2\\,x')).toContain('y = \\frac{2\\,x}{|}')
    expect(inline('1,2/')).toBe('$\\frac{1,2}{|}$')
  })

  it('leaves fences, other code, labels, comments and read-only previews alone', () => {
    for (const note of [
      '```plot |\n\n```', '```plot\ny = x\n```|', '```plotter\n|\n```', '```python\n|\n```',
      '```plot\ny = x % |\n```', '```plot\ny = x, \\text{|}\n```', '```plot\n\\color{|} y = x\n```'
    ]) expect(show(type(editor(note), '@a'))).toBe(note.replace('|', '@a|'))
    expect(show(type(editor('```plot\n\\% |\n```'), '@a'))).toContain('\\% \\alpha')
    const state = editor('```plot\ny = @|\n```').update({ effects: StateEffect.appendConfig.of(EditorState.readOnly.of(true)) }).state
    expect(onType(state, 'a', snippets)).toBeNull()
    expect(onTab(state, snippets)).toBeNull()
  })

  it('wraps a selected expression without letting wrappers replace comments or fences', () => {
    const state = editor('```plot\ny = |x % comment\n```')
    const anchor = state.selection.main.head
    const through = (head: number) => state.update({ selection: { anchor, head } }).state
    expect(show(type(through(anchor + 1), 'S'))).toBe('```plot\ny = \\sqrt{ x }| % comment\n```')
    expect(onType(through(anchor + 4), 'S', snippets)).toBeNull()
    expect(onType(through(state.doc.length), 'S', snippets)).toBeNull()
  })

  it('keeps stops and bracket edits local to the line, with multi-line cases still navigable', () => {
    const state = editor('```plot\ny = (\\frac{x}{2}) % \\text{\ny = |\ny = (x)\n```')
    expect(onTab(state, snippets)).toBeNull()
    expect(show(tab(type(state, '//')))).toBe('```plot\ny = (\\frac{x}{2}) % \\text{\ny = \\frac{}{|}\ny = (x)\n```')
    const cases = editor('```plot\ny = \\begin{cases}\nx|\n\\end{cases}\n```')
    expect(show(tab(cases))).toContain('x & |')
    expect(show(enter(cases, true))).toContain('\\end{cases}|\n```')
  })
})

describe('typing math', () => {
  it('expands the short forms', () => {
    expect(inline('xsr')).toBe('$x^{2}|$')
    expect(inline('@a+@b')).toBe('$\\alpha+\\beta|$')
    expect(inline('a<=b')).toBe('$a\\leq b|$')
    expect(inline('x->ooo')).toBe('$x\\to \\infty|$')
    expect(inline('x inn RR')).toBe('$x \\in \\mathbb{R}|$')
    expect(inline('A and B')).toBe('$A \\cap B|$')
    expect(inline('a**b')).toBe('$a\\cdot b|$')
  })

  it('adds the backslash to names typed without one', () => {
    expect(inline('alpha')).toBe('$\\alpha|$')
    expect(inline('2pi')).toBe('$2\\pi|$')
    expect(inline('sin x')).toBe('$\\sin x|$')
    expect(inline('theta')).toBe('$\\theta|$')
    expect(inline('epsilon')).toBe('$\\epsilon|$')
    expect(inline('varepsilon')).toBe('$\\varepsilon|$')
    expect(inline('exists')).toBe('$\\exists|$')
  })

  it('sets a letter typed after a command apart from it', () => {
    expect(inline('alphax')).toBe('$\\alpha x|$')
    expect(inline('sinh')).toBe('$\\sinh|$')
    expect(inline('alphasr')).toBe('$\\alpha^{2}|$')
    expect(inline('alphahat')).toBe('$\\hat{\\alpha}|$')
  })

  it('does not get in the way of a command typed by hand', () => {
    expect(inline('\\varepsilon')).toBe('$\\varepsilon|$')
    expect(inline('\\int')).toBe('$\\int|$')
    expect(inline('\\mathbb')).toBe('$\\mathbb|$')
    expect(inline('\\myown')).toBe('$\\myown|$')
  })

  it('makes subscripts of digits and puts accents on letters', () => {
    expect(inline('x3')).toBe('$x_{3}|$')
    expect(inline('x12')).toBe('$x_{12}|$')
    expect(inline('alpha3')).toBe('$\\alpha_{3}|$')
    expect(inline('a<=1')).toBe('$a\\leq 1|$')
    expect(inline('xhat')).toBe('$\\hat{x}|$')
    expect(inline('xddot')).toBe('$\\ddot{x}|$')
    expect(inline('xdot3')).toBe('$\\dot{x}_{3}|$')
    expect(inline('x^2')).toBe('$x^2|$')
  })

  it('walks through the stops of a snippet with Tab', () => {
    let state = type(editor('$|$'), '//')
    expect(show(state)).toBe('$\\frac{|}{}$')
    state = type(state, 'a')
    state = tab(state)
    expect(show(state)).toBe('$\\frac{a}{|}$')
    state = type(state, 'b')
    state = tab(state)
    expect(show(state)).toBe('$\\frac{a}{b}|$')
    // The snippet is done: Tab now leaves the formula.
    expect(show(tab(state))).toBe('$\\frac{a}{b}$|')
  })

  it('goes back a stop with Shift+Tab', () => {
    let state = type(editor('$|$'), '//ab')
    state = tab(state)
    const back = onShiftTab(state)
    expect(back).not.toBeNull()
    expect(show(apply(state, back!))).toBe('$\\frac{[ab]}{}$')
  })

  it('selects a placeholder so that typing replaces it', () => {
    let state = type(editor('$|$'), 'lim')
    // Math inside a line leaves out a snippet's last space, as in LaTeX Suite.
    expect(show(state)).toBe('$\\lim_{ [n] \\to \\infty }$')
    state = tab(type(state, 'x'))
    expect(show(state)).toBe('$\\lim_{ x \\to [\\infty] }$')
    state = tab(type(state, '0'))
    expect(show(state)).toBe('$\\lim_{ x \\to 0 }|$')
  })

  it('finishes a snippet inside another before going on with the outer one', () => {
    let state = type(editor('$|$'), '//sq')
    expect(show(state)).toBe('$\\frac{\\sqrt{ | }}{}$')
    state = tab(type(state, 'x'))
    expect(show(state)).toBe('$\\frac{\\sqrt{ x }|}{}$')
    state = tab(state)
    expect(show(state)).toBe('$\\frac{\\sqrt{ x }}{|}$')
  })

  it('skips a library formula without skipping the next stop of an outer snippet', () => {
    let state = type(editor('$|$'), '//')
    expect(moveStop(state, 'formulaEnd')).toBeNull()
    const pos = state.selection.main.head
    const formula = formulaExpansion('m g h', ['m', 'g', 'h'])
    state = state.update(insertExpansion(state, pos, pos, formula, 'formula')).state
    state = type(state, '123')
    state = state.update(moveStop(state, 'formulaEnd')!).state
    expect(show(state)).toBe('$\\frac{123 g h|}{}$')
    expect(moveStop(state, 'formulaEnd')).toBeNull()
    expect(show(tab(state))).toBe('$\\frac{123 g h}{|}$')
  })

  it('edits the stops that share a number together', () => {
    const state = type(editor('$$\nx |\n$$'), 'beg')
    expect(show(state)).toBe('$$\nx \\begin{|}\n\n\\end{|}\n$$')
    // Words inside \begin{} are a name, not math.
    expect(show(type(state, 'cases'))).toBe('$$\nx \\begin{cases|}\n\n\\end{cases|}\n$$')
  })

  it('gives up the stops once the cursor leaves the snippet', () => {
    let state = type(editor('$|$ and more'), '//')
    state = state.update({ selection: { anchor: state.doc.length } }).state
    expect(state.field(tabstopField)).toBeNull()
  })

  it('expands some snippets only on Tab', () => {
    let state = type(editor('$|$'), 'sum')
    expect(show(state)).toBe('$\\sum|$')
    state = tab(state)
    expect(show(state)).toBe('$\\sum_{[i]=1}^{N}$')
    expect(show(tab(type(editor('$|$'), 'paxy')))).toBe(
      '$\\frac{ \\partial x }{ \\partial y }|$'
    )
  })

  it('wraps a selection', () => {
    let state = editor('$a + x+y$')
    state = state.update({ selection: EditorSelection.range(5, 8) }).state
    expect(show(type(state, 'U'))).toBe('$a + \\underbrace{ x+y }_{ | }$')
    expect(show(type(state, 'S'))).toBe('$a + \\sqrt{ x+y }|$')
    // Outside math, typing over a selection replaces it as always.
    state = editor('a + x+y').update({ selection: EditorSelection.range(4, 7) }).state
    expect(show(type(state, 'U'))).toBe('a + U|')
  })

  it('forgets the stops of an expansion that is undone', () => {
    let state = type(editor('$|$'), '//')
    expect(show(state)).toBe('$\\frac{|}{}$')
    expect(state.field(tabstopField)).not.toBeNull()
    let undone: TransactionSpec | null = null
    undo({ state, dispatch: (transaction) => (undone = transaction) })
    state = state.update(undone!).state
    expect(show(state)).toBe('$//|$')
    expect(state.field(tabstopField)).toBeNull()
    // Tab leaves the formula instead of looking for the stops.
    expect(show(tab(state))).toBe('$//$|')
  })

  it('brings the trigger back with one Undo', () => {
    let state = type(editor('$a|$'), 'xsr')
    expect(show(state)).toBe('$ax^{2}|$')
    let undone: TransactionSpec | null = null
    undo({ state, dispatch: (transaction) => (undone = transaction) })
    state = state.update(undone!).state
    expect(show(state)).toBe('$axsr|$')
  })
})

describe('fractions', () => {
  it('takes the term before the slash for the numerator', () => {
    expect(inline('a/')).toBe('$\\frac{a}{|}$')
    expect(inline('x+y/')).toBe('$x+\\frac{y}{|}$')
    expect(inline('(a+b)/')).toBe('$\\frac{a+b}{|}$')
    expect(inline('f(x)/')).toBe('$\\frac{f(x)}{|}$')
    expect(inline('2pi r/')).toBe('$\\frac{2\\pi r}{|}$')
    expect(inline('xsr/')).toBe('$\\frac{x^{2}}{|}$')
  })

  it('stops the numerator at a comparison and at the next cell of a matrix', () => {
    expect(inline('a<b/')).toBe('$a<\\frac{b}{|}$')
    expect(inline('a>b/')).toBe('$a>\\frac{b}{|}$')
    expect(show(type(editor('$\\begin{pmatrix}a&b|\\end{pmatrix}$'), '/'))).toBe(
      '$\\begin{pmatrix}a&\\frac{b}{|}\\end{pmatrix}$'
    )
  })

  it('needs something to make a fraction of', () => {
    expect(autoFraction('a + ')).toBeNull()
    expect(autoFraction('a)')).toBeNull()
    expect(inline('a /')).toBe('$a /|$')
  })

  it('goes on to the denominator and out', () => {
    const state = tab(type(editor('$|$'), 'a/b'))
    expect(show(state)).toBe('$\\frac{a}{b}|$')
  })
})

describe('Tab and Enter in math', () => {
  it('steps over the next closing bracket', () => {
    expect(show(tab(editor('$f(a|) + \\sqrt{b}$')))).toBe('$f(a)| + \\sqrt{b}$')
    expect(show(tab(editor('$f(a)| + \\sqrt{b}$')))).toBe('$f(a) + \\sqrt{b}|$')
    expect(show(tab(editor('$\\langle a| \\rangle b$')))).toBe('$\\langle a \\rangle| b$')
  })

  it('leaves a formula inside a line, without the spaces at its end', () => {
    expect(show(tab(editor('so $a + b|$ holds')))).toBe('so $a + b$| holds')
    expect(show(tab(editor('so $a + b |$ holds')))).toBe('so $a + b$| holds')
    expect(show(tab(editor('so $|$ holds')))).toBe('so $$| holds')
  })

  it('leaves a block for the line below it', () => {
    expect(show(tab(editor('$$\na + b|\n$$\nnext')))).toBe('$$\na + b\n$$\n|next')
    expect(show(tab(editor('$$\na + b|\n$$')))).toBe('$$\na + b\n$$\n|')
  })

  it('is left to the editor outside math', () => {
    expect(onTab(editor('some |text'), snippets)).toBeNull()
    expect(onTab(editor('```\n|\n```'), snippets)).toBeNull()
    expect(onEnter(editor('$a + |b$'), false)).toBeNull()
  })

  it('steps over the closing dollar when a dollar is typed there', () => {
    expect(show(type(editor('so $a|$ holds'), '$'))).toBe('so $a$| holds')
    expect(show(type(editor('so $|a$ holds'), '$'))).toBe('so $$|a$ holds')
  })

  it('steps over a closing bracket that already has its pair', () => {
    expect(show(type(editor('$\\frac{a|}{b}$'), '}'))).toBe('$\\frac{a}|{b}$')
    expect(show(type(editor('$f(x|)$'), ')'))).toBe('$f(x)|$')
    // A bracket that is missing is typed.
    expect(show(type(editor('$f(g(x|)$'), ')'))).toBe('$f(g(x)|)$')
    expect(show(type(editor('$[0, 1|)$'), ')'))).toBe('$[0, 1)|)$')
    expect(show(type(editor('f(x|)'), ')'))).toBe('f(x)|)')
  })

  it('starts cells and rows in a matrix', () => {
    let state = type(editor('$$\n|\n$$'), 'pmat')
    expect(show(state)).toBe('$$\n\\begin{pmatrix}\n|\n\\end{pmatrix}\n$$')
    state = type(tab(type(state, '1')), '0')
    expect(show(state)).toBe('$$\n\\begin{pmatrix}\n1 & 0|\n\\end{pmatrix}\n$$')
    state = type(enter(state), '0')
    expect(show(state)).toBe('$$\n\\begin{pmatrix}\n1 & 0 \\\\\n0|\n\\end{pmatrix}\n$$')
    state = enter(state, true)
    expect(show(state)).toBe('$$\n\\begin{pmatrix}\n1 & 0 \\\\\n0\n\\end{pmatrix}|\n$$')
  })

  it('leaves brackets in a cell before it starts the next cell', () => {
    const align = (body: string): string => `$$\n\\begin{align*}\n${body}\n\\end{align*}\n$$`
    // Out of the brace, then out of \left( ... \right), then the next cell.
    let state = tab(editor(align('\\pm \\frac{1}{2} &= \\left( \\frac{x}{a|} \\right)')))
    expect(show(state)).toBe(align('\\pm \\frac{1}{2} &= \\left( \\frac{x}{a}| \\right)'))
    state = tab(state)
    expect(show(state)).toBe(align('\\pm \\frac{1}{2} &= \\left( \\frac{x}{a} \\right)|'))
    state = tab(state)
    expect(show(state)).toBe(align('\\pm \\frac{1}{2} &= \\left( \\frac{x}{a} \\right) & |'))
    // Plain brackets, and brackets that a command writes.
    expect(show(tab(editor(align('E = V(x|)'))))).toBe(align('E = V(x)|'))
    expect(show(tab(editor(align('a \\langle b| \\rangle'))))).toBe(align('a \\langle b \\rangle|'))
    expect(show(tab(editor(align('\\{ a| \\}'))))).toBe(align('\\{ a \\}|'))
    expect(show(tab(editor(align('\\left\\{ a| \\right.'))))).toBe(align('\\left\\{ a \\right.|'))
    // Outside every bracket, Tab starts the next cell as before.
    expect(show(tab(editor(align('1 \\, \\mathrm{J}|'))))).toBe(align('1 \\, \\mathrm{J} & |'))
    expect(show(tab(editor(align('\\leftarrow x|'))))).toBe(align('\\leftarrow x & |'))
  })

  it('goes into an empty argument still ahead in the cell', () => {
    expect(show(tab(editor('$$\\begin{pmatrix}\\frac{x}|{} & 1\\end{pmatrix}$$')))).toBe(
      '$$\\begin{pmatrix}\\frac{x}{|} & 1\\end{pmatrix}$$'
    )
    // Not one in the next cell, and not an escaped brace.
    expect(show(tab(editor('$$\\begin{pmatrix}x| & \\frac{}{}\\end{pmatrix}$$')))).toBe(
      '$$\\begin{pmatrix}x & | & \\frac{}{}\\end{pmatrix}$$'
    )
    expect(show(tab(editor('$$\\begin{pmatrix}x| \\{\\}\\end{pmatrix}$$')))).toBe(
      '$$\\begin{pmatrix}x & | \\{\\}\\end{pmatrix}$$'
    )
  })

  it('does not count brackets in a comment', () => {
    expect(show(tab(editor('$$\\begin{align}f(x| % )\n+ y) & b\\end{align}$$')))).toBe(
      '$$\\begin{align}f(x % )\n+ y)| & b\\end{align}$$'
    )
    expect(show(tab(editor('$$\\begin{align}x| % \\frac{}{}\n\\end{align}$$')))).toBe(
      '$$\\begin{align}x & | % \\frac{}{}\n\\end{align}$$'
    )
    // An escaped percent sign is not a comment.
    expect(show(tab(editor('$$\\begin{align}f(5\\%|) & b\\end{align}$$')))).toBe(
      '$$\\begin{align}f(5\\%)| & b\\end{align}$$'
    )
  })

  it('does not leave a bracket that closes in another cell or is left open', () => {
    // A bracket opened in an earlier cell does not count.
    expect(show(tab(editor('$$\\begin{cases}(a & b|\\end{cases}$$')))).toBe(
      '$$\\begin{cases}(a & b & |\\end{cases}$$'
    )
    // A bracket with no partner in its cell starts the next cell too.
    expect(show(tab(editor('$$\\begin{cases}[0, 1|) & b\\end{cases}$$')))).toBe(
      '$$\\begin{cases}[0, 1 & |) & b\\end{cases}$$'
    )
    // A matrix inside the bracket: its cells are its own.
    expect(show(tab(editor('$$\\begin{align}x &= \\left( \\begin{matrix} a & b \\end{matrix}| \\right)\\end{align}$$')))).toBe(
      '$$\\begin{align}x &= \\left( \\begin{matrix} a & b \\end{matrix} \\right)|\\end{align}$$'
    )
  })

  it('leaves brackets in every environment with cells, and only them', () => {
    for (const name of ['pmatrix', 'bmatrix*', 'cases', 'aligned', 'alignat*', 'array', 'split']) {
      expect(show(tab(editor(`$$\\begin{${name}}f(x|)\\end{${name}}$$`)))).toBe(
        `$$\\begin{${name}}f(x)|\\end{${name}}$$`
      )
      expect(show(tab(editor(`$$\\begin{${name}}f(x)|\\end{${name}}$$`)))).toBe(
        `$$\\begin{${name}}f(x) & |\\end{${name}}$$`
      )
    }
    // The rows of gather have no cells: Tab does what it does outside one.
    expect(show(tab(editor('$$\\begin{gather}f(a|) = b\\end{gather}$$')))).toBe(
      '$$\\begin{gather}f(a)| = b\\end{gather}$$'
    )
    // Nor has subarray, which takes one column.
    expect(show(tab(editor('$\\sum_{\\begin{subarray}{c}i|\\end{subarray}} x$')))).not.toContain('&')
    // Enter still starts a row there.
    expect(show(enter(editor('$$\\begin{gather}a = b|\\end{gather}$$')))).toBe(
      '$$\\begin{gather}a = b \\\\\n|\\end{gather}$$'
    )
  })

  it('starts the next cell without leaving brackets when tab-out is off', () => {
    const noTabout = { ...ALL_AIDS, tabout: false }
    const steps = onTab(editor('$$\\begin{pmatrix}f(x|)\\end{pmatrix}$$'), snippets, noTabout)
    expect(steps).not.toBeNull()
    expect(show(apply(editor('$$\\begin{pmatrix}f(x|)\\end{pmatrix}$$'), steps!))).toBe(
      '$$\\begin{pmatrix}f(x & |)\\end{pmatrix}$$'
    )
  })

  it('leaves the two cursors of an environment name with Enter, the arrows or a click', () => {
    const named = (): EditorState => type(editor('$$\n|\n$$'), 'begalign*')
    expect(show(named())).toBe('$$\n\\begin{align*|}\n\n\\end{align*|}\n$$')
    // Enter goes on to the body, as Tab does.
    let state = enter(named())
    expect(show(state)).toBe('$$\n\\begin{align*}\n|\n\\end{align*}\n$$')
    state = type(state, 'x')
    expect(show(state)).toBe('$$\n\\begin{align*}\nx|\n\\end{align*}\n$$')
    // Moving both cursors away, as the down arrow or End does, leaves the main one.
    state = named()
    const moved = state.selection.ranges.map((range) => EditorSelection.cursor(range.head + 1))
    state = state.update({ selection: EditorSelection.create(moved), userEvent: 'select' }).state
    expect(show(state)).toBe('$$\n\\begin{align*}|\n\n\\end{align*}\n$$')
    // Typing and moving within the name keep both.
    state = type(named(), 'X')
    expect(state.selection.ranges).toHaveLength(2)
    const back = state.selection.ranges.map((range) => EditorSelection.cursor(range.head - 1))
    state = state.update({ selection: EditorSelection.create(back), userEvent: 'select' }).state
    expect(show(state)).toBe('$$\n\\begin{align*|X}\n\n\\end{align*|X}\n$$')
  })

  it('leaves one bracket at a time before going to a stop behind them', () => {
    // Snippets that write bracket pairs, as many people's own do.
    const own = compileSnippets([
      ...DEFAULT_SNIPPETS,
      { trigger: '(', replacement: '($0)', options: 'mA' },
      { trigger: '[', replacement: '[$0]', options: 'mA' },
      { trigger: '_', replacement: '_{$0}$1', options: 'mA' }
    ])
    let state = editor('$$\nV|\n$$')
    for (const char of '_[(x/a') {
      const steps = onType(state, char, own)
      state = steps ? apply(state, steps) : state.update(state.replaceSelection(char)).state
    }
    expect(show(state)).toBe('$$\nV_{\\left[ \\left( \\frac{x}{a|} \\right) \\right]}\n$$')
    const next = (): string => {
      state = apply(state, onTab(state, own)!)
      return show(state)
    }
    expect(next()).toBe('$$\nV_{\\left[ \\left( \\frac{x}{a}| \\right) \\right]}\n$$')
    // The stop of _{} waits behind the brackets until Tab has left them.
    expect(next()).toBe('$$\nV_{\\left[ \\left( \\frac{x}{a} \\right)| \\right]}\n$$')
    expect(next()).toBe('$$\nV_{\\left[ \\left( \\frac{x}{a} \\right) \\right]|}\n$$')
    expect(next()).toBe('$$\nV_{\\left[ \\left( \\frac{x}{a} \\right) \\right]}|\n$$')
    // Going on to the next argument is not leaving a bracket too many.
    expect(show(tab(type(editor('$$\n|\n$$'), '//a')))).toBe('$$\n\\frac{a}{|}\n$$')
  })

  it('copies the marks of a quote to new lines, but not a greater-than sign of the formula', () => {
    expect(show(type(editor('> $$\n> |\n> $$'), 'pmat'))).toBe(
      '> $$\n> \\begin{pmatrix}\n> |\n> \\end{pmatrix}\n> $$'
    )
    expect(show(type(editor('$$\nx\n> |\n$$'), 'pmat'))).toBe(
      '$$\nx\n> \\begin{pmatrix}\n|\n\\end{pmatrix}\n$$'
    )
  })

  it('keeps a matrix inside a line on its line', () => {
    let state = type(editor('$|$'), 'pmat')
    expect(show(state)).toBe('$\\begin{pmatrix}|\\end{pmatrix}$')
    state = enter(type(tab(type(state, 'a')), 'b'))
    expect(show(state)).toBe('$\\begin{pmatrix}a & b \\\\ |\\end{pmatrix}$')
  })

  it('writes an identity matrix', () => {
    expect(show(type(editor('$$\n|\n$$'), 'iden2'))).toBe(
      '$$\n\\begin{pmatrix}\n1 & 0 \\\\\n0 & 1\n\\end{pmatrix}|\n$$'
    )
  })
})

describe('LaTeX Suite snippet fields', () => {
  const own = compileSnippets([
    { trigger: '([A-Za-z])(\\d)', replacement: '[[0]]_{[[1]]}', options: 'rmA', excludedMacros: ['pu'] },
    { trigger: 'C', replacement: '\\cancel{ ${VISUAL} }', options: 'mA' }
  ])

  function typeOwn(state: EditorState, text: string): EditorState {
    for (const char of text) {
      const steps = onType(state, char, own)
      state = steps
        ? apply(state, steps)
        : state.update({ ...state.replaceSelection(char), userEvent: 'input.type' }).state
    }
    return state
  }

  it('leave math inside an excluded command as typed', () => {
    expect(typeOwn(editor('$\\pu{3 |}$'), 'x2').doc.toString()).toBe('$\\pu{3 x2}$')
    expect(typeOwn(editor('$|$'), 'x2').doc.toString()).toBe('$x_{2}$')
  })

  it('wrap the selection with a snippet whose replacement has ${VISUAL}, and leave the letter alone otherwise', () => {
    expect(typeOwn(editor('$A=|$'), 'C').doc.toString()).toBe('$A=C$')
    const selected = editor('$a+b$').update({ selection: EditorSelection.range(1, 4) }).state
    expect(typeOwn(selected, 'C').doc.toString()).toBe('$\\cancel{ a+b }$')
  })
})

describe('the other typing aids of LaTeX Suite', () => {
  it('finds the brackets around a sum, integral or fraction', () => {
    const grow = (source: string): string => {
      let out = source
      for (const change of bracketsToEnlarge(source).reverse()) {
        out = out.slice(0, change.from) + change.insert + out.slice(change.to)
      }
      return out
    }
    expect(grow('(\\frac{a}{b})')).toBe('\\left( \\frac{a}{b} \\right)')
    expect(grow('x[\\sum_i (a_i)]')).toBe('x\\left[ \\sum_i (a_i) \\right]')
    expect(grow('\\{ \\int f \\}')).toBe('\\left\\{  \\int f  \\right\\}')
    expect(grow('\\left( \\frac{a}{b} \\right) (\\frac{c}{d})')).toBe(
      '\\left( \\frac{a}{b} \\right) \\left( \\frac{c}{d} \\right)'
    )
    expect(grow('\\big( \\frac{a}{b} \\big)')).toBe('\\big( \\frac{a}{b} \\big)')
    expect(grow('\\sqrt{\\frac{a}{b}} (x)')).toBe('\\sqrt{\\frac{a}{b}} (x)')
    expect(grow('\\bigcup_i (A_i)')).toBe('\\bigcup_i (A_i)')
    // The optional argument of a command is not a bracket.
    expect(grow('\\sqrt[\\frac{1}{2}]{x}')).toBe('\\sqrt[\\frac{1}{2}]{x}')
    // \\left and \\right cannot pair up across cells or rows.
    expect(grow('\\begin{aligned}(\\frac{a}{b} &= c)\\end{aligned}')).toBe(
      '\\begin{aligned}(\\frac{a}{b} &= c)\\end{aligned}'
    )
    expect(grow('(\\frac{a}{b} \\\\ c)')).toBe('(\\frac{a}{b} \\\\ c)')
    // A whole environment inside the brackets is fine.
    expect(grow('(\\begin{matrix} \\frac{1}{2} & 0 \\\\ 0 & 1 \\end{matrix})')).toBe(
      '\\left( \\begin{matrix} \\frac{1}{2} & 0 \\\\ 0 & 1 \\end{matrix} \\right)'
    )
    expect(grow('\\begin{aligned} a &= (\\frac{b}{c}) \\end{aligned}')).toBe(
      '\\begin{aligned} a &= \\left( \\frac{b}{c} \\right) \\end{aligned}'
    )
  })

  it('makes brackets grow when a snippet or a fraction writes a trigger inside them', () => {
    expect(show(type(editor('$(a|)$'), '/'))).toBe('$\\left( \\frac{a}{|} \\right)$')
    expect(show(type(editor('$(|)$'), '//'))).toBe('$\\left( \\frac{|}{} \\right)$')
    const off = { ...ALL_AIDS, autoEnlargeBrackets: false }
    let state = editor('$(a|)$')
    state = apply(state, onType(state, '/', snippets, off)!)
    expect(show(state)).toBe('$(\\frac{a}{|})$')
  })

  it('takes the growing back first on Undo', () => {
    const state = type(editor('$(a|)$'), '/')
    expect(show(state)).toBe('$\\left( \\frac{a}{|} \\right)$')
    let undone = state
    undo({ state: undone, dispatch: (tr) => (undone = tr.state) })
    expect(undone.doc.toString()).toBe('$(\\frac{a}{})$')
  })

  it('leaves the space at the end of a snippet in math on its own line', () => {
    expect(trimSnippetEnd('\\frac{d}{dx} ')).toBe('\\frac{d}{dx}')
    expect(trimSnippetEnd('\\lim_{ $0 } $1')).toBe('\\lim_{ $0 }$1')
    expect(trimSnippetEnd('\\alpha')).toBe('\\alpha')
    // Before a letter, a command keeps the space that ends it.
    expect(trimSnippetEnd('\\oplus ', 'x')).toBe('\\oplus ')
    expect(trimSnippetEnd('\\oplus ', '+')).toBe('\\oplus')
    expect(trimSnippetEnd('\\frac{d}{dx} ', 'y')).toBe('\\frac{d}{dx}')
    expect(show(type(editor('$|x$'), 'o+'))).toBe('$\\oplus |x$')
    expect(show(tab(type(editor('$$\n|\n$$'), 'paxy')))).toBe('$$\n\\frac{ \\partial x }{ \\partial y } |\n$$')
  })

  it('turns fractions, tab-out and matrix keys off as asked', () => {
    const none = { ...ALL_AIDS, autoFraction: false, tabout: false, matrixShortcuts: false }
    expect(onType(editor('$a|$'), '/', snippets, none)).toBeNull()
    expect(onTab(editor('$(a|)$'), snippets, none)).toBeNull()
    expect(onEnter(editor('$$\\begin{pmatrix}a|\\end{pmatrix}$$'), false, none)).toBeNull()
  })
})

describe('chemistry', () => {
  it('leaves the chemistry in \\ce{} alone', () => {
    // A digit stays a count of atoms, and -> stays mhchem's arrow.
    expect(type(editor('$\\ce{|}$'), 'H2 + O2 -> H2O').doc.toString()).toBe('$\\ce{H2 + O2 -> H2O}$')
    expect(type(editor('$\\pu{|}$'), '25 mL').doc.toString()).toBe('$\\pu{25 mL}$')
    // No fraction is made of 1/2 in front of a formula.
    expect(type(editor('$\\ce{|}$'), '1/2 O2').doc.toString()).toBe('$\\ce{1/2 O2}$')
  })

  it('goes on with the math after \\ce{}', () => {
    expect(type(editor('$\\ce{H2O} |$'), 'x2').doc.toString()).toBe('$\\ce{H2O} x_{2}$')
  })

  it('writes \\ce{} with cee', () => {
    expect(type(editor('$|$'), 'cee').doc.toString()).toBe('$\\ce{}$')
    expect(type(editor('Water is |'), 'cee').doc.toString()).toBe('Water is $\\ce{}$')
    expect(type(editor('$|$'), 'pu').doc.toString()).toBe('$\\pu{}$')
  })
})



describe('math in docstrings', () => {
  function doc(text: string, field = false): EditorState {
    return EditorState.create({
      doc: text.replace('|', ''),
      selection: { anchor: text.indexOf('|') },
      extensions: [field ? docMath.of('field') : [python(), docMath.of('python')], tabstopField]
    })
  }

  it('keeps triggers literal in prose, code and non-docstring strings', () => {
    for (const source of [
      'def f():\n    """|"""', 'def f():\n    return "|"', 'value = "$|$"', 'def f():\n    pass\n    "$|$"',
      '# $|$', 'b"$|$"', 'f"$|$"', 'def f():\n    |', '"""$x$ | $y$"""', 'r"""\\$|"""'
    ]) {
      expect(show(type(doc(source), 'mk dm @a sr'))).toBe(source.replace('|', 'mk dm @a sr|'))
    }
  })

  it('supports manual delimiters and escapes inserted commands once in Python', () => {
    expect(show(type(doc('def f():\n    """|"""'), '$@a$'))).toBe('def f():\n    """$\\\\alpha$|"""')
    expect(show(type(doc('class C:\n    r"""$|$"""'), '@a'))).toBe('class C:\n    r"""$\\alpha|$"""')
    expect(show(type(doc('"""$$\n|\n$$"""'), 'xsr'))).toBe('"""$$\nx^{2}|\n$$"""')
    expect(show(type(doc('"""$x|$"""'), '/'))).toBe('"""$\\\\frac{x}{|}$"""')
    expect(show(tab(type(doc('"""$|$"""'), '//')))).toBe('"""$\\\\frac{}{|}$"""')
    expect(show(type(doc('|', true), 'mk dm $@a$ $$xsr$$'))).toBe('mk dm $\\alpha$ $$x^{2}$$|')
  })

  it('enlarges brackets at source offsets after decoding doubled backslashes', () => {
    const state = type(doc('"""$\\\\pi (x|)$"""'), '/')
    expect(show(state)).toBe('"""$\\\\pi \\\\left( \\\\frac{x}{|} \\\\right)$"""')
    expect(show(type(doc('"""$\\\\{x|\\\\}$"""'), '/'))).toBe('"""$\\\\left\\\\{ \\\\frac{x}{|} \\\\right\\\\}$"""')
  })

  it('matches whole Python escapes when one expansion triggers another', () => {
    expect(show(type(doc('"""$|$"""'), '@a34'))).toBe('"""$\\\\alpha_{34}|$"""')
    expect(show(type(doc('"""$|$"""'), '@a,.'))).toBe('"""$\\\\boldsymbol{\\\\alpha}|$"""')
    expect(show(type(doc('"""$|$"""'), 'alphahat'))).toBe('"""$\\\\hat{\\\\alpha}|$"""')
    const custom = compileSnippets([{ trigger: '\\alpha', replacement: '\\beta', options: 'm' }])
    const state = type(doc('"""$|$"""'), '@a')
    expect(show(apply(state, onTab(state, custom)!))).toBe('"""$\\\\beta|$"""')
  })

  it('respects the Python delimiter for primes, matrices and leaving display math', () => {
    const primes = type(doc("'$|$'"), 'tayl').doc.toString()
    expect(primes).toContain("f\\'(x)")
    expect(primes).toContain("f\\'\\'(x)")
    const matrix = type(doc('"$|$"'), 'iden2').doc.toString()
    expect(matrix).toContain('\\\\begin{pmatrix}\\n')
    expect(matrix).not.toContain('\n')
    expect(show(type(doc("r'$|$'"), 'tayl'))).toBe("r'$tayl|$'")
    expect(show(type(doc('r"$|$"'), 'iden2'))).toBe('r"$iden2|$"')
    expect(show(tab(doc('"$$x|$$ end"')))).toBe('"$$x$$| end"')
  })
})
