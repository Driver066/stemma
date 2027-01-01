import { LanguageDescription, LanguageSupport, StreamLanguage } from '@codemirror/language'
import type { StreamParser } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { css } from '@codemirror/lang-css'
import { html } from '@codemirror/lang-html'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { baseName, splitExtension } from '../../../shared/paths'
import { mathSyntax } from './mathSyntax'
import { quotedCode } from './quotedCode'
import { wikiLinkSyntax } from './wikiLinkSyntax'
import { cjkEmphasis } from './cjkEmphasis'
import { frontMatter } from './frontMatter'
import { mathTables } from './mathTables'
import { obsidianSyntax } from './obsidianSyntax'
import { latexBrackets, mathBrackets } from './mathBrackets'
import { latexLanguage } from './latexSyntax'

export type FileKind = 'markdown' | 'latex' | 'python' | 'cpp' | 'java' | 'text'

const KIND_BY_EXTENSION: Record<string, FileKind> = {
  md: 'markdown',
  markdown: 'markdown',
  tex: 'latex',
  ltx: 'latex',
  latex: 'latex',
  sty: 'latex',
  cls: 'latex',
  bib: 'latex',
  java: 'java',
  jsh: 'java',
  py: 'python',
  pyi: 'python',
  c: 'cpp',
  h: 'cpp',
  cc: 'cpp',
  cpp: 'cpp',
  cxx: 'cpp',
  hh: 'cpp',
  hpp: 'cpp',
  hxx: 'cpp'
}

/** Decides how a file is edited from its name. Unknown files are plain text. */
export function fileKind(path: string): FileKind {
  const ext = fileExtension(path)
  return Object.hasOwn(KIND_BY_EXTENSION, ext) ? KIND_BY_EXTENSION[ext] : 'text'
}

export function fileExtension(path: string): string {
  return splitExtension(baseName(path)).extension.slice(1).toLowerCase()
}

// These are *editing* modes. A highlighted script does not acquire run,
// debugger or language-server commands for one of Stemma's course languages.
const TEXT_FORMATS = new Map<string, string>([
  ['json', 'JSON'], ['jsonc', 'JSONC'], ['yaml yml', 'YAML'], ['toml', 'TOML'],
  ['ini cfg conf properties', 'INI'], ['html htm', 'HTML'], ['xml', 'XML'], ['css', 'CSS'],
  ['csv', 'CSV'], ['tsv', 'TSV'], ['log', 'LOG'], ['dat', 'DAT'],
  ['js mjs cjs', 'JavaScript'], ['jsx', 'JSX'], ['ts mts cts', 'TypeScript'], ['tsx', 'TSX'],
  ['sh bash zsh', 'Shell'], ['ps1', 'PowerShell'], ['sql', 'SQL'], ['rs', 'Rust'], ['go', 'Go'],
  ['jl', 'Julia'], ['m', 'MATLAB'], ['r', 'R'], ['f for f90 f95 f03', 'Fortran'],
  ['rb', 'Ruby'], ['kt', 'Kotlin'], ['lua', 'Lua'], ['swift', 'Swift'], ['pyw', 'Python']
].flatMap(([extensions, name]) => extensions.split(' ').map((ext): [string, string] => [ext, name])))

/** Label for structured text, or null for ordinary writing and dedicated editors. */
export function textFormat(path: string): string | null {
  const ext = fileExtension(path)
  return TEXT_FORMATS.get(ext) ?? (fileKind(path) === 'text' ? codeLanguage(ext)?.name ?? null : null)
}

export function isProse(kind: FileKind, path = ''): boolean {
  return kind === 'markdown' || kind === 'latex' || (kind === 'text' && !textFormat(path))
}

/** Describes a language whose support is a stream parser, loaded on first use. */
function streamed(
  name: string,
  alias: string[],
  load: () => Promise<StreamParser<unknown>>
): LanguageDescription {
  return LanguageDescription.of({
    name,
    alias,
    load: async () => new LanguageSupport(StreamLanguage.define(await load()))
  })
}

export const pythonDescription = LanguageDescription.of({
  name: 'python',
  alias: ['py', 'python3'],
  load: async () => (await import('@codemirror/lang-python')).python()
})

/**
 * The languages that are highlighted inside a note's code blocks, found by
 * the word after the opening fence, as in "```python". Each one is loaded
 * the first time a note uses it.
 */
