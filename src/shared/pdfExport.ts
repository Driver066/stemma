import { EXPORT_THEMES, PAPER_APPEARANCES } from './exportColors'
import type { ExportTheme, PaperAppearance } from './exportColors'

/**
 * The choices for exporting a note to PDF: paper, margins, text, header and
 * footer, page breaks. They are set in the export dialog, which remembers
 * the last ones used in the settings.
 */

/** Custom document information field on PDFs exported with dark paper. */
export const PDF_PAPER_KEY = 'StemmaPaper'

export const PAGE_SIZES = ['A4', 'Letter', 'A5', 'A3', 'B5', 'Legal', 'custom'] as const
export type PageSize = (typeof PAGE_SIZES)[number]

/** Width and height of each named paper, in millimetres, upright. */
export const PAPER_MM: Record<Exclude<PageSize, 'custom'>, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
  A5: { width: 148, height: 210 },
  A3: { width: 297, height: 420 },
  B5: { width: 176, height: 250 },
  Legal: { width: 215.9, height: 355.6 }
}

export const MARGIN_PRESETS = ['none', 'narrow', 'normal', 'wide', 'custom'] as const
export type MarginPreset = (typeof MARGIN_PRESETS)[number]

export interface Margins {
  top: number
  right: number
  bottom: number
  left: number
}

/** The margins of each preset, in millimetres. */
export const PRESET_MARGINS: Record<Exclude<MarginPreset, 'custom'>, Margins> = {
  none: { top: 0, right: 0, bottom: 0, left: 0 },
  narrow: { top: 12, right: 12, bottom: 12, left: 12 },
  normal: { top: 18, right: 17, bottom: 20, left: 17 },
  wide: { top: 25, right: 30, bottom: 25, left: 30 }
}

export const PDF_FONTS = ['sans', 'serif'] as const
export type PdfFont = (typeof PDF_FONTS)[number]

const PAGE_BREAK = /^(?:\\newpage|\\pagebreak|<div\s[^>]*page-break-(?:after|before)[^>]*>\s*<\/div>)$/i

/** Explicit PDF breaks occupy a line of their own, even between two lines of prose. */
export function isPageBreak(line: string): boolean {
  return PAGE_BREAK.test(line.trim())
}

/** The headings that start a new page: none, each `#`, or each `#` and `##`. */
export const PAGE_BREAKS = ['none', 'h1', 'h2'] as const
export type PageBreak = (typeof PAGE_BREAKS)[number]

/**
 * What starts a problem in homework mode: each `##` heading, each problem
 * or exercise callout, each `#` heading, or, by `auto`, the first of these
 * the note has.
 */
export const PROBLEM_SPLITS = ['auto', 'h2', 'callout', 'h1'] as const
export type ProblemSplit = (typeof PROBLEM_SPLITS)[number]

/** Where homework mode prints the name, course and assignment: at the top of the first page, on a page of their own, or nowhere. */
export const HOMEWORK_COVERS = ['header', 'page', 'none'] as const
export type HomeworkCover = (typeof HOMEWORK_COVERS)[number]

export const PDF_LIMITS = {
  paper: { min: 50, max: 1000 },
  margin: { min: 0, max: 80 },
  scale: { min: 50, max: 200 },
  fontSize: { min: 7, max: 20 },
  lineHeight: { min: 1, max: 2.5 },
  template: 300,
  name: 120,
  css: 20000
} as const

