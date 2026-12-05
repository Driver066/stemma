/**
 * The export profiles of Markdown to LaTeX, as the settings keep them: see
 * texExport.ts for what each part does to a note.
 */

export const DISPLAY_MATH_STYLES = ['brackets', 'equation*', 'equation', 'dollars'] as const
export type DisplayMathStyle = (typeof DISPLAY_MATH_STYLES)[number]

export const CODE_STYLES = ['verbatim', 'lstlisting', 'minted'] as const
export type CodeStyle = (typeof CODE_STYLES)[number]

export const TEX_PROGRAMS = ['', 'pdflatex', 'xelatex', 'lualatex'] as const
export type TexProgram = (typeof TEX_PROGRAMS)[number]

export interface TexProfile {
  id: string
  name: string
  /** A whole document, with its preamble; or only the body, for `\input` into another. */
  standalone: boolean
  /** Written as `% !TeX program = ...` at the top, so that a build uses it. Empty for the settings' engine. */
  program: TexProgram
  documentClass: string
  classOptions: string
  /** What goes between `\documentclass` and `\begin{document}`: packages, theorems, macros. */
  preamble: string
  /** The note's name as `\title`, with `\maketitle`. */
  title: boolean
  /** The command for each level of heading, from `#` on. */
  headings: string[]
  /** `\section` rather than `\section*`. */
  numbered: boolean
  displayMath: DisplayMathStyle
  code: CodeStyle
  /** Line breaks inside a paragraph are kept as `\\`, as Obsidian shows them, or joined. */
  keepLineBreaks: boolean
  /** The width of a picture that gives none, such as `0.8\linewidth`. */
  imageWidth: string
  /** The environment of each kind of callout, one `kind: environment` a line; others become quotes. */
  callouts: string
}

/** Chinese, Japanese or Korean characters, including their full-width punctuation. */
const CJK = /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/

export const hasCjk = (text: string): boolean => CJK.test(text)

/**
 * A note without the names of the files it links to and takes in, which
 * the LaTeX names but does not show: a picture called `图 1.png` puts no
 * Chinese on the page. The words of a link stay.
 */
export function withoutFileNames(markdown: string): string {
  return markdown
    .replace(/!\[\[[^\]\n]*\]\]/g, '')
    .replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, '')
    .replace(/(\[[^\]\n]*\])\([^)\n]*\)/g, '$1')
}

/**
 * Whether a document made with `profile` can show Chinese, Japanese or
 * Korean text. Without a package for it, such as ctex, XeLaTeX leaves the
 * characters out and pdfLaTeX stops. Only the body is up to the document
 * that takes it in.
 */
export function handlesCjk(profile: TexProfile): boolean {
  if (!profile.standalone) return true
  return /ctex|xeCJK|CJK|luatexja|kotex/i.test(`${profile.documentClass}\n${profile.classOptions}\n${profile.preamble}`)
}

/** The first line of the comment that says a file was made by an export, and may be made again. */
export const EXPORT_MARK = '% Made by Stemma from '

const THEOREMS_EN = String.raw`\theoremstyle{plain}
\newtheorem{theorem}{Theorem}
\newtheorem{lemma}[theorem]{Lemma}
\newtheorem{proposition}[theorem]{Proposition}
\newtheorem{corollary}[theorem]{Corollary}
\theoremstyle{definition}
\newtheorem{definition}{Definition}
\newtheorem{example}{Example}
\theoremstyle{remark}
\newtheorem*{remark}{Remark}`

const THEOREMS_ZH = String.raw`\theoremstyle{plain}
\newtheorem{theorem}{定理}
\newtheorem{lemma}[theorem]{引理}
\newtheorem{proposition}[theorem]{命题}
\newtheorem{corollary}[theorem]{推论}
\theoremstyle{definition}
\newtheorem{definition}{定义}
\newtheorem{example}{例}
\theoremstyle{remark}
\newtheorem*{remark}{注}
\renewcommand{\proofname}{证明}`

const PACKAGES = String.raw`\usepackage{amsmath,amssymb,amsthm}
\usepackage{graphicx}
\usepackage{listings}
% Strike-through, where ulem is installed.
\IfFileExists{ulem.sty}{\usepackage[normalem]{ulem}}{}
\providecommand{\sout}[1]{#1}
\usepackage{hyperref}
\lstset{basicstyle=\ttfamily\small,breaklines=true,columns=fullflexible}`

