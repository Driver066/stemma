import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadSnippets, parseVariables } from '../../src/main/snippetRuntime'
import { openSnippetStore, readImport } from '../../src/main/userSnippets'
import { builtInsBeside, toDefinitions } from '../../src/renderer/src/editor/snippets/userDefinitions'
import { compileSnippets, findSnippet, findVisualSnippet } from '../../src/renderer/src/editor/snippets/snippet'
import { DEFAULT_SNIPPETS } from '../../src/renderer/src/editor/snippets/defaults'
import { EditorState } from '@codemirror/state'

const LATEX_SUITE = String.raw`[
    // Math mode
    {trigger: "mk", replacement: "$$0$", options: "tA"},
    {trigger: "dm", replacement: "$$\n$0\n$$", options: "tAw"},

    /* Greek */
    {trigger: "@a", replacement: "\\alpha", options: "mA"},
    {trigger: /([A-Za-z])(\d)/, replacement: "[[0]]_{[[1]]}", options: "rmA", priority: -1},
    {trigger: "\\\\(${'${GREEK}'}),\\.", replacement: "\\boldsymbol{\\[[0]]}", options: "rmA"},
    {trigger: /iden(\d)/, replacement: (match) => {
        const n = match[1];
        let arr = [];
        for (let j = 0; j < n; j++) {
            arr[j] = [];
            for (let i = 0; i < n; i++) arr[j][i] = (i === j) ? 1 : 0;
        }
        let output = arr.map(el => el.join(" & ")).join(" \\\\\n");
        return "\\begin{pmatrix}\n" + output + "\n\\end{pmatrix}";
    }, options: "mA", description: "N x N identity matrix"},
    {trigger: "U", replacement: (sel) => ("\\underbrace{" + sel + "}_{ $0 }"), options: "mv"},
    {trigger: "date", replacement: () => "no date", options: "t"},
]`

