import type { ReactNode } from 'react'
import { splitExtension } from '../../../shared/paths'

/**
 * File type icons. Every icon is the same rounded tile, tinted with the
 * type's color, holding either a short label (Py, C, TeX) or a small drawing
 * (a picture, a benzene ring, a table). One drawing serves a whole family of
 * types, such as every picture format or every chemical structure format.
 */

/** One of the icon colors defined in styles.css. */
export type IconColor = 'blue' | 'teal' | 'yellow' | 'orange' | 'purple' | 'green' | 'red' | 'pink' | 'gray'

export type Glyph =
  | 'markdown'
  | 'lines'
  | 'page'
  | 'document'
  | 'slides'
  | 'image'
  | 'vector'
  | 'video'
  | 'audio'
  | 'archive'
  | 'molecule'
  | 'reaction'
  | 'table'
  | 'spreadsheet'
  | 'array'
  | 'database'
  | 'jupyter'
  | 'mathematica'
  | 'terminal'
  | 'tags'
  | 'xml'
  | 'settings'
  | 'build'
  | 'git'
  | 'binary'
  | 'canvas'
  | 'drawing'
  | 'braces'

export interface IconSpec {
  color: IconColor
  /** A drawing, or else a short label. */
  glyph?: Glyph
  label?: string
  /** Small pluses after the label, as in C++. */
  plus?: boolean
}

const label = (color: IconColor, text: string, plus = false): IconSpec => (plus ? { color, label: text, plus } : { color, label: text })
const glyph = (color: IconColor, name: Glyph): IconSpec => ({ color, glyph: name })

const MARKDOWN = glyph('blue', 'markdown')
const TEX = label('teal', 'TeX')
/** What a LaTeX build leaves beside the .tex file. */
const TEX_BUILD = label('gray', 'TeX')
const PYTHON = label('yellow', 'Py')
const CPP = label('blue', 'C', true)
const CPP_HEADER = label('purple', 'H', true)
const FORTRAN = label('purple', 'F')
const JAVASCRIPT = label('yellow', 'JS')
const TYPESCRIPT = label('blue', 'TS')
const SHELL = glyph('green', 'terminal')
const STRUCTURE = glyph('green', 'molecule')
const IMAGE = glyph('purple', 'image')
const VIDEO = glyph('pink', 'video')
const AUDIO = glyph('pink', 'audio')
const ARCHIVE = glyph('yellow', 'archive')
const TABLE = glyph('green', 'table')
const SPREADSHEET = glyph('green', 'spreadsheet')
const SETTINGS = glyph('purple', 'settings')
const BINARY = glyph('gray', 'binary')
const FONT = label('gray', 'Aa')
const DATABASE = glyph('blue', 'database')
const WOLFRAM = label('red', 'wl')