export interface PdfExportOptions {
  pageSize: PageSize
  /** The paper of `custom`, in millimetres. */
  customWidth: number
  customHeight: number
  landscape: boolean
  margin: MarginPreset
  /** The margins of `custom`, in millimetres. */
  customMargins: Margins
  /** How large everything prints, in percent. */
  scale: number
  colorTheme: ExportTheme
  paperAppearance: PaperAppearance
  paperPattern: boolean
  font: PdfFont
  /** Size of the text, in points. */
  fontSize: number
  lineHeight: number
  /** Whether the file name is printed as a title above the text. */
  title: boolean
  /** Omit the extra file name when the note already starts with the same heading. */
  mergeMatchingTitle: boolean
  /** Whether the front matter is printed as a table under the title. */
  properties: boolean
  /**
   * The header and the footer of each page. `{title}`, `{page}`, `{pages}`
   * and `{date}` are filled in; `|` splits the line into left, middle and
   * right. Empty prints none.
   */
  header: string
  footer: string
  pageBreak: PageBreak
  /** Whether a `---` line starts a new page instead of drawing a line. */
  ruleBreaks: boolean
  /** Whether the PDF has bookmarks made from the headings. */
  outline: boolean
  endnotes: boolean
  /**
   * Whether the titles the app writes, such as a callout's that gives none
   * ("Problem", "Solution"), are in English rather than the interface's language.
   */
  englishLabels: boolean
  /** CSS added to the page, to change anything the choices do not cover. */
  css: string
  /** Whether the PDF opens in Stemma once written. */
  openAfter: boolean
  /**
   * Homework mode: each problem starts a page, the first page says who
   * hands it in, and the export lists the pages of each problem.
   */
  homework: boolean
  problemSplit: ProblemSplit
  cover: HomeworkCover
  /** The name printed when the note's front matter gives none. */
  studentName: string
}

export const DEFAULT_PDF_EXPORT: PdfExportOptions = {
  pageSize: 'A4',
  customWidth: 210,
  customHeight: 297,
  landscape: false,
  margin: 'normal',
  customMargins: { ...PRESET_MARGINS.normal },
  scale: 100,
  colorTheme: 'default',
  paperAppearance: 'white',
  paperPattern: false,
  font: 'sans',
  fontSize: 11,
  lineHeight: 1.6,
  title: true,
  mergeMatchingTitle: true,
  properties: false,
  header: '',
  footer: '{page} / {pages}',
  pageBreak: 'none',
  ruleBreaks: false,
  outline: true,
  endnotes: false,
  englishLabels: false,
  css: '',
  openAfter: false,
  homework: false,
  problemSplit: 'auto',
  cover: 'header',
  studentName: ''
}

function clamp(value: unknown, limits: { min: number; max: number }, fallback: number, step = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const rounded = Math.round(value / step) * step
  return Math.min(limits.max, Math.max(limits.min, Number(rounded.toFixed(2))))
}

function oneOf<T extends string>(choices: readonly T[], value: unknown, fallback: T): T {
  return choices.includes(value as T) ? (value as T) : fallback
}

function line(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length <= PDF_LIMITS.template ? value.replace(/[\r\n]+/g, ' ') : fallback
}

/** Turns anything, such as settings written by hand or by an older version, into valid choices. */
export function normalizePdfExport(raw: unknown, base: PdfExportOptions = DEFAULT_PDF_EXPORT): PdfExportOptions {
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const margins = (typeof input.customMargins === 'object' && input.customMargins !== null
    ? input.customMargins
    : {}) as Record<string, unknown>
  const margin = (side: keyof Margins): number =>
    clamp(margins[side], PDF_LIMITS.margin, base.customMargins[side], 0.5)
  const flag = (key: keyof PdfExportOptions, fallback: boolean): boolean =>
    typeof input[key] === 'boolean' ? (input[key] as boolean) : fallback
  const paperAppearance = oneOf(PAPER_APPEARANCES, input.paperAppearance, base.paperAppearance)
  const colorTheme = oneOf(EXPORT_THEMES, input.colorTheme, base.colorTheme)
  return {
    pageSize: oneOf(PAGE_SIZES, input.pageSize, base.pageSize),
    customWidth: clamp(input.customWidth, PDF_LIMITS.paper, base.customWidth, 0.1),
    customHeight: clamp(input.customHeight, PDF_LIMITS.paper, base.customHeight, 0.1),
    landscape: flag('landscape', base.landscape),
    margin: oneOf(MARGIN_PRESETS, input.margin, base.margin),
    customMargins: { top: margin('top'), right: margin('right'), bottom: margin('bottom'), left: margin('left') },
    scale: clamp(input.scale, PDF_LIMITS.scale, base.scale),
    // The original print styles only have white paper.
    colorTheme: colorTheme === 'default' && paperAppearance !== 'white' ? 'current' : colorTheme,
    paperAppearance,
    paperPattern: flag('paperPattern', base.paperPattern),
    font: oneOf(PDF_FONTS, input.font, base.font),
    fontSize: clamp(input.fontSize, PDF_LIMITS.fontSize, base.fontSize, 0.5),
    lineHeight: clamp(input.lineHeight, PDF_LIMITS.lineHeight, base.lineHeight, 0.05),
    title: flag('title', base.title),
    mergeMatchingTitle: flag('mergeMatchingTitle', base.mergeMatchingTitle),
    properties: flag('properties', base.properties),
    header: line(input.header, base.header),
    footer: line(input.footer, base.footer),
    pageBreak: oneOf(PAGE_BREAKS, input.pageBreak, base.pageBreak),
    ruleBreaks: flag('ruleBreaks', base.ruleBreaks),
    outline: flag('outline', base.outline),
    endnotes: flag('endnotes', base.endnotes),
    englishLabels: flag('englishLabels', base.englishLabels),
    css: typeof input.css === 'string' && input.css.length <= PDF_LIMITS.css ? input.css : base.css,
    openAfter: flag('openAfter', base.openAfter),
    homework: flag('homework', base.homework),
    problemSplit: oneOf(PROBLEM_SPLITS, input.problemSplit, base.problemSplit),
    cover: oneOf(HOMEWORK_COVERS, input.cover, base.cover),
    studentName:
      typeof input.studentName === 'string' && input.studentName.length <= PDF_LIMITS.name
        ? input.studentName.replace(/[\r\n]+/g, ' ')
        : base.studentName
  }
}

