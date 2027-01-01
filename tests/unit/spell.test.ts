import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { cpp } from '@codemirror/lang-cpp'
import { python } from '@codemirror/lang-python'
import { EditorState } from '@codemirror/state'
import { Dialect, LocalLinter } from 'harper.js'
import { binaryInlined } from 'harper.js/binaryInlined'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { frontMatter } from '../../src/renderer/src/editor/frontMatter'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { wikiLinkSyntax } from '../../src/renderer/src/editor/wikiLinkSyntax'
import { checkTexts, configureHarper } from '../../src/renderer/src/spell/harperCore'
import { codePieces, notePieces } from '../../src/renderer/src/spell/pieces'
import { cjkRuns, codeLikeMasks, findingsOf, looksLikeCode, makePiece, normalizeWords } from '../../src/shared/spell/prose'
import type { ProsePiece, SpellFinding, SpellOptions } from '../../src/shared/spell/prose'
import { harperMessage, ruleName } from '../../src/shared/spell/messages'
import { STEM_WORDS } from '../../src/shared/spell/words'

function noteState(doc: string): EditorState {
  return EditorState.create({
    doc,
    extensions: markdown({ base: markdownLanguage, extensions: [frontMatter, mathSyntax, wikiLinkSyntax, obsidianSyntax] })
  })
}

function codeState(doc: string, language: 'python' | 'cpp'): EditorState {
  return EditorState.create({ doc, extensions: language === 'python' ? python() : cpp() })
}

/** The text each piece gives the checker, without the blanks around it. */
function texts(pieces: ProsePiece[]): string[] {
  return pieces.map((piece) => piece.text.replace(/\s+/g, ' ').trim())
}

describe('what of a note is checked', () => {
  it('reads paragraphs and headings, and leaves out code, math blocks and front matter', () => {
    const doc = [
      '---',
      'title: Speling in front matter',
      '---',
      '# A heading',
      '',
      'A paragraph here.',
      '',
      '```python',
      'x = speling',
      '```',
      '',
      '$$',
      'E = mc^2',
      '$$'
    ].join('\n')
    expect(texts(notePieces(noteState(doc)))).toEqual(['A heading', 'A paragraph here.'])
  })

  it('puts a stand-in word in place of math, code and links, and blanks out marks and addresses', () => {
    const [piece] = notePieces(noteState('Let $x_1$ be **the** value of `foo()` in [the docs](https://exmaple.com/a) and [[Some Noet]].'))
    expect(piece.text.replace(/\s+/g, ' ')).toBe('Let x be the value of x in the docs and x .')
    expect(piece.mode).toBe('prose')
  })

  it('checks a paragraph with Chinese in it for spelling alone, with the Chinese blanked out', () => {
    const [piece] = notePieces(noteState('用 gradient decsent 求解，这是 the cat。'))
    expect(piece.mode).toBe('words')
    expect(cjkRuns(piece.text)).toEqual([])
    expect(piece.text.trim().replace(/\s+/g, ' ')).toBe('gradient decsent the cat')
    // Offsets still match the note's.
    expect(piece.text.length).toBe('用 gradient decsent 求解，这是 the cat。'.length)
  })

  it('reads the words of a callout and a quote without their marks', () => {
    const pieces = notePieces(noteState('> [!note] A title\n> First line\n> second line'))
    expect(texts(pieces)).toEqual(['A title', 'First line second line'])
  })

  it('reads table cells as words', () => {
    const pieces = notePieces(noteState('| Name | Value |\n| --- | --- |\n| speed | $v$ |'))
    expect(texts(pieces)).toEqual(['Name', 'Value', 'speed'])
    expect(pieces.every((piece) => piece.mode === 'words')).toBe(true)
  })

  it('checks only labeled Python and C/C++ fences when comment checking is on', () => {
    const doc = [
      'Paragraph', '',
      '```', '# unknown', '```',
      '```text', '// ignored', '```',
      '```python3', 'b"ignored"', 's = "# ignored"', '"ignored"', '# x = f(badname)', '```',
      '~~~{.Python .numberLines}', 'def f():', '    """Return a value."""', '    return 1 # useful', '~~~',
      '```c', 'int x = 1; /* two words */', '```',
      '```cpp', 'const char *s = "// ignored";', '// open fence'
    ].join('\n')
    const state = noteState(doc)
    expect(texts(notePieces(state, false))).toEqual(['Paragraph'])
    expect(texts(notePieces(state))).toEqual(['Paragraph', 'Return a value.', 'useful', 'two words', 'open fence'])
  })

  it('blanks out names that look like code, acronyms, addresses and tags', () => {
    const text = 'Call fooBar with n_samples, np.array, ODE and #todo at www.exmaple.com or me@exmaple.com, and/or src/main.ts.'
    const masked = codeLikeMasks(text).map((mask) => text.slice(mask.from, mask.to))
    expect(masked).toEqual(['www.exmaple.com', 'me@exmaple.com', 'fooBar', 'n_samples', 'np.array', 'ODE', '#todo', 'src/main.ts'])
    expect(codeLikeMasks('speed in m/s')).toHaveLength(1)
  })
})