const ICONS: Record<string, IconSpec> = {
  // Notes and writing
  md: MARKDOWN,
  markdown: MARKDOWN,
  qmd: MARKDOWN,
  rmd: MARKDOWN,
  txt: glyph('gray', 'lines'),
  log: glyph('gray', 'lines'),
  pdf: label('red', 'PDF'),
  doc: glyph('blue', 'document'),
  docx: glyph('blue', 'document'),
  odt: glyph('blue', 'document'),
  rtf: glyph('blue', 'document'),
  pages: glyph('blue', 'document'),
  ppt: glyph('orange', 'slides'),
  pptx: glyph('orange', 'slides'),
  odp: glyph('orange', 'slides'),
  key: glyph('orange', 'slides'),
  canvas: glyph('purple', 'canvas'),
  excalidraw: glyph('purple', 'drawing'),

  // LaTeX and Typst
  tex: TEX,
  ltx: TEX,
  sty: TEX,
  cls: TEX,
  dtx: TEX,
  bib: label('teal', 'Bib'),
  bst: label('teal', 'Bib'),
  typ: label('teal', 'Ty'),
  aux: TEX_BUILD,
  bbl: TEX_BUILD,
  bcf: TEX_BUILD,
  blg: TEX_BUILD,
  fdb_latexmk: TEX_BUILD,
  fls: TEX_BUILD,
  idx: TEX_BUILD,
  ilg: TEX_BUILD,
  ind: TEX_BUILD,
  lof: TEX_BUILD,
  lot: TEX_BUILD,
  nav: TEX_BUILD,
  out: TEX_BUILD,
  snm: TEX_BUILD,
  toc: TEX_BUILD,
  vrb: TEX_BUILD,
  dvi: TEX_BUILD,
  xdv: TEX_BUILD,

  // Notebooks and Mathematica
  ipynb: glyph('orange', 'jupyter'),
  nb: glyph('red', 'mathematica'),
  wl: WOLFRAM,
  wls: WOLFRAM,

  // Code
  py: PYTHON,
  pyi: PYTHON,
  pyw: PYTHON,
  pyx: PYTHON,
  pyc: label('gray', 'Py'),
  c: label('blue', 'C'),
  h: label('purple', 'H'),
  cc: CPP,
  cpp: CPP,
  cxx: CPP,
  'c++': CPP,
  hh: CPP_HEADER,
  hpp: CPP_HEADER,
  hxx: CPP_HEADER,
  'h++': CPP_HEADER,
  f: FORTRAN,
  for: FORTRAN,
  f77: FORTRAN,
  f90: FORTRAN,
  f95: FORTRAN,
  f03: FORTRAN,
  f08: FORTRAN,
  jl: label('purple', 'jl'),
  r: label('blue', 'R'),
  java: label('orange', 'J'),
  rs: label('orange', 'Rs'),
  go: label('teal', 'Go'),
  lean: label('blue', '∀'),
  js: JAVASCRIPT,
  mjs: JAVASCRIPT,
  cjs: JAVASCRIPT,
  jsx: JAVASCRIPT,
  ts: TYPESCRIPT,
  mts: TYPESCRIPT,
  cts: TYPESCRIPT,
  tsx: TYPESCRIPT,
  html: glyph('orange', 'tags'),
  htm: glyph('orange', 'tags'),
  xml: glyph('orange', 'xml'),
  css: label('blue', '#'),
  sh: SHELL,
  bash: SHELL,
  zsh: SHELL,
  fish: SHELL,
  ps1: SHELL,
  bat: SHELL,
  cmd: SHELL,
  sql: DATABASE,
  db: DATABASE,
  sqlite: DATABASE,
  cmake: glyph('green', 'build'),
  mk: glyph('green', 'build'),

  // Settings
  json: glyph('yellow', 'braces'),
  jsonc: glyph('yellow', 'braces'),
  yaml: SETTINGS,
  yml: SETTINGS,
  toml: SETTINGS,
  ini: SETTINGS,
  cfg: SETTINGS,
  conf: SETTINGS,

  // Data
  csv: TABLE,
  tsv: TABLE,
  dat: glyph('gray', 'table'),
  xlsx: SPREADSHEET,
  xls: SPREADSHEET,
  ods: SPREADSHEET,
  numbers: SPREADSHEET,
  npy: glyph('blue', 'array'),
  npz: glyph('blue', 'array'),
  mat: glyph('orange', 'array'),
  h5: glyph('purple', 'array'),
  hdf5: glyph('purple', 'array'),

  // Chemistry
  ket: STRUCTURE,
  mol: STRUCTURE,
  mol2: STRUCTURE,
  sdf: STRUCTURE,
  cdx: STRUCTURE,
  cdxml: STRUCTURE,
  cml: STRUCTURE,
  smi: STRUCTURE,
  smiles: STRUCTURE,
  xyz: STRUCTURE,
  rxn: glyph('green', 'reaction'),

  // Pictures, video and sound
  png: IMAGE,
  jpg: IMAGE,
  jpeg: IMAGE,
  gif: IMAGE,
  webp: IMAGE,
  bmp: IMAGE,
  avif: IMAGE,
  ico: IMAGE,
  tif: IMAGE,
  tiff: IMAGE,
  heic: IMAGE,
  heif: IMAGE,
  svg: glyph('purple', 'vector'),
  mp4: VIDEO,
  m4v: VIDEO,
  mov: VIDEO,
  webm: VIDEO,
  mkv: VIDEO,
  avi: VIDEO,
  mp3: AUDIO,
  wav: AUDIO,
  m4a: AUDIO,
  flac: AUDIO,
  ogg: AUDIO,
  aac: AUDIO,

  // Archives, programs and fonts
  zip: ARCHIVE,
  gz: ARCHIVE,
  tgz: ARCHIVE,
  tar: ARCHIVE,
  bz2: ARCHIVE,
  xz: ARCHIVE,
  '7z': ARCHIVE,
  rar: ARCHIVE,
  exe: BINARY,
  o: BINARY,
  obj: BINARY,
  a: BINARY,
  lib: BINARY,
  so: BINARY,
  dll: BINARY,
  dylib: BINARY,
  pyd: BINARY,
  ttf: FONT,
  otf: FONT,
  woff: FONT,
  woff2: FONT
}