const CALLOUTS = [
  'theorem: theorem',
  'lemma: lemma',
  'proposition: proposition',
  'corollary: corollary',
  'definition: definition',
  'example: example',
  'proof: proof',
  'remark: remark',
  'note: remark'
].join('\n')

const HEADINGS = ['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph', 'subparagraph']

export const DEFAULT_TEX_PROFILES: readonly TexProfile[] = [
  {
    id: 'article',
    name: 'Article',
    standalone: true,
    program: '',
    documentClass: 'article',
    classOptions: '11pt,a4paper',
    preamble: PACKAGES + '\n\n' + THEOREMS_EN,
    title: true,
    headings: HEADINGS,
    numbered: true,
    displayMath: 'brackets',
    code: 'lstlisting',
    keepLineBreaks: true,
    imageWidth: '0.8\\linewidth',
    callouts: CALLOUTS
  },
  {
    id: 'ctex',
    name: '中文文章（ctex）',
    standalone: true,
    program: 'xelatex',
    documentClass: 'ctexart',
    classOptions: 'zihao=-4,a4paper',
    preamble: PACKAGES + '\n\n' + THEOREMS_ZH,
    title: true,
    headings: HEADINGS,
    numbered: true,
    displayMath: 'brackets',
    code: 'lstlisting',
    keepLineBreaks: true,
    imageWidth: '0.8\\linewidth',
    callouts: CALLOUTS
  }
]

const text = (value: unknown, fallback: string): string => (typeof value === 'string' ? value : fallback)
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback)
const oneOf = <T extends string>(choices: readonly T[], value: unknown, fallback: T): T =>
  choices.includes(value as T) ? (value as T) : fallback

/** A profile as stored, with what is missing or wrong in it taken from `base`. */
export function normalizeTexProfile(raw: unknown, base: TexProfile = DEFAULT_TEX_PROFILES[0]): TexProfile {
  const input = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const headings = Array.isArray(input.headings)
    ? input.headings.filter((heading): heading is string => typeof heading === 'string').slice(0, 6)
    : base.headings
  return {
    id: text(input.id, base.id).trim() || base.id,
    name: text(input.name, base.name),
    standalone: flag(input.standalone, base.standalone),
    program: oneOf(TEX_PROGRAMS, input.program, base.program),
    documentClass: text(input.documentClass, base.documentClass),
    classOptions: text(input.classOptions, base.classOptions),
    preamble: text(input.preamble, base.preamble),
    title: flag(input.title, base.title),
    headings,
    numbered: flag(input.numbered, base.numbered),
    displayMath: oneOf(DISPLAY_MATH_STYLES, input.displayMath, base.displayMath),
    code: oneOf(CODE_STYLES, input.code, base.code),
    keepLineBreaks: flag(input.keepLineBreaks, base.keepLineBreaks),
    imageWidth: text(input.imageWidth, base.imageWidth),
    callouts: text(input.callouts, base.callouts)
  }
}

/** Stored profiles, each with an id of its own; the built-in ones if there are none. */
export function normalizeTexProfiles(raw: unknown): TexProfile[] {
  if (!Array.isArray(raw)) return DEFAULT_TEX_PROFILES.map((profile) => ({ ...profile }))
  const profiles: TexProfile[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const id = (item as { id?: unknown }).id
    const base = DEFAULT_TEX_PROFILES.find((profile) => profile.id === id) ?? DEFAULT_TEX_PROFILES[0]
    const profile = normalizeTexProfile(item, base)
    if (profiles.some((other) => other.id === profile.id)) continue
    profiles.push(profile)
  }
  return profiles.length > 0 ? profiles : DEFAULT_TEX_PROFILES.map((profile) => ({ ...profile }))
}

/** `kind: environment` lines, by kind in lower case. */
export function calloutEnvironments(lines: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const line of lines.split(/\r?\n/)) {
    const match = /^\s*([^:#]+?)\s*:\s*([A-Za-z@*]*)\s*$/.exec(line)
    if (match) map.set(match[1].toLowerCase(), match[2])
  }
  return map
}