describe('loadSnippets', () => {
  it('reads LaTeX Suite snippets, comments, regular expressions and functions included', () => {
    const runtime = loadSnippets(LATEX_SUITE)
    expect(runtime.problems).toEqual([])
    expect(runtime.snippets).toHaveLength(8)
    expect(runtime.snippets[0]).toEqual({ trigger: 'mk', replacement: '$$0$', options: 'tA' })
    expect(runtime.snippets[3]).toEqual({
      trigger: { source: '([A-Za-z])(\\d)', flags: '' },
      replacement: '[[0]]_{[[1]]}',
      options: 'rmA',
      priority: -1
    })
    expect(runtime.snippets[4].trigger).toBe('\\\\(${GREEK}),\\.')
    expect(runtime.snippets[5].replacement).toEqual({ fn: 0 })
    expect(runtime.snippets[5].description).toBe('N x N identity matrix')
  })

  it('runs replacement functions with a match or a selection', () => {
    const runtime = loadSnippets(LATEX_SUITE)
    expect(runtime.call(0, { kind: 'match', groups: ['iden2', '2'], index: 0, input: 'iden2' })).toBe(
      '\\begin{pmatrix}\n1 & 0 \\\\\n0 & 1\n\\end{pmatrix}'
    )
    expect(runtime.call(1, { kind: 'visual', selection: 'a+b' })).toBe('\\underbrace{a+b}_{ $0 }')
    expect(runtime.call(2, { kind: 'match', groups: ['date'], index: 0, input: 'date' })).toBe('no date')
    // A function that does not exist, or that fails, gives null.
    expect(runtime.call(9, { kind: 'match', groups: [], index: 0, input: '' })).toBeNull()
  })

  it('accepts a snippets file with export default and a trailing semicolon', () => {
    const runtime = loadSnippets('export default [{trigger: "a", replacement: "b", options: "mA"}];\n')
    expect(runtime.snippets).toHaveLength(1)
  })

  it('reads a module as LaTeX Suite writes it, without running the code after the list', () => {
    const runtime = loadSnippets(
      [
        'const big = (x) => "\\\\big" + x',
        'export default [',
        '  {trigger: "bb", replacement: () => big("("), options: "mA"},',
        ']',
        '',
        'function addRawConcealMaps() {',
        '  const ls = require("latex-suite")',
        '  ls.addRawConcealMaps({})',
        '}',
        'addRawConcealMaps()',
        'while (true) {}'
      ].join('\n')
    )
    expect(runtime.problems).toEqual([])
    expect(runtime.call(0, { kind: 'match', groups: ['bb'], index: 0, input: 'bb' })).toBe('\\big(')
  })

  it('reports the line of a syntax error', () => {
    const runtime = loadSnippets('[\n  {trigger: "a", replacement: "b", options: "mA"},\n  {trigger: "c" replacement: "d"},\n]')
    expect(runtime.snippets).toEqual([])
    expect(runtime.problems).toHaveLength(1)
    expect(runtime.problems[0]).toMatchObject({ kind: 'syntax', line: 3 })
  })

  it('reports entries it cannot use and keeps the rest', () => {
    const runtime = loadSnippets('[1, {replacement: "x"}, {trigger: "a", replacement: 3}, {trigger: "b", replacement: "c", options: 2}, {trigger: "ok", replacement: "fine"}]')
    expect(runtime.problems).toEqual([
      { kind: 'entry', index: 0, field: 'entry' },
      { kind: 'entry', index: 1, field: 'trigger' },
      { kind: 'entry', index: 2, field: 'replacement' },
      { kind: 'entry', index: 3, field: 'options' }
    ])
    expect(runtime.snippets).toEqual([{ trigger: 'ok', replacement: 'fine', options: '' }])
  })

  it('says when the text is not a list, and stops an endless loop', () => {
    expect(loadSnippets('{trigger: "a"}').problems).toEqual([{ kind: 'notArray' }])
    expect(loadSnippets('"just text"').problems).toEqual([{ kind: 'notArray' }])
    expect(loadSnippets('(() => { while (true) {} })()').problems).toEqual([{ kind: 'timeout' }])
  })

  it('reads what the code throws under the time limit, so that a trap in it cannot hang the app', () => {
    // A getter on the thrown object that never returns.
    expect(loadSnippets('(() => { throw { get name() { while (true) {} } } })()').problems).toEqual([{ kind: 'timeout' }])
    // A getter on an entry of the list that throws.
    const trap = loadSnippets('[{ get trigger() { throw { get message() { while (true) {} } } } }]')
    expect(trap.problems).toEqual([{ kind: 'timeout' }])
    // A thrown value that is not an error is told as text.
    expect(loadSnippets('(() => { throw "nope" })()').problems).toEqual([
      { kind: 'syntax', line: null, detail: 'Error: nope' }
    ])
    // A function that throws such an object fails, and the app goes on.
    const runtime = loadSnippets('[{trigger: /x/, replacement: () => { throw { get message() { while (true) {} } } }, options: "mA"}]')
    expect(runtime.call(0, { kind: 'match', groups: ['x'], index: 0, input: 'x' })).toBeNull()
    // The variables are read the same way.
    expect(parseVariables('export default (() => { throw { get name() { while (true) {} } } })()').problem?.kind).toBe('variables')
  })

  it('keeps the code away from the app: no require, no process, no eval', () => {
    // require stands in for LaTeX Suite modules and gives nothing that works.
    const required = loadSnippets(
      '[{trigger: "x", replacement: () => typeof require("fs").readFileSync("/etc/hostname", "utf8"), options: "mA"}]'
    )
    expect(required.call(0, { kind: 'match', groups: ['x'], index: 0, input: 'x' })).toBe('undefined')
    for (const probe of ['process', 'eval("1")', 'Function("return 1")()']) {
      const runtime = loadSnippets(`[{trigger: "x", replacement: () => String(${probe}), options: "mA"}]`)
      expect(runtime.problems).toEqual([])
      expect(runtime.call(0, { kind: 'match', groups: ['x'], index: 0, input: 'x' })).toBeNull()
    }
    const escape = loadSnippets(
      '[{trigger: "x", replacement: (m) => String(m.constructor.constructor("return typeof process")()), options: "mA"}]'
    )
    expect(escape.call(0, { kind: 'match', groups: ['x'], index: 0, input: 'x' })).toBeNull()
  })

  it('is empty for empty text', () => {
    expect(loadSnippets('  \n')).toMatchObject({ snippets: [], problems: [] })
  })
})

describe('parseVariables', () => {
  it('reads LaTeX Suite variables without the ${ }', () => {
    expect(parseVariables('{"${GREEK}": "alpha|beta", "${MINE}": "foo"}')).toEqual({
      variables: { GREEK: 'alpha|beta', MINE: 'foo' },
      problem: null
    })
    expect(parseVariables('').problem).toBeNull()
    expect(parseVariables('{"a": 1}').problem?.kind).toBe('variables')
    expect(parseVariables('[1]').problem?.kind).toBe('variables')
    expect(parseVariables('{').problem?.kind).toBe('variables')
  })

  it('reads variables written as a module, as LaTeX Suite keeps them', () => {
    const text = 'export default {\n\t"${GREEK}": "(?:alpha|beta)",\n    "${ACCENT}": "(?:dot|hat)",\n}\n'
    expect(parseVariables(text)).toEqual({
      variables: { GREEK: '(?:alpha|beta)', ACCENT: '(?:dot|hat)' },
      problem: null
    })
  })
})