/** Files known by their whole name, or by an ending longer than their extension. */
const BY_NAME: Record<string, IconSpec> = {
  makefile: glyph('green', 'build'),
  gnumakefile: glyph('green', 'build'),
  'cmakelists.txt': glyph('green', 'build'),
  '.gitignore': glyph('orange', 'git'),
  '.gitattributes': glyph('orange', 'git'),
  '.gitmodules': glyph('orange', 'git'),
  'a.out': BINARY
}

const BY_ENDING: [string, IconSpec][] = [
  ['.excalidraw.md', glyph('purple', 'drawing')],
  ['.synctex.gz', TEX_BUILD],
  ['.run.xml', TEX_BUILD]
]

const FALLBACK: IconSpec = glyph('gray', 'page')

/** The icon for a file name. Exported for tests. */
export function iconFor(name: string): IconSpec {
  const lower = name.toLowerCase()
  if (Object.hasOwn(BY_NAME, lower)) return BY_NAME[lower]
  for (const [ending, spec] of BY_ENDING) if (lower.endsWith(ending) && lower.length > ending.length) return spec
  const key = splitExtension(lower).extension.slice(1)
  return Object.hasOwn(ICONS, key) ? ICONS[key] : FALLBACK
}

/** Every extension and name with an icon of its own. Exported for tests and the icon sheet. */
export const ICON_NAMES = {
  extensions: Object.keys(ICONS),
  names: Object.keys(BY_NAME),
  endings: BY_ENDING.map(([ending]) => ending)
}

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const solid = { fill: 'currentColor', stroke: 'none' } as const