/** The paper as printed, in millimetres, turned for landscape. */
export function paperSize(options: PdfExportOptions): { width: number; height: number } {
  const upright =
    options.pageSize === 'custom'
      ? { width: options.customWidth, height: options.customHeight }
      : PAPER_MM[options.pageSize]
  return options.landscape ? { width: upright.height, height: upright.width } : { ...upright }
}

export function marginsOf(options: PdfExportOptions): Margins {
  return options.margin === 'custom' ? { ...options.customMargins } : { ...PRESET_MARGINS[options.margin] }
}

const MM_PER_INCH = 25.4

/** What Electron's printToPDF takes for the paper, margins and scale. */
export function printLayout(options: PdfExportOptions): {
  pageSize: { width: number; height: number }
  margins: Margins
  scale: number
  landscape: false
} {
  const paper = paperSize(options)
  const margins = marginsOf(options)
  const inches = (mm: number): number => mm / MM_PER_INCH
  return {
    // Turned already: Electron's own landscape would turn it again.
    pageSize: { width: inches(paper.width), height: inches(paper.height) },
    margins: {
      top: inches(margins.top),
      right: inches(margins.right),
      bottom: inches(margins.bottom),
      left: inches(margins.left)
    },
    scale: options.scale / 100,
    landscape: false
  }
}

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

/**
 * A header or footer line as the HTML Chromium prints in the margin of each
 * page. Returns null for an empty line. `{page}` and `{pages}` become the
 * page numbers Chromium fills in.
 */
export function marginTemplate(
  template: string,
  fill: { title: string; date: string },
  sides: { left: number; right: number },
  dark = false
): string | null {
  if (template.trim() === '') return null
  const part = (text: string): string =>
    escape(text.trim())
      .replace(/\{page\}/g, '<span class="pageNumber"></span>')
      .replace(/\{pages\}/g, '<span class="totalPages"></span>')
      .replace(/\{title\}/g, escape(fill.title))
      .replace(/\{date\}/g, escape(fill.date))
  const parts = template.split('|')
  const cell = (text: string, align: string): string =>
    `<div style="flex:1;text-align:${align};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${part(text)}</div>`
  const inner =
    parts.length === 1
      ? cell(parts[0], 'center')
      : cell(parts[0], 'left') + cell(parts[1] ?? '', 'center') + cell(parts.slice(2).join('|'), 'right')
  return (
    // Lined up with the text, but never at the very edge of the paper.
    `<div style="width:100%;box-sizing:border-box;display:flex;gap:8px;padding:0 ${Math.max(8, sides.right)}mm 0 ${Math.max(8, sides.left)}mm;` +
    (dark ? 'font-size:10px;color:#c1c5cf;print-color-adjust:exact;' : 'font-size:10px;color:#888;') +
    `font-family:system-ui,-apple-system,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif">${inner}</div>`
  )
}
