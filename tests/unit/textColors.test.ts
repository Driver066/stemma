import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it, vi } from 'vitest'
import { applyFormatById, clearFormatting, hasTextColor, removeTextColor, selectedTextColor } from '../../src/renderer/src/editor/formatting'
import { linkable, linkAddress, linkLabel, pastedAddress } from '../../src/renderer/src/editor/pasteLink'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { wikiLinkSyntax } from '../../src/renderer/src/editor/wikiLinkSyntax'
import { renderNote } from '../../src/renderer/src/print/renderNote'
import { inlineHtmlStyle } from '../../src/shared/inlineHtml'
import { noteToTex } from '../../src/shared/texExport'
import { DEFAULT_TEX_PROFILES } from '../../src/shared/texProfiles'
import { TEXT_COLORS, textColorCss, textColorOf } from '../../src/shared/textColors'

/** An editor on `text`, in which `[...]` marks the selection, or `⟦...⟧` where the text has brackets. */
function editor(text: string): EditorState {
  const marks = text.includes('⟦') ? ['⟦', '⟧'] : ['[', ']']
  const open = text.indexOf(marks[0])
  const close = text.indexOf(marks[1])
  const doc = text.slice(0, open) + text.slice(open + 1, close) + text.slice(close + 1)
  return EditorState.create({ doc, selection: EditorSelection.single(open, close - 1), extensions: [markdown({ base: markdownLanguage, extensions: [wikiLinkSyntax, mathSyntax, obsidianSyntax] })] })
}

function shown(state: EditorState): string {
  const { from, to } = state.selection.main
  const doc = state.doc.toString()
  return `${doc.slice(0, from)}[${doc.slice(from, to)}]${doc.slice(to)}`
}

const color = (text: string, id: string): string => {
  const state = editor(text)
  const spec = applyFormatById(state, `md.color.${id}`, 'markdown')
  if (!spec) throw new Error('Nothing to do')
  return shown(state.update(spec).state)
}

const red = '<span style="color: var(--color-red)">'
const blue = '<span style="color: var(--color-blue)">'

describe('the colors of the palette', () => {
  it('are kept by the HTML a note may hold', () => {
    for (const { id } of TEXT_COLORS) {
      expect(inlineHtmlStyle('span', ` style="color: var(--color-${id})"`)).toBe(`color: var(--color-${id})`)
    }
  })

  it('have a light and a dark shade, the light one for printing', () => {
    const css = textColorCss()
    expect(css).toContain('--color-red: #d0312d;')
    expect(css).toContain(":root[data-theme='dark']:not(.print-page) {")
    expect(textColorOf('var(--color-blue)')?.light).toBe('#1565c0')
    expect(textColorOf('var(--color-nope)')).toBeNull()
  })
})

