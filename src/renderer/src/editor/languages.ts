import { LanguageDescription, LanguageSupport, StreamLanguage } from '@codemirror/language'
import type { StreamParser } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { latexLanguage } from './latexSyntax'

export type FileKind = 'markdown' | 'latex' | 'python' | 'cpp' | 'java' | 'text'

const KIND_BY_EXTENSION: Record<string, FileKind> = {
  md: 'markdown',
  markdown: 'markdown',
  tex: 'latex',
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
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return 'text'
  return KIND_BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? 'text'
}

/** Prose is wrapped and set in a reading font; code is not. */
export function isProse(kind: FileKind): boolean {
  return kind === 'markdown' || kind === 'latex' || kind === 'text'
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
  streamed('json', [], async () => (await import('@codemirror/legacy-modes/mode/javascript')).json),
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

/** Loads the syntax support for a file kind on demand. Other files, such as YAML or JSON, by the name of their extension. */
export async function languageSupport(kind: FileKind, path = ''): Promise<Extension> {
  switch (kind) {
    case 'markdown': {
      const { markdown, markdownLanguage } = await import('@codemirror/lang-markdown')
      const { mathSyntax } = await import('./mathSyntax')
      const { quotedCode } = await import('./quotedCode')
      const { wikiLinkSyntax } = await import('./wikiLinkSyntax')
      const { cjkEmphasis } = await import('./cjkEmphasis')
      const { frontMatter } = await import('./frontMatter')
      const { mathTables } = await import('./mathTables')
      const { obsidianSyntax } = await import('./obsidianSyntax')
      const { mathBrackets } = await import('./mathBrackets')
      return [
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
    case 'latex': {
      const { latexBrackets } = await import('./mathBrackets')
      return [latexLanguage, latexBrackets]
    }
    case 'java':
      return (await import('@codemirror/lang-java')).java()
    case 'python':
      return pythonDescription.load()
    case 'cpp': {
      const { cpp } = await import('@codemirror/lang-cpp')
      return cpp()
    }
    case 'text': {
      const name = path.slice(path.lastIndexOf('/') + 1)
      const dot = name.lastIndexOf('.')
      const language = dot > 0 ? codeLanguage(name.slice(dot + 1)) : null
      return language ? await language.load() : []
    }
  }
}
