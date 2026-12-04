import { StreamLanguage } from '@codemirror/language'
import type { Extension } from '@codemirror/state'

export type FileKind = 'markdown' | 'latex' | 'python' | 'cpp' | 'text'

const KIND_BY_EXTENSION: Record<string, FileKind> = {
  md: 'markdown',
  markdown: 'markdown',
  tex: 'latex',
  sty: 'latex',
  cls: 'latex',
  bib: 'latex',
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

/** Loads the syntax support for a file kind on demand. */
export async function languageSupport(kind: FileKind): Promise<Extension> {
  switch (kind) {
    case 'markdown': {
      const { markdown, markdownLanguage } = await import('@codemirror/lang-markdown')
      return markdown({ base: markdownLanguage })
    }
    case 'latex': {
      const { stex } = await import('@codemirror/legacy-modes/mode/stex')
      return StreamLanguage.define(stex)
    }
    case 'python': {
      const { python } = await import('@codemirror/lang-python')
      return python()
    }
    case 'cpp': {
      const { cpp } = await import('@codemirror/lang-cpp')
      return cpp()
    }
    case 'text':
      return []
  }
}