const CODE_LANGUAGES: LanguageDescription[] = [
  pythonDescription,
  LanguageDescription.of({
    name: 'cpp',
    alias: ['c++', 'c', 'cc', 'cxx', 'h', 'hpp'],
    load: async () => (await import('@codemirror/lang-cpp')).cpp()
  }),
  streamed('latex', ['tex'], async () => (await import('@codemirror/legacy-modes/mode/stex')).stex),
  streamed(
    'javascript',
    ['js', 'jsx', 'node'],
    async () => (await import('@codemirror/legacy-modes/mode/javascript')).javascript
  ),
  streamed(
    'typescript',
    ['ts', 'tsx'],
    async () => (await import('@codemirror/legacy-modes/mode/javascript')).typescript
  ),
  LanguageDescription.of({ name: 'json', load: async () => (await import('@codemirror/lang-json')).json() }),
  LanguageDescription.of({
    name: 'jsonc',
    load: async () => new LanguageSupport(javascriptLanguage.configure({ top: 'SingleExpression' }))
  }),
  LanguageDescription.of({ name: 'html', alias: ['htm'], load: async () => html() }),
  LanguageDescription.of({ name: 'xml', load: async () => (await import('@codemirror/lang-xml')).xml() }),
  LanguageDescription.of({ name: 'css', load: async () => css() }),
  streamed('ini', ['cfg', 'conf', 'properties'], async () => (await import('@codemirror/legacy-modes/mode/properties')).properties),
  streamed('powershell', ['ps1'], async () => (await import('@codemirror/legacy-modes/mode/powershell')).powerShell),
  streamed('ruby', ['rb'], async () => (await import('@codemirror/legacy-modes/mode/ruby')).ruby),
  streamed('kotlin', ['kt'], async () => (await import('@codemirror/legacy-modes/mode/clike')).kotlin),
  streamed('lua', [], async () => (await import('@codemirror/legacy-modes/mode/lua')).lua),
  streamed('swift', [], async () => (await import('@codemirror/legacy-modes/mode/swift')).swift),
  LanguageDescription.of({ name: 'java', load: async () => (await import('@codemirror/lang-java')).java() }),
  streamed(
    'shell',
    ['sh', 'bash', 'zsh', 'console'],
    async () => (await import('@codemirror/legacy-modes/mode/shell')).shell
  ),
  streamed(
    'matlab',
    ['octave'],
    async () => (await import('@codemirror/legacy-modes/mode/octave')).octave
  ),
  streamed(
    'mathematica',
    ['wolfram', 'wl'],
    async () => (await import('@codemirror/legacy-modes/mode/mathematica')).mathematica
  ),
  streamed('julia', ['jl'], async () => (await import('@codemirror/legacy-modes/mode/julia')).julia),
  streamed('r', [], async () => (await import('@codemirror/legacy-modes/mode/r')).r),
  streamed('rust', ['rs'], async () => (await import('@codemirror/legacy-modes/mode/rust')).rust),
  streamed('go', ['golang'], async () => (await import('@codemirror/legacy-modes/mode/go')).go),
  streamed(
    'fortran',
    ['f90', 'f95'],
    async () => (await import('@codemirror/legacy-modes/mode/fortran')).fortran
  ),
  streamed(
    'sql',
    [],
    async () => (await import('@codemirror/legacy-modes/mode/sql')).standardSQL
  ),
  LanguageDescription.of({
    name: 'yaml',
    alias: ['yml'],
    load: async () => (await import('@codemirror/lang-yaml')).yaml()
  }),
  streamed('toml', [], async () => (await import('@codemirror/legacy-modes/mode/toml')).toml)
]

/** The language of a code block from the text after its opening fence. */
export function codeLanguage(info: string): LanguageDescription | null {
  // The first word names the language; anything after it is extra, as in
  // "python title=demo" or "{.python .numberLines}".
  const name = /[\w+#-]+/.exec(info)?.[0]
  return name ? LanguageDescription.matchLanguageName(CODE_LANGUAGES, name, false) : null
}

/**
 * Syntax that CodeMirror's Markdown knows and Obsidian does not: `:emoji:`
 * codes, `~sub~` and `^sup^`. With them, a time such as 10:56:06 had its
 * `:56:` coloured as an emoji code.
 */
export const notObsidian = { remove: ['Emoji', 'Subscript', 'Superscript'] }

// A notebook cell needs the same grammar as a note before its first layout.
let support: Extension | undefined
export function markdownSupport(): Extension {
  return support ??= [
    // A `'` in math is a prime and gets no closing `'`.
    mathBrackets,
    // Ahead of Markdown's own Enter, which leaves the quote in a code block.
    quotedCode,
    markdown({
      base: markdownLanguage,
      codeLanguages: codeLanguage,
      // Typing `<` in a formula, as in `a<b`, should not offer HTML tags.
      completeHTMLTags: false,
      extensions: [frontMatter, mathSyntax, wikiLinkSyntax, notObsidian, cjkEmphasis, mathTables, obsidianSyntax]
    })
  ]
}

/** Loads the syntax support for a file kind on demand. Other files, such as YAML or JSON, by the name of their extension. */
export async function languageSupport(kind: FileKind, path = ''): Promise<Extension> {
  switch (kind) {
    case 'markdown':
      return markdownSupport()
    case 'latex':
      return [latexLanguage, latexBrackets]
    case 'java':
      return (await import('@codemirror/lang-java')).java()
    case 'python':
      return pythonDescription.load()
    case 'cpp': {
      const { cpp } = await import('@codemirror/lang-cpp')
      return cpp()
    }
    case 'text': {
      const ext = fileExtension(path)
      if (/^(?:[cm]?[jt]s|[jt]sx)$/.test(ext)) {
        return javascript({ jsx: ext.endsWith('x'), typescript: ext.includes('t') })
      }
      const language = codeLanguage(textFormat(path) ?? '')
      return language ? language.load() : []
    }
  }
}