/** The drawings, on a 16 by 16 grid whose tile spans 1.5 to 14.5. */
const GLYPHS: Record<Glyph, ReactNode> = {
  markdown: (
    <path {...line} d="M3.9 10.8V5.2l2.2 2.9 2.2-2.9v5.6M11.2 5.2v5.4M9.6 9l1.6 1.8L12.8 9" />
  ),
  lines: <path {...line} d="M4.8 5.4h6.4M4.8 8h6.4M4.8 10.6h4" />,
  page: (
    <path {...line} d="M5.4 4h3.3l2 2v6H5.4zM8.7 4v2h2" />
  ),
  document: (
    <>
      <path {...line} strokeWidth={1.6} d="M4.8 5.2h6.4" />
      <path {...line} d="M4.8 8h6.4M4.8 10.6h6.4" />
    </>
  ),
  slides: (
    <path {...line} d="M4 4.6h8v5.2H4zM8 9.8v2.2M6.4 12h3.2" />
  ),
  image: (
    <>
      <circle {...solid} cx="6" cy="6.1" r="1.2" />
      <path {...line} d="M3.6 11.4l2.9-3 2 1.9 1.8-1.6 2.1 2" />
    </>
  ),
  vector: (
    <>
      <path {...line} d="M4.6 11.2C5.4 6.4 10.6 9.6 11.4 4.8" />
      <path {...solid} d="M3.6 10.2h2v2h-2zM10.4 3.8h2v2h-2z" />
    </>
  ),
  video: <path {...solid} d="M6.2 5.1v5.8c0 .4.4.6.7.4l4.4-2.9a.5.5 0 0 0 0-.8L6.9 4.7c-.3-.2-.7 0-.7.4z" />,
  audio: <path {...line} d="M4.4 7.2v1.6M6.2 5.4v5.2M8 4.2v7.6M9.8 6v4M11.6 7.2v1.6" />,
  archive: (
    <>
      <path {...line} d="M8 3.6h.01M8 5.4h.01M8 7.2h.01" strokeWidth={1.4} />
      <rect {...line} x="6.6" y="8.6" width="2.8" height="3.4" rx=".7" />
    </>
  ),
  molecule: (
    <>
      <path {...line} d="M8 3.6l3.8 2.2v4.4L8 12.4l-3.8-2.2V5.8z" />
      <circle {...line} cx="8" cy="8" r="1.7" />
    </>
  ),
  reaction: (
    <path {...line} d="M3.8 6.6h8.4L10.4 5M12.2 9.4H3.8L5.6 11" />
  ),
  table: (
    <path {...line} d="M4 4.8h8v6.4H4zM4 7.9h8M7.2 4.8v6.4" />
  ),
  spreadsheet: (
    <>
      <path {...solid} d="M4 4.2h8v2.2H4z" />
      <path {...line} d="M4 4.8h8v6.4H4zM4 8.8h8M6.7 6.4v4.8M9.3 6.4v4.8" />
    </>
  ),
  array: (
    <path
      {...solid}
      d="M4.6 4.6h1.6v1.6H4.6zM7.2 4.6h1.6v1.6H7.2zM9.8 4.6h1.6v1.6H9.8zM4.6 7.2h1.6v1.6H4.6zM7.2 7.2h1.6v1.6H7.2zM9.8 7.2h1.6v1.6H9.8zM4.6 9.8h1.6v1.6H4.6zM7.2 9.8h1.6v1.6H7.2zM9.8 9.8h1.6v1.6H9.8z"
    />
  ),
  database: (
    <>
      <ellipse {...line} cx="8" cy="5.2" rx="3.4" ry="1.3" />
      <path {...line} d="M4.6 5.2v5.6c0 .7 1.5 1.3 3.4 1.3s3.4-.6 3.4-1.3V5.2M4.6 8c0 .7 1.5 1.3 3.4 1.3s3.4-.6 3.4-1.3" />
    </>
  ),
  jupyter: (
    <>
      <path {...line} d="M3.8 5l1.2 1-1.2 1M3.8 9l1.2 1-1.2 1" />
      <rect {...line} x="6.6" y="4.4" width="5.6" height="3.2" rx=".6" />
      <rect {...line} x="6.6" y="8.4" width="5.6" height="3.2" rx=".6" />
    </>
  ),
  mathematica: (
    <path {...line} d="M3.8 5.4h4.8M3.8 10.4h4.8M10 4h1v3h-1M10 9h1v3h-1M12.3 4h.4v8h-.4" />
  ),
  terminal: <path {...line} d="M4.4 5.4L6.8 8l-2.4 2.6M8.6 11h3" />,
  tags: <path {...line} d="M6.2 5.2L3.6 8l2.6 2.8M9.8 5.2L12.4 8l-2.6 2.8" />,
  xml: <path {...line} d="M5.6 5.4L3.4 8l2.2 2.6M10.4 5.4L12.6 8l-2.2 2.6M8.9 4.6L7.1 11.4" />,
  settings: (
    <>
      <path {...line} d="M3.8 5.6h1.2M7.8 5.6h4.4M3.8 10.4h4.4M11 10.4h1.2" />
      <circle {...line} cx="6.4" cy="5.6" r="1.4" />
      <circle {...line} cx="9.6" cy="10.4" r="1.4" />
    </>
  ),
  build: (
    <>
      <path {...line} d="M4.2 11.8l4.6-4.6" strokeWidth={1.5} />
      <path {...solid} d="M7.6 5.9l2-2a.6.6 0 0 1 .85 0l1.65 1.65a.6.6 0 0 1 0 .85l-.4.4-.8-.8-1.2 1.2.4.4-1.1 1.1z" />
    </>
  ),
  git: (
    <>
      <circle {...line} cx="5.6" cy="4.8" r="1.1" />
      <circle {...line} cx="5.6" cy="11.2" r="1.1" />
      <circle {...line} cx="10.6" cy="6.4" r="1.1" />
      <path {...line} d="M5.6 5.9v4.2M10.6 7.5c0 1.6-1.4 2-3 2.3-.9.2-1.6.4-2 .8" />
    </>
  ),
  binary: (
    <>
      <rect {...line} x="5.2" y="5.2" width="5.6" height="5.6" rx=".8" />
      <path {...line} d="M6.8 3.6v1.6M9.2 3.6v1.6M6.8 10.8v1.6M9.2 10.8v1.6M3.6 6.8h1.6M3.6 9.2h1.6M10.8 6.8h1.6M10.8 9.2h1.6" />
    </>
  ),
  canvas: (
    <>
      <rect {...line} x="3.6" y="3.8" width="4" height="3" rx=".6" />
      <rect {...line} x="8.4" y="9.2" width="4" height="3" rx=".6" />
      <path {...line} d="M7.6 5.3h1.8c.5 0 .9.4.9.9v3" />
    </>
  ),
  braces: (
    <path {...line} d="M6.2 4.2c-.9 0-1.3.4-1.3 1.2v1.2c0 .8-.4 1.3-1.1 1.4.7.1 1.1.6 1.1 1.4v1.2c0 .8.4 1.2 1.3 1.2M9.8 4.2c.9 0 1.3.4 1.3 1.2v1.2c0 .8.4 1.3 1.1 1.4-.7.1-1.1.6-1.1 1.4v1.2c0 .8-.4 1.2-1.3 1.2" />
  ),
  drawing: (
    <path {...line} d="M4.2 11.8l.6-2.4 5.6-5.6a1.2 1.2 0 0 1 1.7 1.7l-5.6 5.6zM9.4 4.8l1.8 1.8" />
  )
}

