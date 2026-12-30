import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { languageSupport, textFormat } from '../../src/renderer/src/editor/languages'
import { textStopsIn } from '../../src/renderer/src/editor/textLandmarks'

async function stops(ext: string, doc: string, from = 0, to = doc.length) {
  const file = 'demo.' + ext
  const state = EditorState.create({ doc, extensions: await languageSupport('text', file) })
  ensureSyntaxTree(state, state.doc.length, 5000)
  // Publish any parsing that exceeded CodeMirror's initial 20 ms time slice.
  return textStopsIn(state.update({}).state, from, to, textFormat(file)!)
}

describe('landmarks in structured text', () => {
  it.each(['json', 'jsonc'])('labels %s containers and array records without marking scalar fields', async ext => {
    const text = [
      '{', '  "cases": [', '    "a,b",', '    {', '      "id": 123,', '      "name": "first"', '    },',
      '    {', '      "id": 456,', '      "inputs": []', '    }', '  ]', '}'
    ].join('\n')
    expect(await stops(ext, text)).toEqual([
      { line: 1, last: 13, text: ext.toUpperCase(), comment: false },
      { line: 2, last: 12, text: 'cases', comment: false },
      { line: 4, last: 7, text: '[1] first', comment: false },
      { line: 8, last: 11, text: '[2] 456', comment: false }
    ])
    expect(await stops(ext, '{"items":[{"x":1},{"x":2}]}')).toEqual([])
    const partial = await stops(ext, text, text.indexOf('456'))
    expect(partial.map(s => s.line)).toEqual([1, 2, 8])
    expect(partial.at(-1)?.text).toBe('[…] 456')
  })

  it('groups leading JSONC comments and ignores trailing comments and fake structure in strings', async () => {
    const doc = '// Header\n// Details\n{\n  "a": "// string", // inline\n  "b": "{}"\n}'
    expect(await stops('jsonc', doc)).toEqual([
      { line: 1, last: 2, text: 'Header', comment: true },
      { line: 3, last: 6, text: 'JSONC', comment: false }
    ])
  })

  it('orders JSONC fields ahead of comments between their key and the opening delimiter', async () => {
    const doc = '{\n  "cases":\n  // Group\n  [\n    1, 2\n  ]\n}'
    const found = await stops('jsonc', doc)
    expect(found.map(s => [s.line, s.last, s.text])).toEqual([[1, 7, 'JSONC'], [2, 6, 'cases'], [3, 3, 'Group']])
  })

  it('recognizes YAML mappings, nested sequences and anchors but not scalar blocks', async () => {
    const doc = '# Run\nrows:\n  - name: A\n    score: 42\n  - name: B\n    score: 8\nother: &defaults\n  note: |\n    # text\n    jobs:\n'
    expect((await stops('yml', doc)).map(s => [s.line, s.last, s.text])).toEqual([
      [1, 1, 'Run'], [2, 6, 'rows'], [3, 4, 'name: A'], [5, 6, 'name: B'], [7, 10, 'other']
    ])
  })

  it.each(['html', 'xml'])('keeps only multiline %s elements and standalone comments', async ext => {
    const doc = '<!-- Title -->\n<root>\n  <section id="x">\n    <p>Hi</p>\n  </section>\n</root>'
    expect((await stops(ext, doc)).map(s => [s.line, s.last, s.text])).toEqual([
      [1, 1, 'Title'], [2, 6, '<root>'], [3, 5, '<section id="x">']
    ])
  })

  it('takes selectors and nested rules from CSS, including styles inside HTML', async () => {
    const css = '/* Layout */\n@media print {\n  .score,\n  .points {\n    content: "/* example */";\n  }\n}'
    const found = await stops('css', css)
    expect(found.map(s => [s.line, s.last, s.text])).toEqual([[1, 1, 'Layout'], [2, 7, '@media print'], [3, 6, '.score, .points']])
    expect((await stops('html', '<style>\n' + css + '\n</style>')).map(s => s.text)).toEqual(['<style>', ...found.map(s => s.text)])
  })

  it.each(['js', 'ts', 'tsx', 'jsx'])('selects named %s declarations, methods and arrows, not variables or inner callbacks', async ext => {
    const doc = [
      '// Title', 'export class Score {', '  double(x) {', '    return x * 2', '  }', '}',
      'const answer = 42', 'const f = (n) => n * n', 'const g = function() {}', 'function check() {',
      '  return list.map(v => v + 1)', '}', 'const s = "function nope(){}"'
    ].join('\n')
    expect((await stops(ext, doc)).map(s => [s.line, s.last])).toEqual([[1, 1], [2, 6], [3, 5], [8, 8], [9, 9], [10, 12]])
  })

  it('keeps TypeScript types and one stop per line', async () => {
    const doc = 'type Score = number\ninterface Item { id: number }\nclass A { get() {} }\n'
    expect((await stops('ts', doc)).map(s => s.line)).toEqual([1, 2, 3])
  })

  it('skips headings and comment markers in TOML multiline strings', async () => {
    const doc = '[report]\ntext = """\n[example]\n# comment\n"""\n[[data]]\nvalue = 17'
    expect((await stops('toml', doc)).map(s => s.text)).toEqual(['[report]', '[[data]]'])
  })

  it.each(['ini', 'toml'])('tracks %s headers up to the next section', async ext => {
    const doc = '[first]\nvalue=true\nkey="[fake]"\n[second]\nvalue=12'
    expect((await stops(ext, doc)).map(s => [s.text, s.last])).toEqual([['[first]', 3], ['[second]', 5]])
  })

  it('uses legacy parser definitions instead of treating local bindings as functions', async () => {
    const doc = '// Example\nfn main() {\n  let n = 1;\n}'
    expect((await stops('rs', doc)).map(s => s.text)).toEqual(['Example', 'main'])
    expect(await stops('log', 'fn run() {\n // no parser\n}')).toEqual([])
  })
})