describe('what of code is checked', () => {
  it('reads Python comments and docstrings, not strings or code, and knows the names the code uses', () => {
    const doc = [
      '# Compute the moving averge',
      'def moving_average(values, window):',
      '    """Return the averge over each windw."""',
      '    label = "speling in a string"',
      '    "just a strng expression"',
      '    # x = moving_average(values, 3)',
      '    return values'
    ].join('\n')
    const pieces = codePieces(codeState(doc, 'python'), 'python')
    expect(texts(pieces)).toEqual(['Compute the moving averge', 'Return the averge over each windw.'])
    expect(pieces.every((piece) => piece.mode === 'words')).toBe(true)
    expect(pieces[0].known?.has('window')).toBe(true)
    expect(pieces[0].known?.has('moving')).toBe(true)
  })

  it('reads C++ line and block comments, with their marks blanked out', () => {
    const doc = ['// Add two nubmers', 'int add(int a, int b) { return a + b; }', '/* A blok', ' * comment */'].join('\n')
    expect(texts(codePieces(codeState(doc, 'cpp'), 'cpp'))).toEqual(['Add two nubmers', 'A blok comment'])
  })

  it('tells code in a comment from words', () => {
    expect(looksLikeCode('x = np.zeros(3)')).toBe(true)
    expect(looksLikeCode('>>> add(1, 2)')).toBe(true)
    expect(looksLikeCode('return a + b;')).toBe(true)
    expect(looksLikeCode('Compute the moving average')).toBe(false)
    expect(looksLikeCode('TODO: handle the empty case')).toBe(false)
  })

  it('keeps prose around calls and inline code, skipping commented-out statements', () => {
    const python = codeState([
      '# Calculate the averge using np.mean(values)',
      '# and check `badname = 3` here',
      '# result = mean(badname)',
      '# >>> print(badname)'
    ].join('\n'), 'python')
    expect(texts(codePieces(python, 'python'))).toEqual(['Calculate the averge using and check here'])
    const cpp = codeState('/* Use std::abs(f(badname)) for the distnace. */\n// int badname = 0;', 'cpp')
    expect(texts(codePieces(cpp, 'cpp'))).toEqual(['Use for the distnace.'])
  })

  it('skips commented calls with or without a space after the comment marker', () => {
    const code = ['#np.mean(x)', '# np.mean(x)', '#np.meen(mispeld)', '# 用 np.mean(x) 算 averge'].join('\n')
    expect(texts(codePieces(codeState(code, 'python'), 'python'))).toEqual(['averge'])
    expect(texts(notePieces(noteState('```python\n' + code + '\n```')))).toEqual(['averge'])
  })
})

describe("the user's words", () => {
  it('keeps words once each, trimmed, without spaces', () => {
    expect(normalizeWords([' Sylow ', 'Sylow', 'two words', '', 3, 'tikzcd'])).toEqual(['Sylow', 'tikzcd'])
  })
})

// ---------------------------------------------------------------------------
// With Harper itself
// ---------------------------------------------------------------------------

let harper: LocalLinter

beforeAll(async () => {
  harper = new LocalLinter({ binary: binaryInlined, dialect: Dialect.American })
  await configureHarper(harper, { dialect: 'american', words: [...STEM_WORDS], rulesOff: [] })
}, 60_000)

