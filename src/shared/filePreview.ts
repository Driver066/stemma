import { functionSourceOf, functionsOf } from './functions'
import type { FunctionEntry } from './functions'
import { isDrawing } from './drawing'
import { isImage, isNote, isStructureFile } from './links'
import type { PreviewRange } from './notePreview'

/**
 * What the preview of a link shows of a file that is not a note: a
 * picture of a structure or a drawing, a PDF, the cells of a notebook, or the
 * text of a code file, all of it or the function or lines the link names.
 */

export type PreviewKind = 'note' | 'image' | 'structure' | 'drawing' | 'pdf' | 'notebook' | 'code' | 'other'

/** Files whose text a preview shows, highlighted as an editor tab would. */
const TEXT_FILES =
  /\.(py|pyi|pyw|c|h|cc|cpp|cxx|hh|hpp|hxx|ino|cu|tex|ltx|latex|sty|cls|bib|txt|text|csv|tsv|json|jsonc|js|mjs|cjs|ts|tsx|jsx|mts|cts|java|kt|rs|go|swift|rb|lua|jl|r|m|f|for|f90|f95|f03|sh|bash|zsh|fish|ps1|bat|toml|ya?ml|ini|cfg|conf|properties|xml|html?|css|scss|sql|log|gitignore|env|plt|gp|dat)$/i

export function previewKind(path: string): PreviewKind {
  // Before notes: an Obsidian drawing is a note by its extension.
  if (isDrawing(path)) return 'drawing'
  if (isNote(path)) return 'note'
  if (isImage(path)) return 'image'
  if (isStructureFile(path)) return 'structure'
  if (/\.pdf$/i.test(path)) return 'pdf'
  if (/\.ipynb$/i.test(path)) return 'notebook'
  if (TEXT_FILES.test(path)) return 'code'
  return 'other'
}

/** The last part of a subpath: `#a#b` names `b`, as for notes. */
function lastPart(subpath: string | null): string | null {
  return subpath?.split('#').filter((part) => part.trim() !== '').pop()?.trim() ?? null
}

/** A single page is a starting position. Only an explicit range limits scrolling. */
export interface PdfTarget {
  page: number
  end?: number
}

export function pdfTarget(subpath: string | null): PdfTarget {
  const match = /(?:^|[#&?])pages?=(\d+)(?:\s*-\s*(\d+))?/i.exec(subpath ?? '')
  const page = Number(match?.[1])
  if (!Number.isSafeInteger(page) || page < 1) return { page: 1 }
  const end = Number(match?.[2])
  if (!Number.isSafeInteger(end) || end < 1) return { page }
  return { page: Math.min(page, end), end: Math.max(page, end) }
}

/** Following a link opens the full PDF at the preview's starting page. */
export function pdfPage(subpath: string | null): number {
  return pdfTarget(subpath).page
}

/** Lines written as GitHub writes them: `L12` or `L12-L20` (or `L12-20`). */
function linesOf(wanted: string): { first: number; last: number } | null {
  const match = /^L(\d+)(?:\s*-\s*L?(\d+))?$/i.exec(wanted)
  if (!match) return null
  const first = Number(match[1])
  const last = match[2] === undefined ? first : Number(match[2])
  return first >= 1 ? { first: Math.min(first, last), last: Math.max(first, last) } : null
}

/** The function of `functions` called `wanted`: by its full name first, then by its name alone, then ignoring case. */
export function functionNamed(functions: readonly FunctionEntry[], wanted: string): FunctionEntry | null {
  const method = /^(.*\boperator\s*\(\))\((.*)\)$/.exec(wanted) ?? /^(.+?)\((.*)\)$/.exec(wanted)
  if (method) {
    const normalizeCpp = (value: string) => value.replace(/\s+/g, '')
    const cpp = functions.filter((f) => f.language === 'cpp' && (f.qualifiedName === method[1] || f.name === method[1]))
    if (cpp.length) {
      const matches = cpp.filter((f) => f.parameterTypes && normalizeCpp(f.parameterTypes.join(',')) === normalizeCpp(method[2]))
      return matches.length === 1 ? matches[0] : null
    }
    const normalized = (value: string) => value.replace(/\s+/g, '').replace(/\.\.\./g, '[]')
    const types = normalized(method[2])
    const matches = functions.filter((entry) => entry.language === 'java' && (entry.qualifiedName === method[1] || entry.name === method[1]))
    const exact = matches.find((entry) => normalized(entry.parameterTypes?.join(',') ?? '') === types)
    if (exact) return exact
    const simple = matches.filter((entry) => normalized(entry.parameterTypes?.join(',') ?? '').replace(/(?:\b[a-z_]\w*\.)+/g, '') === types)
    if (simple.length === 1) return simple[0]
  }
  const lower = wanted.toLowerCase()
  const cpp = functions.filter((f) => f.language === 'cpp' && (f.name === wanted || f.qualifiedName === wanted))
  if (cpp.length > 1) return null
  return (
    functions.find((entry) => entry.qualifiedName === wanted) ??
    functions.find((entry) => entry.name === wanted) ??
    functions.find((entry) => entry.qualifiedName.toLowerCase() === lower || entry.name.toLowerCase() === lower) ??
    null
  )
}

/**
 * The part of a code file that `subpath` names: lines (`#L12-L20`), or a
 * function or method by its name (`#area`, `#Circle.area`). All of the file
 * without a subpath, and null if the file has no such part. `text` has
 * `\n` line breaks.
 */
export function codeRange(path: string, text: string, subpath: string | null): PreviewRange | null {
  const lines = text.split('\n')
  /** Where line `index` (from 0) starts. */
  const starts: number[] = []
  for (let index = 0, at = 0; index < lines.length; index++) {
    starts.push(at)
    at += lines[index].length + 1
  }
  const range = (first: number, last: number): PreviewRange => {
    // Blank lines at the end are no part of what is shown.
    while (last > first && lines[last].trim() === '') last--
    return { from: starts[first], to: starts[last] + lines[last].length }
  }
  const wanted = lastPart(subpath)
  if (!wanted) return range(0, lines.length - 1)
  const asked = linesOf(wanted)
  if (asked) {
    if (asked.first > lines.length) return null
    return range(asked.first - 1, Math.min(asked.last, lines.length) - 1)
  }
  const source = functionSourceOf(path)
  if (source === null || source === 'notebook') return null
  const entry = functionNamed(functionsOf(path, text), wanted)
  return entry ? range(entry.span.first - 1, entry.span.last - 1) : null
}

/**
 * The cell of a notebook that `subpath` names, counted from 0: the one
 * that defines the function of that name, or the cell written as
 * `#cell=3` (counted from 1, as Jupyter shows them). Undefined without a
 * subpath, and null if the notebook has no such cell.
 */
export function notebookCell(text: string, subpath: string | null, cells: number): number | null | undefined {
  const wanted = lastPart(subpath)
  if (!wanted) return undefined
  const numbered = /^cell[=-]?(\d+)$/i.exec(wanted)
  if (numbered) {
    const index = Number(numbered[1]) - 1
    return index >= 0 && index < cells ? index : null
  }
  return functionNamed(functionsOf('notebook.ipynb', text), wanted)?.cell ?? null
}