describe('user snippets in the editor', () => {
  const runtime = loadSnippets(LATEX_SUITE)
  const { definitions, broken } = toDefinitions(runtime.snippets, runtime.call)

  it('expand like the ones that come with the app, functions included', () => {
    expect(broken).toEqual([])
    const snippets = compileSnippets(definitions)
    const state = EditorState.create({ doc: '' })
    const find = (before: string) =>
      findSnippet(snippets, { before, after: '', mode: 'inline', auto: true, context: { state, pos: 0 } })
    expect(find('x2')?.template).toBe('x_{2}')
    expect(find('\\alpha,.')?.template).toBe('\\boldsymbol{\\alpha}')
    expect(find('iden2')?.template).toContain('1 & 0')
  })

  it('fall back to the built-in snippet for the same trigger when a function fails', () => {
    const failing = loadSnippets(
      '[{trigger: "dm", replacement: (match, {view}) => view.state.doc.toString(), options: "tAw"}]'
    )
    const builtIn = [{ trigger: 'dm', replacement: '$$\n$0\n$$', options: 'tAw' }]
    const result = toDefinitions(failing.snippets, failing.call, builtIn)
    const snippets = compileSnippets(result.definitions)
    const state = EditorState.create({ doc: '' })
    expect(
      findSnippet(snippets, { before: 'dm', after: '', mode: 'text', auto: true, context: { state, pos: 0 } })?.template
    ).toBe('$$\n$0\n$$')
  })

  // A list imported from LaTeX Suite can have `([a-zA-Z])vec` commented out.
  // With only that list, xvec gives x\vec{}, as it does in Obsidian. With the
  // built-in snippets beside it, the built-in letter-and-vec snippet joins in
  // and gives \vec{x}.
  it('turn xvec into \\vec{x} only when some snippet in use says so', () => {
    const runtime = loadSnippets(String.raw`[
      {trigger: "([a-zA-Z])hat", replacement: "\\hat{[[0]]}", options: "rmA"},
      // {trigger: "([a-zA-Z])vec", replacement: "\\vec{[[0]]}", options: "rmA"},
      {trigger: "hat", replacement: "\\hat{$0}$1", options: "mA"},
      {trigger: "vec", replacement: "\\vec{$0}$1", options: "mA"},
    ]`)
    const { definitions } = toDefinitions(runtime.snippets, runtime.call, DEFAULT_SNIPPETS)
    const state = EditorState.create({ doc: '' })
    const expand = (snippets: ReturnType<typeof compileSnippets>, before: string) =>
      findSnippet(snippets, { before, after: '', mode: 'inline', auto: true, context: { state, pos: 0 } })
    const own = compileSnippets(definitions)
    expect(expand(own, 'xhat')?.template).toBe('\\hat{x}')
    expect(expand(own, 'xvec')).toEqual({ length: 3, template: '\\vec{$0}$1' })
    const withBuiltIns = compileSnippets([...definitions, ...builtInsBeside(definitions, DEFAULT_SNIPPETS)])
    expect(expand(withBuiltIns, 'xvec')).toEqual({ length: 4, template: '\\vec{x}' })
    expect(expand(withBuiltIns, 'xhat')?.template).toBe('\\hat{x}')
  })

  it('leave out a pattern that does not compile', () => {
    const result = toDefinitions(
      [
        { trigger: { source: '(', flags: '' }, replacement: 'x', options: 'mA' },
        { trigger: 'a(', replacement: 'x', options: 'rmA', flags: 'i' },
        // A pattern written as text, without flags of its own.
        { trigger: '(', replacement: 'x', options: 'rmA' },
        // A variable that the given variables fill with a broken pattern.
        { trigger: '${BAD}x', replacement: 'x', options: 'rmA' },
        { trigger: '${GOOD}x', replacement: 'x', options: 'rmA' }
      ],
      () => false,
      [],
      { BAD: '(', GOOD: '(?:a|b)' }
    )
    expect(result.broken).toEqual([0, 1, 2, 3])
    expect(result.definitions).toHaveLength(1)
  })

  it('give a function the match where the pattern found it', () => {
    const runtime = loadSnippets('[{trigger: /xx/, replacement: (m) => m.index + ":" + m.input, options: "mA"}]')
    const snippets = compileSnippets(toDefinitions(runtime.snippets, runtime.call).definitions)
    const state = EditorState.create({ doc: '' })
    expect(
      findSnippet(snippets, { before: 'prefix xx', after: '', mode: 'inline', auto: true, context: { state, pos: 0 } })
        ?.template
    ).toBe('7:prefix xx')
  })

  it('give a function the snippet as `this`, its trigger with the variables filled in', () => {
    const runtime = loadSnippets(String.raw`[{
      trigger: "\\\\(${'${GREEK}'})([A-Za-z])",
      replacement: function (match) { return this.trigger.source + "|" + this.trigger.flags + "|" + match[1] },
      options: "rmA"
    }]`)
    const snippets = compileSnippets(
      toDefinitions(runtime.snippets, runtime.call, [], { GREEK: '(?:alpha|beta)' }).definitions,
      { GREEK: '(?:alpha|beta)' }
    )
    const state = EditorState.create({ doc: '' })
    expect(
      findSnippet(snippets, { before: '\\betax', after: '', mode: 'inline', auto: true, context: { state, pos: 0 } })
        ?.template
    ).toBe('\\\\((?:alpha|beta))([A-Za-z])||beta')
  })

  it('give a function the named groups of the match', () => {
    const runtime = loadSnippets(
      '[{trigger: /(?<marker>[-*+]) (?<text>.*)dm/, replacement: (m) => m.groups.marker + "/" + m.groups.text, options: "rtA"}]'
    )
    const snippets = compileSnippets(toDefinitions(runtime.snippets, runtime.call).definitions)
    const state = EditorState.create({ doc: '' })
    expect(
      findSnippet(snippets, { before: '- item dm', after: '', mode: 'text', auto: true, context: { state, pos: 0 } })
        ?.template
    ).toBe('-/item ')
  })

  it('treat a replacement with ${VISUAL} as one that only runs on a selection, as LaTeX Suite does', () => {
    const runtime = loadSnippets(String.raw`[
      {trigger: "C", replacement: "\\cancel{ ${'${VISUAL}'} }", options: "mA"},
      {trigger: "(", replacement: "(${'${VISUAL}'})", options: "mA"},
      {trigger: "(", replacement: "($0)", options: "mA"},
    ]`)
    const snippets = compileSnippets(toDefinitions(runtime.snippets, runtime.call).definitions)
    const state = EditorState.create({ doc: '' })
    const find = (before: string) =>
      findSnippet(snippets, { before, after: '', mode: 'inline', auto: true, context: { state, pos: 0 } })?.template
    expect(find('A=C')).toBeUndefined()
    expect(find('f(')).toBe('($0)')
    expect(findVisualSnippet(snippets, 'C', 'inline', { state, pos: 0 })).toBe('\\cancel{ ${VISUAL} }')
    expect(findVisualSnippet(snippets, '(', 'inline', { state, pos: 0 })).toBe('(${VISUAL})')
  })

  it('keep a snippet out of the commands and environments it excludes', () => {
    const runtime = loadSnippets(String.raw`[
      {trigger: "([A-Za-z])(\\d)", replacement: "[[0]]_{[[1]]}", options: "rmA", excludedMacros: ["pu", "ce"]},
      {trigger: "->", replacement: "\\to", options: "mA", excludedEnvironments: ["CD"]},
      {trigger: "red", replacement: "#ff0000", options: "mA", includedMacros: ["color"]},
    ]`)
    expect(runtime.snippets[0].excludedMacros).toEqual(['pu', 'ce'])
    const snippets = compileSnippets(toDefinitions(runtime.snippets, runtime.call).definitions)
    const state = EditorState.create({ doc: '' })
    const find = (scope: string, typed: string) =>
      findSnippet(snippets, {
        before: scope + typed,
        after: '',
        mode: 'inline',
        auto: true,
        context: { state, pos: 0 },
        scope
      })?.template
    expect(find('a + x', '2')).toBe('x_{2}')
    expect(find('\\pu{3 x', '2')).toBeUndefined()
    expect(find('\\ce{H', '2')).toBeUndefined()
    expect(find('\\pu{3} x', '2')).toBe('x_{2}')
    expect(find('a -', '>')).toBe('\\to')
    expect(find('\\begin{CD} a -', '>')).toBeUndefined()
    expect(find('re', 'd')).toBeUndefined()
    expect(find('\\color{re', 'd')).toBe('#ff0000')
  })

  it('replace a built-in snippet with the same trigger', () => {
    const builtIns = [
      { trigger: 'mk', replacement: 'old', options: 'tA' },
      { trigger: 'sr', replacement: '^{2}', options: 'mA' },
      { trigger: /([A-Za-z])(\d)/, replacement: 'old', options: 'mA' }
    ]
    expect(builtInsBeside(definitions, builtIns).map((definition) => definition.trigger)).toEqual(['sr'])
  })
})

