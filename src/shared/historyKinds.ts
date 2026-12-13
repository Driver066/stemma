/**
 * The kinds of file whose snapshots File History keeps, picked in the
 * settings. Only files of text are kept: a snapshot is shown against the
 * text as it is now.
 */
export const HISTORY_KINDS = ['markdown', 'latex', 'code', 'notebook', 'drawing', 'structure', 'text'] as const
export type HistoryKind = (typeof HISTORY_KINDS)[number]

/** Only notes, unless the user picks more. */
export const DEFAULT_HISTORY_KINDS: HistoryKind[] = ['markdown']

const BY_EXTENSION: Record<string, HistoryKind> = {
  md: 'markdown',
  markdown: 'markdown',
  tex: 'latex',
  sty: 'latex',
  cls: 'latex',
  bib: 'latex',
  py: 'code',
  pyi: 'code',
  c: 'code',
  h: 'code',
  cc: 'code',
  cpp: 'code',
  cxx: 'code',
  hh: 'code',
  hpp: 'code',
  hxx: 'code',
  js: 'code',
  mjs: 'code',
  ts: 'code',
  java: 'code',
  rs: 'code',
  go: 'code',
  jl: 'code',
  r: 'code',
  m: 'code',
  sh: 'code',
  ipynb: 'notebook',
  excalidraw: 'drawing',
  ket: 'structure',
  mol: 'structure',
  rxn: 'structure',
  sdf: 'structure',
  cdxml: 'structure'
}

/** What kind of file `path` is, for File History. Files of other names are plain text. */
export function historyKindOf(path: string): HistoryKind {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase()
  // An Obsidian drawing is a Markdown file, but a drawing for the user.
  if (name.endsWith('.excalidraw.md')) return 'drawing'
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return 'text'
  return BY_EXTENSION[name.slice(dot + 1)] ?? 'text'
}

/** Turns a stored list into valid kinds, each once, in the order of `HISTORY_KINDS`. */
export function normalizeHistoryKinds(value: unknown, fallback: readonly HistoryKind[]): HistoryKind[] {
  if (!Array.isArray(value)) return [...fallback]
  return HISTORY_KINDS.filter((kind) => value.includes(kind))
}