/** The size of a label's letters, by how many there are. */
function labelSize(text: string): number {
  if (text === 'Aa') return 7
  return [9, 9, 7.2, 5.9][Math.min(text.length, 3)]
}

/** The icon's drawing alone, without the wrapper: for the icon sheet and tests. */
export function FileIconArt({ spec }: { spec: IconSpec }) {
  let content: ReactNode
  if (spec.glyph) content = GLYPHS[spec.glyph]
  else {
    const text = spec.label ?? ''
    const size = labelSize(text)
    content = text === 'TeX' ? (
      <text x="8" y="7.6" fill="currentColor" fontSize="6.4" fontWeight={700} textAnchor="middle" dominantBaseline="central">
        T<tspan dx="-0.45" dy="1.3">E</tspan><tspan dx="-0.45" dy="-1.3">X</tspan>
      </text>
    ) : (
      <>
        <text
          x={spec.plus ? 6 : 8}
          y="8.15"
          fill="currentColor"
          fontSize={size}
          fontWeight={700}
          textAnchor="middle"
          dominantBaseline="central"
          letterSpacing={text.length > 2 ? -0.2 : -0.1}
        >
          {text}
        </text>
        {spec.plus && <path {...line} strokeWidth={1} d="M10.2 5.1v2.2M9.1 6.2h2.2M12.7 5.1v2.2M11.6 6.2h2.2" />}
      </>
    )
  }
  return (
    <svg viewBox="0 0 16 16" width="16" height="16">
      <rect className="file-icon-tile" x="1.5" y="1.5" width="13" height="13" rx="3.2" />
      {content}
    </svg>
  )
}

/** A small icon that tells file types apart at a glance. */
export function FileIcon({ name }: { name: string }) {
  const spec = iconFor(name)
  return (
    <span className="file-icon" data-color={spec.color} aria-hidden="true">
      <FileIconArt spec={spec} />
    </span>
  )
}

/** A folder, drawn to sit among the file icons, for folders in search results. */
export function FolderIcon() {
  return (
    <span className="file-icon" data-color="yellow" aria-hidden="true">
      <svg viewBox="0 0 16 16" width="16" height="16">
        <path
          className="file-icon-tile"
          d="M1.5 4.3c0-.8.6-1.4 1.4-1.4h3.3l1.5 1.6h5.4c.8 0 1.4.6 1.4 1.4v6.3c0 .8-.6 1.4-1.4 1.4H2.9c-.8 0-1.4-.6-1.4-1.4z"
        />
        <path {...line} d="M1.9 6.6h12.2" />
      </svg>
    </span>
  )
}