describe('storing and importing', () => {
  let dir: string
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-snippets-'))
  })
  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true })
  })

  it('keeps the snippets and variables in files and reads them back', async () => {
    const store = await openSnippetStore(dir)
    expect(store.current().source).toBe('')
    const saved = await store.save('[{trigger: "a", replacement: () => "b", options: "mA"}]', '{"${X}": "y"}')
    expect(saved.snippets).toHaveLength(1)
    expect(saved.variableMap).toEqual({ X: 'y' })
    expect(store.call(0, { kind: 'match', groups: ['a'], index: 0, input: 'a' })).toBe('b')
    const again = await openSnippetStore(dir)
    expect(again.current().source).toContain('trigger: "a"')
    expect(again.current().variables).toBe('{"${X}": "y"}')
  })

  it('keeps the snippets in use when a save fails', async () => {
    const store = await openSnippetStore(dir)
    await store.save('[{trigger: "a", replacement: () => "first", options: "mA"}]', '')
    // A folder where the file should be makes the next write fail.
    await fs.rm(path.join(dir, 'snippets.js'))
    await fs.mkdir(path.join(dir, 'snippets.js'))
    await expect(store.save('[{trigger: "b", replacement: () => "second", options: "mA"}]', '')).rejects.toThrow()
    expect(store.current().source).toContain('first')
    expect(store.call(0, { kind: 'match', groups: ['a'], index: 0, input: 'a' })).toBe('first')
  })

  it('imports the snippets, variables and switches kept in LaTeX Suite data.json', async () => {
    const file = path.join(dir, 'data.json')
    await fs.writeFile(
      file,
      JSON.stringify({
        snippets: '[{trigger: "a", replacement: "b", options: "mA"}]',
        snippetVariables: '{"${GREEK}": "alpha"}',
        basicSettings: true,
        snippetsEnabled: true,
        autofractionEnabled: false,
        autoEnlargeBrackets: true,
        taboutEnabled: 'yes',
        removeSnippetWhitespace: false
      })
    )
    expect(await readImport(file)).toEqual({
      source: '[{trigger: "a", replacement: "b", options: "mA"}]',
      variables: '{"${GREEK}": "alpha"}',
      switches: { mathSnippets: true, autoFraction: false, autoEnlargeBrackets: true, removeSnippetWhitespace: false },
      file
    })
  })

  it('follows data.json to a snippets folder in the vault', async () => {
    const plugin = path.join(dir, 'vault', '.obsidian', 'plugins', 'obsidian-latex-suite')
    await fs.mkdir(plugin, { recursive: true })
    await fs.mkdir(path.join(dir, 'vault', 'snips'))
    await fs.writeFile(path.join(dir, 'vault', 'snips', 'a.js'), '[{trigger: "a", replacement: "1", options: "mA"}]')
    await fs.writeFile(path.join(dir, 'vault', 'snips', 'b.js'), 'export default [{trigger: "b", replacement: "2", options: "mA"}];')
    const file = path.join(plugin, 'data.json')
    await fs.writeFile(file, JSON.stringify({ snippets: '[]', loadSnippetsFromFile: true, snippetsFileLocation: 'snips' }))
    const imported = await readImport(file)
    expect(imported.variables).toBeNull()
    expect(loadSnippets(imported.source).snippets.map((snippet) => snippet.trigger)).toEqual(['a', 'b'])
  })

  it('imports a snippets file as it is, and refuses a data.json without snippets', async () => {
    const js = path.join(dir, 'mine.js')
    await fs.writeFile(js, '[]')
    expect(await readImport(js)).toEqual({ source: '[]', variables: null, switches: null, file: js })
    const json = path.join(dir, 'other.json')
    await fs.writeFile(json, '{"theme": "dark"}')
    await expect(readImport(json)).rejects.toThrow('noSnippets')
  })
})