const OPTIONS: SpellOptions = { spelling: true, grammar: true, words: new Set(), rulesOff: new Set() }

async function check(state: EditorState, pieces: ProsePiece[], options: SpellOptions = OPTIONS): Promise<SpellFinding[]> {
  const lints = await checkTexts(
    harper,
    pieces.map((piece) => piece.text)
  )
  return pieces.flatMap((piece, index) => findingsOf(piece, state.doc.sliceString(piece.from, piece.from + piece.text.length), lints[index], options))
}

async function checkNote(doc: string, options?: SpellOptions): Promise<SpellFinding[]> {
  const state = noteState(doc)
  return check(state, notePieces(state), options)
}

describe('the check with Harper', () => {
  it('finds misspelled words with suggestions, and grammar mistakes', async () => {
    const findings = await checkNote('This is an exmaple of a sentence. We has two apples.')
    expect(findings.map((finding) => [finding.kind, finding.text])).toEqual([
      ['spelling', 'exmaple'],
      ['grammar', 'has']
    ])
    expect(findings[0].suggestions).toContain('example')
    expect(findings[1].suggestions).toContain('have')
  })

  it('explains English grammar in the interface language, including rules new to Stemma', async () => {
    const [verb] = await checkNote('We has two apples.')
    expect(harperMessage(verb, 'en')).toBe(verb.message)
    expect(harperMessage(verb, 'zh-CN')).toContain('作主语的代词')
    expect(ruleName(verb.rule, 'zh-CN')).toBe('代词和动词的一致性')
    const [article] = await checkNote('It was a important result.')
    expect(harperMessage(article, 'zh-CN')).toBe('important 以元音音素开头。')
    const other = { ...verb, rule: 'NewRule', category: 'Unknown' }
    expect(harperMessage(other, 'zh-CN')).toBe('建议将 「has」 改为 「have」。')
    expect(harperMessage({ ...other, suggestions: [''] }, 'zh-CN')).toBe('建议删除 「has」。')
    expect(harperMessage({ ...other, suggestions: [] }, 'zh-CN')).toBe('请根据上下文检查 「has」 的用法。')
    expect(harperMessage({ ...other, category: 'Punctuation', suggestions: [] }, 'zh-CN')).toContain('标点')
  })

  it('never marks Chinese, and checks the English in a Chinese paragraph for spelling alone', async () => {
    const doc = [
      '这一节讨论 gradient decsent 的收敛性。我们 has 证明了它。',
      '',
      '中文的段落：理想、商环、同态基本定理。',
      '',
      '日本語のテキストと한국어 텍스트。'
    ].join('\n')
    const findings = await checkNote(doc)
    expect(findings.map((finding) => finding.text)).toEqual(['decsent'])
    for (const finding of findings) expect(cjkRuns(doc.slice(finding.from, finding.to))).toEqual([])
  })

  it('checks complete sentences inside mixed text and keeps Markdown offsets', async () => {
    const doc = '𠮷。我们用 gradient decsent 求解。We has two names for the same place. 结论：It was a important result。'
    const findings = await checkNote(doc)
    expect(findings.map((f) => [f.kind, doc.slice(f.from, f.to)])).toEqual([
      ['spelling', 'decsent'], ['grammar', 'has'], ['grammar', 'a']
    ])
  })

  it('handles trailing phrases and callouts with metadata', async () => {
    const doc = '说明。We has two apples. gradient decsent 方法。We has two apples. “原话”\n\n' +
      '> [!note|custom] Advice\n> We has two apples.\n\n> [!quote|blue] We has two apples.'
    expect((await checkNote(doc)).map((f) => f.text)).toEqual(['has', 'decsent', 'has', 'has'])
  })

  it('leaves direct quotations and bibliography entries alone, resuming at a peer heading', async () => {
    const doc = [
      '原文说“We has two apples.” 「exmaple」 "exmaple" ‘exmaple’',
      '> We has two apples.', '## 参考文献', 'Bohren, colour, exmaple.', '### Books', 'exmaple',
      '## Discussion', 'We has two apples.', 'References\n----------', 'exmaple'
    ].join('\n\n')
    expect((await checkNote(doc)).map((f) => f.text)).toEqual(['has'])
    const essay = readFileSync('sandbox/en/E Reading and writing/29 Writing tools/Essay sample.md', 'utf8')
    expect((await checkNote(essay)).map((f) => f.text)).toEqual(['the the'])
  })

  it('does not read words around Chinese, math or links as one sentence', async () => {
    expect(await checkNote('用 the 方法 the 结果。')).toEqual([])
    expect(await checkNote('See the [drawing](22-drawing.md)\'s tab.')).toEqual([])
  })

  it('leaves math, code, links and names in code alone', async () => {
    const findings = await checkNote(
      'Let $\\frac{\\partial f}{\\partial x}$ be the slope, from `np.gradiant(f)`, as in [the notes](https://exmaple.com/speling) and [[Lecure 3]] with fooBarr.'
    )
    expect(findings).toEqual([])
  })

  it('does not ask for "an" before math', async () => {
    expect(await checkNote('This is a $n$-dimensional space and an $x$ value.')).toEqual([])
  })

  it('knows words of science and code, and takes a capitalized word in a sentence for a name', async () => {
    expect(await checkNote('The enthalpy, eigenspace and stoichiometry of the reaction, by Sylow and Noether, with scipy.')).toEqual(
      []
    )
  })

  it('leaves the words of real course notes alone, in math, physics, chemistry and code', async () => {
    const doc = [
      '# Sturm–Liouville problems',
      '',
      'Lipschitz continuity gives a unique solution by Picard iteration. The adjoint of $L$ is self-adjoint, so the eigenvalues are real.',
      'Adjoint operators on a finite-dimensional space have an ONB of eigenvectors. Thm 3 holds iff the polynomial is monic.',
      'The indicial equation of a regular singular point gives two roots. Linear functionals form the dual space, and these equalities hold pointwise.',
      'WLOG the matrix is in RREF; then det and min are taken entrywise over the antidiagonal and the result is nonvanishing.',
      '',
      'Equipotential surfaces of a monatomic gas; the macrostate has more microstates. Quantons show interference, as de Broglie said.',
      'The Amperian loop is a rectangle, and bremsstrahlung comes from the deuteron in an ohmic resistor.',
      '',
      'Markovnikov addition to the alkene gives a carbocation; the enolate is a nucleophile in the aldol reaction, and VSEPR predicts a trigonal shape.',
      '',
      'Pass kwargs to the dataframe; the ndarray uses linspace and argmax, and stdout gets the result from the HDBSCAN clustering.'
    ].join('\n')
    expect((await checkNote(doc)).map((finding) => finding.text)).toEqual([])
  })

  it('knows every word of its list, at the start of a sentence too', async () => {
    const doc = STEM_WORDS.map((word) => `${word} is here. We read ${word} again.`).join('\n\n')
    expect((await checkNote(doc)).map((finding) => finding.text)).toEqual([])
  }, 120_000)

  it('still marks a slip in a word of science', async () => {
    const findings = await checkNote('Lioville proved it. The adjiont operator has an eigenvaule.')
    expect(findings.map((finding) => finding.text)).toEqual(['Lioville', 'adjiont', 'eigenvaule'])
  })

  it("does not split or otherwise mark a word of the user's dictionary", async () => {
    const options: SpellOptions = { ...OPTIONS, words: new Set(['colback']) }
    expect(await checkNote('The colback option sets the color.', options)).toEqual([])
    expect((await checkNote('The colback option sets the color.')).map((finding) => finding.text)).toEqual(['colback'])
  })

  it('still corrects a name it knows with accents', async () => {
    const findings = await checkNote('We solve the Schrodinger equation.')
    expect(findings.map((finding) => finding.suggestions[0])).toEqual(['Schrödinger'])
  })

  it("leaves out the user's words and the rules turned off", async () => {
    const options: SpellOptions = { ...OPTIONS, words: new Set(['exmaple']), rulesOff: new Set(['PronounVerbAgreement']) }
    expect(await checkNote('This is an exmaple. We has two apples.', options)).toEqual([])
  })

  it('checks only spelling or only grammar when the other is off', async () => {
    const doc = 'This is an exmaple. We has two apples.'
    expect((await checkNote(doc, { ...OPTIONS, grammar: false })).map((finding) => finding.text)).toEqual(['exmaple'])
    expect((await checkNote(doc, { ...OPTIONS, spelling: false })).map((finding) => finding.text)).toEqual(['has'])
  })

  it('keeps offsets right after characters outside the basic plane', async () => {
    const doc = '😀 The speling is bad.'
    const findings = await checkNote(doc)
    expect(findings.map((finding) => doc.slice(finding.from, finding.to))).toEqual(['speling'])
  })

  it('keeps names local to each fence and spelling offsets in the original document', async () => {
    const doc = [
      'The averge is low.', '',
      '```py title="demo.py"', '# We has an averge.', 'averge = "speling"', '```', '',
      '> 1. ~~~PYTHON', '>    # 😀 中文 speling', '>    # Find the averge using np.mean(valuez)', '>    ~~~', '',
      '```c++', 'int valuez; // The valuez are here.', '/* Find the', ' * distnace. */', '```'
    ].join('\n')
    const findings = await checkNote(doc)
    expect(findings.map(({ kind, from, to }) => [kind, doc.slice(from, to), from])).toEqual([
      ['spelling', 'averge', doc.indexOf('averge')],
      ['spelling', 'speling', doc.lastIndexOf('speling')],
      ['spelling', 'averge', doc.lastIndexOf('averge')],
      ['spelling', 'distnace', doc.indexOf('distnace')]
    ])
  })

  it('suggests the correction in the exercise without changing the call next to it', async () => {
    const doc = '```python\n# Calculate the avergae using mean(values)\n```'
    const findings = await checkNote(doc)
    expect(findings.map(({ text, suggestions }) => [text, suggestions[0]])).toEqual([['avergae', 'average']])
    expect(await checkNote(doc, { ...OPTIONS, words: new Set(['avergae']) })).toEqual([])
  })

  it('checks the spelling of comments, not the names the code uses', async () => {
    const doc = ['# Compute the moving averge of the valuez', 'def averge_of(valuez):', '    return sum(valuez) / len(valuez)'].join('\n')
    const state = codeState(doc, 'python')
    const pieces = codePieces(state, 'python')
    const findings = await check(state, pieces, { ...OPTIONS, grammar: false })
    expect(findings.map((finding) => finding.text)).toEqual([])
    const typo = codeState('# Retrun the resutl\nx = 1', 'python')
    const typoPieces = codePieces(typo, 'python')
    expect((await check(typo, typoPieces)).map((finding) => finding.text)).toEqual([
      'Retrun',
      'resutl'
    ])
  })

  it('reads the checked text, not the note, for a piece made by hand', async () => {
    const text = 'One mistaek.'
    const piece = makePiece(text, 10, [], 'prose')
    const [lints] = await checkTexts(harper, [piece.text])
    expect(findingsOf(piece, text, lints, OPTIONS).map((finding) => [finding.from, finding.to])).toEqual([[14, 21]])
  })
})

describe("the sandbox's samples", () => {
  const samples = [
    ['zh-CN', 'sandbox/zh-CN/B 数学与绘图/15 核对推导/英文拼写和语法样例.md', 'sandbox/zh-CN/B 数学与绘图/15 核对推导/spelling_sample.py'],
    ['en', 'sandbox/en/B Math and plots/15 Checking working/Spelling and grammar sample.md', 'sandbox/en/B Math and plots/15 Checking working/spelling_sample.py']
  ] as const

  for (const [language, note, code] of samples) {
    it(`marks what the ${language} guide says, and nothing else`, async () => {
      const findings = await checkNote(readFileSync(note, 'utf8'))
      expect(findings.map((finding) => [finding.kind, finding.text])).toEqual([
        ['spelling', 'experment'],
        ['grammar', 'has'],
        ['grammar', 'a'],
        ['spelling', 'decsent'],
        ['spelling', 'adjiont'],
        ['spelling', 'speling']
      ])
      const state = codeState(readFileSync(code, 'utf8'), 'python')
      const pieces = codePieces(state, 'python')
      const inCode = await check(state, pieces, { ...OPTIONS, grammar: false })
      expect(inCode.map((finding) => finding.text)).toEqual(['windw', 'lastt'])
    })
  }
})