describe('giving text a color', () => {
  it('wraps the selection, and changes or takes away a color already there', () => {
    expect(color('one [two] three', 'red')).toBe(`one ${red}[two]</span> three`)
    expect(color(`one ${red}[two]</span> three`, 'blue')).toBe(`one ${blue}[two]</span> three`)
    expect(color(`one ${red}[two]</span> three`, 'red')).toBe('one [two] three')
    expect(color(`one ${red}[two]</span> three`, 'none')).toBe('one [two] three')
    expect(color(`one [${red}two</span>] three`, 'none')).toBe('one [two] three')
  })

  it('takes the colors inside the selection away before giving it one, other spans kept', () => {
    expect(color(`[a ${blue}b</span> <span style="background: yellow">c</span>]`, 'red')).toBe(
      `${red}[a b <span style="background: yellow">c</span>]</span>`
    )
  })

  it('cuts a longer color span around a part of it that is selected', () => {
    expect(color(`${red}one [two] three</span>`, 'none')).toBe(`${red}one </span>[two]${red} three</span>`)
    expect(color(`${red}one [two] three</span>`, 'blue')).toBe(`${red}one </span>${blue}[two]</span>${red} three</span>`)
    expect(color(`${red}one [two] three</span>`, 'red')).toBe(`${red}one </span>[two]${red} three</span>`)
    expect(color(`${red}[one] two</span>`, 'none')).toBe(`[one]${red} two</span>`)
  })

  it('cuts a color span that starts or ends inside the selection', () => {
    expect(color(`${red}a[bc</span> de]f`, 'blue')).toBe(`${red}a</span>${blue}[bc def]</span>`.replace('def]', 'de]') + 'f')
    expect(color(`${red}a[bc</span> de]f`, 'none')).toBe(`${red}a</span>[bc de]f`)
    expect(color(`a[b ${red}cd]e</span>`, 'none')).toBe(`a[b cd]${red}e</span>`)
    expect(color(`a[b ${red}cd]e</span>`, 'blue')).toBe(`a${blue}[b cd]</span>${red}e</span>`)
    expect(color(`[${red}abc]</span> d`, 'none')).toBe('[abc] d')
    expect(color(`${red}a[bc</span>\nde]f`, 'none')).toBe(`${red}a</span>[bc\nde]f`)
  })

  it('takes the color of a whole span away from a cursor in it, on its tags or at its edge', () => {
    const at = (doc: string, offset: number): EditorState =>
      EditorState.create({ doc, selection: EditorSelection.cursor(offset), extensions: [markdown({ base: markdownLanguage })] })
    const doc = `one ${red}two</span> three`
    for (const offset of [4, 6, doc.indexOf('two') + 1, doc.indexOf('</span>'), doc.indexOf(' three')]) {
      const state = at(doc, offset)
      expect(hasTextColor(state)).toBe(true)
      expect(state.update(removeTextColor(state)).state.doc.toString()).toBe('one two three')
    }
    const outside = at(doc, 1)
    expect(hasTextColor(outside)).toBe(false)
    expect(outside.update(removeTextColor(outside)).state.doc.toString()).toBe(doc)
  })

  it('knows when a selection touches colored text', () => {
    expect(hasTextColor(editor(`[one] ${red}two</span>`))).toBe(false)
    expect(hasTextColor(editor(`[one ${red}t]wo</span>`))).toBe(true)
    expect(hasTextColor(editor(`[one\n${red}two</span>]`))).toBe(true)
  })

  it('clears colors along with the other styles', () => {
    const state = editor(`[**one** ${red}two</span>]`)
    expect(shown(state.update(clearFormatting(state)!).state)).toBe('[one two]')
    const part = editor(`${red}one [two] three</span>`)
    expect(shown(part.update(clearFormatting(part)!).state)).toBe(`${red}one </span>[two]${red} three</span>`)
  })

  it('reopens nested colors in order around a partly cleared selection', () => {
    const bg = '<span style="background-color: yellow">'
    const state = editor(`${red}one ${bg}two [three] four</span> five</span>`)
    expect(shown(state.update(clearFormatting(state)!).state)).toBe(
      `${red}one ${bg}two </span></span>[three]${red}${bg} four</span> five</span>`
    )
  })

  it('colors several selections in one span, each once', () => {
    const doc = `${red}abcdef</span>`
    const at = doc.indexOf('abcdef')
    const state = EditorState.create({
      doc,
      selection: EditorSelection.create([EditorSelection.range(at, at + 1), EditorSelection.range(at + 5, at + 6)]),
      extensions: [EditorState.allowMultipleSelections.of(true)]
    })
    const next = state.update(applyFormatById(state, 'md.color.blue', 'markdown')!).state
    expect(next.doc.toString()).toBe(`${blue}a</span>${red}bcde</span>${blue}f</span>`)
    expect(next.selection.ranges.map((range) => next.sliceDoc(range.from, range.to))).toEqual(['a', 'f'])
  })

  it('changes a span once for all the cursors in it', () => {
    const doc = `${red}abcdef</span> x`
    const at = doc.indexOf('abcdef')
    const state = EditorState.create({
      doc,
      selection: EditorSelection.create([EditorSelection.cursor(at + 1), EditorSelection.cursor(at + 5)]),
      extensions: [EditorState.allowMultipleSelections.of(true)]
    })
    const next = state.update(applyFormatById(state, 'md.color.blue', 'markdown')!).state
    expect(next.doc.toString()).toBe(`${blue}abcdef</span> x`)
    expect(next.selection.ranges.map((range) => next.sliceDoc(range.from - 1, range.from))).toEqual(['a', 'e'])
  })

  it('leaves code alone when the selection or cursor is in it', () => {
    expect(color('```py\n[x = 1]\n```', 'red')).toBe('```py\n[x = 1]\n```')
    expect(color('a `[co]de` b', 'red')).toBe('a `[co]de` b')
    expect(color('| a | b |\n| - | - |\n| [c] | d |', 'red')).toBe(`| a | b |\n| - | - |\n| ${red}[c]</span> | d |`)
    expect(color('[| a | b |]\n| - | - |\n| c | d |', 'red')).toBe('[| a | b |]\n| - | - |\n| c | d |')
    expect(color('| [a \\| b] |\n| - |\n| c |', 'red')).toBe(`| ${red}[a \\| b]</span> |\n| - |\n| c |`)
  })

  it('leaves link definitions alone and footnote labels outside', () => {
    expect(color('⟦See [docs][a]\n\n[a]: https://example.com⟧', 'red')).toBe(`[${red}See [docs][a]</span>]\n\n[a]: https://example.com`)
    expect(color('⟦one\n[^1]: note⟧', 'red')).toBe(`[${red}one</span>\n[^1]: ${red}note</span>]`)
  })

  it('parses a long note through the selection before coloring it', () => {
    const doc = 'Some text, and then some more of it.\n\n'.repeat(4000) + '```py\nx = 1\n```\n\n$$\ny\n$$'
    const state = EditorState.create({
      doc,
      selection: EditorSelection.single(0, doc.length),
      extensions: [markdown({ base: markdownLanguage, extensions: [mathSyntax] })]
    })
    // Start with an incomplete tree. Let the command finish parsing even on
    // runners where the 500 ms CodeMirror budget would otherwise expire.
    expect(syntaxTree(state).length).toBeLessThan(doc.length)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const spec = applyFormatById(state, 'md.color.red', 'markdown')
      const text = state.update(spec!).state.doc.toString()
      expect(text.endsWith('```py\nx = 1\n```\n\n$$\ny\n$$')).toBe(true)
      expect(text.startsWith(`${red}Some text, and then some more of it.</span>`)).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('never cuts into a link address', () => {
    expect(color('[⟦docs⟧](https://example.com)', 'red')).toBe(`[${red}[docs]</span>](https://example.com)`)
    expect(color('[docs](⟦https://example.com⟧)', 'red')).toBe('[docs]([https://example.com])')
    expect(color('⟦[docs](https://exa⟧mple.com)', 'red')).toBe('[[docs](https://exa]mple.com)')
    expect(color('⟦a [docs](https://example.com) b⟧', 'red')).toBe(`${red}[a [docs](https://example.com) b]</span>`)
    expect(color('see ⟦https://example.com⟧ now', 'red')).toBe('see [https://example.com] now')
    expect(color('see [[No⟦te|alias]]⟧ now', 'red')).toBe('see [[No[te|alias]]] now')
    expect(color('⟦one\ntwo [docs](https://exa⟧mple.com)', 'red')).toBe(`[${red}one</span>\n${red}two</span>] [docs](https://example.com)`)
  })

  it('leaves span tags in a code span with backticks in it alone', () => {
    const code = 'Use ``a`<span style="color: red">x</span>`` here'
    expect(color(`⟦${code}⟧`, 'none')).toBe(`[${code}]`)
  })

  it('keeps the closing marks of a heading in a list item outside the span', () => {
    expect(color('⟦- # Heading #⟧', 'red')).toBe(`- # ${red}[Heading]</span> #`)
  })

  it('leaves span tags in math with an escaped dollar alone', () => {
    const math = 'Before $a+\\$<span style="color: red">x</span>$ after'
    expect(color(`⟦${math}⟧`, 'none')).toBe(`[${math}]`)
  })

  it('keeps nested list and quote marks outside the span', () => {
    expect(color('⟦- > quoted⟧', 'red')).toBe(`- > ${red}[quoted]</span>`)
    expect(color('⟦> - item\n- > quoted⟧', 'red')).toBe(`> - [${red}item</span>\n- > ${red}quoted</span>]`)
  })

  it('keeps block identifiers outside the span', () => {
    expect(color('[Some text ^abc-1]', 'red')).toBe(`${red}[Some text]</span> ^abc-1`)
    expect(color('[one ^a1\ntwo ^b2]', 'red')).toBe(`[${red}one</span> ^a1\n${red}two</span>] ^b2`)
  })

  it('keeps inline code over a line break whole', () => {
    expect(color('[a `b\nc` d]', 'red')).toBe(`[${red}a</span> \`b\nc\` ${red}d</span>]`)
    expect(color('[one\ntwo `x\ny`]', 'red')).toBe(`[${red}one</span>\n${red}two</span>] \`x\ny\``)
  })

  it('leaves code and math blocks in a longer selection alone', () => {
    const state = editor('[one\n```py\nx = 1\n```\n$$\nx\n$$\ntwo]')
    ensureSyntaxTree(state, state.doc.length, 5000)
    const next = state.update(applyFormatById(state, 'md.color.red', 'markdown')!).state
    expect(next.doc.toString()).toBe(`${red}one</span>\n\`\`\`py\nx = 1\n\`\`\`\n$$\nx\n$$\n${red}two</span>`)
  })

  it('keeps page breaks intact when coloring surrounding prose or selecting part of the mark', () => {
    const breaks = '\\pagebreak\n<div style="page-break-after: always;"></div>\n\\newpage'
    expect(color(`[one\n${breaks}\ntwo]`, 'red')).toBe(`[${red}one</span>\n${breaks}\n${red}two</span>]`)
    const state = editor('<div style="page-break-after: [always];"></div>')
    const spec = applyFormatById(state, 'md.background.blue', 'markdown')
    expect(state.update(spec ?? {}).state.doc.toString()).toBe(state.doc.toString())
  })

  it('leaves the line under a heading alone', () => {
    expect(color('[Title\n===\ntext]', 'red')).toBe(`[${red}Title</span>\n===\n${red}text</span>]`)
  })

  it('leaves span tags written out in inline code alone', () => {
    expect(color('⟦Use `<span style="color: red">x</span>` here⟧', 'none')).toBe('[Use `<span style="color: red">x</span>` here]')
    expect(color('⟦Use `<span style="color: red">x</span>` here⟧', 'blue')).toBe(`${blue}[Use \`<span style="color: red">x</span>\` here]</span>`)
  })

  it('keeps heading and list marks of one line outside the span', () => {
    expect(color('[# Heading]', 'red')).toBe(`# ${red}[Heading]</span>`)
    expect(color('[- item]', 'red')).toBe(`- ${red}[item]</span>`)
    expect(color('[# Heading #]', 'red')).toBe(`# ${red}[Heading]</span> #`)
    expect(color('[first  \nsec\\\nthird]', 'red')).toBe(`[${red}first</span>  \n${red}sec</span>\\\n${red}third</span>]`)
    expect(color('[## One ##\ntwo]', 'red')).toBe(`## [${red}One</span> ##\n${red}two</span>]`)
  })

  it('keeps the marker of a callout outside the span', () => {
    expect(color('⟦> [!note]- Title\n> body⟧', 'red')).toBe(`> [!note]- [${red}Title</span>\n> ${red}body</span>]`)
  })

  it('gives each line of a longer selection its own span', () => {
    expect(color('- [one\n- two\n\nthr]ee', 'red')).toBe(`- [${red}one</span>\n- ${red}two</span>\n\n${red}thr</span>]ee`)
    expect(color(`[- ${red}one</span>\n- ${red}two</span>]`, 'red')).toBe('- [one\n- two]')
    expect(color(`[> ${red}one</span>\n> two]`, 'none')).toBe('> [one\n> two]')
  })

  it('changes the color span the cursor is in, or starts an empty one', () => {
    expect(color(`x ${red}ab[]c</span> y`, 'blue')).toBe(`x ${blue}ab[]c</span> y`)
    expect(color(`x ${red}ab[]c</span> y`, 'none')).toBe('x ab[]c y')
    expect(color('x []y', 'green')).toBe('x <span style="color: var(--color-green)">[]</span>y')
    expect(color('x []y', 'none')).toBe('x []y')
  })

  it('tells the menu which color the selection has', () => {
    expect(selectedTextColor(editor(`${red}a[b]c</span>`))).toBe('red')
    expect(selectedTextColor(editor('a[b]c'))).toBeNull()
  })

  it('preserves a nested background on both sides of a partial foreground change', () => {
    const bg = '<span style="background-color: var(--background-green)">'
    expect(color(`${red}${bg}a[b]c</span></span>`, 'none')).toBe(
      `${red}${bg}a</span></span>${bg}[b]</span>${red}${bg}c</span></span>`
    )
  })

  it('uses the light palette for backgrounds in LaTeX', () => {
    const tex = noteToTex('A <span style="background-color: var(--background-blue)">note</span>.', {
      ...DEFAULT_TEX_PROFILES[0], standalone: true
    }, { notePath: 'a.md', files: [], calloutTitle: (kind) => kind })
    expect(tex).toContain('\\usepackage{xcolor}')
    expect(tex).toMatch(/\\colorbox\[HTML\]\{[A-F0-9]{6}\}\{note\}/)
  })

  it('prints and exports to LaTeX in the light shade', () => {
    const html = renderNote(`A ${red}warning</span>.`, {
      notePath: 'a.md',
      files: [],
      calloutLook: () => ({ color: 'blue', icon: '' }),
      calloutTitle: (kind) => kind
    })
    expect(html).toContain('<span style="color: var(--color-red)">warning</span>')
    const profile = { ...DEFAULT_TEX_PROFILES[0], standalone: true }
    const tex = noteToTex(`A ${red}warning</span> and <span style="color: #0a0">ok</span>.`, profile, {
      notePath: 'a.md',
      files: [],
      calloutTitle: (kind) => kind
    })
    expect(tex).toContain('A \\textcolor[HTML]{D0312D}{warning} and \\textcolor[HTML]{00AA00}{ok}.')
    expect(tex).toContain('\\usepackage{xcolor}')
  })
})

describe('pasting a web address', () => {
  it('knows an address alone from other text', () => {
    expect(pastedAddress(' https://example.com/a?b=1 ')).toBe('https://example.com/a?b=1')
    expect(pastedAddress('mailto:me@example.com')).toBe('mailto:me@example.com')
    expect(pastedAddress('see https://example.com')).toBeNull()
    expect(pastedAddress('example.com')).toBeNull()
    expect(pastedAddress('https://')).toBeNull()
  })

  it('makes a link only of plain text, not of text with a link or code in it', () => {
    const can = (text: string): boolean => {
      const state = editor(text)
      ensureSyntaxTree(state, state.doc.length, 5000)
      return linkable(state, state.selection.main)
    }
    expect(can('see [the docs] now')).toBe(true)
    expect(can('<div style="page-break-before: [always];"></div>')).toBe(false)
    expect(can('⟦see [docs](https://old.example) now⟧')).toBe(false)
    expect(can('⟦a `code` b⟧')).toBe(false)
    expect(can('⟦a ![[pic.png]] b⟧')).toBe(false)
  })

  it('parses a long note through the selection before deciding', () => {
    const doc = 'Some text, and then some more of it.\n\n'.repeat(4000) + '```py\nx = 1\n```'
    const at = doc.indexOf('x = 1')
    const state = EditorState.create({ doc, selection: EditorSelection.single(at, at + 5), extensions: [markdown({ base: markdownLanguage })] })
    expect(linkable(state, state.selection.main)).toBe(false)
  })

  it('escapes what would end the label early', () => {
    expect(linkLabel('a]b')).toBe('a\\]b')
    expect(linkLabel('[a] b [c')).toBe('[a] b \\[c')
    expect(linkLabel('a\\')).toBe('a\\\\')
    expect(linkLabel('a\\]')).toBe('a\\]')
  })

  it('escapes what would end the link early', () => {
    expect(linkAddress('https://en.wikipedia.org/wiki/Function_(mathematics)')).toBe('https://en.wikipedia.org/wiki/Function_%28mathematics%29')
    expect(linkAddress('https://a.org/x y<z>')).toBe('https://a.org/x%20y%3Cz%3E')
  })
})
