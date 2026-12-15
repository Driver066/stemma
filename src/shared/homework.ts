import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRef, PDFString } from 'pdf-lib'
import { parse } from 'yaml'

/**
 * Homework mode of the PDF export: each problem starts a page, the first
 * page carries the student's name, the course and the assignment, and the
 * export says on which pages each problem is, as Gradescope asks when a
 * PDF is handed in.
 */

/** What the first page of a homework says about it, read from the note's front matter. */
export interface HomeworkInfo {
  name?: string
  course?: string
  assignment?: string
  date?: string
}

/** The keys of the front matter each field is read from, in order of preference, in lower case. */
export const HOMEWORK_KEYS: Record<keyof HomeworkInfo, readonly string[]> = {
  name: ['name', 'student', 'author', '姓名', '名字', '学生'],
  course: ['course', 'class', 'course number', '课程', '课号', '课'],
  assignment: ['assignment', 'homework', 'hw', 'problem set', 'pset', '作业', '作业号'],
  date: ['due', 'due date', 'date', '截止', '日期']
}

function shown(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'string') return value.trim() || undefined
  if (Array.isArray(value)) {
    const parts = value.map(shown).filter((part): part is string => part !== undefined)
    return parts.length > 0 ? parts.join(', ') : undefined
  }
  return undefined
}

/** The name, course, assignment and date the note's front matter gives, by any of their usual keys. */
export function readHomeworkInfo(text: string): HomeworkInfo {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (!match) return {}
  let data: unknown
  try {
    data = parse(match[1])
  } catch {
    return {}
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return {}
  const entries = new Map<string, unknown>()
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const normal = key.trim().toLowerCase().replace(/[_-]+/g, ' ')
    if (!entries.has(normal)) entries.set(normal, value)
  }
  const info: HomeworkInfo = {}
  for (const field of Object.keys(HOMEWORK_KEYS) as (keyof HomeworkInfo)[]) {
    for (const key of HOMEWORK_KEYS[field]) {
      const value = shown(entries.get(key))
      if (value !== undefined) {
        info[field] = value
        break
      }
    }
  }
  return info
}

/**
 * The address of the invisible link the print page puts at the start of
 * each problem. Chromium writes a link where it lands, so the PDF tells on
 * which page each problem starts; the links are taken out again before the
 * PDF is saved.
 */
export const PROBLEM_MARK = 'https://stemma.invalid/problem/'

/** A problem of an exported homework and its pages, counted from 1. */
export interface ProblemPages {
  title: string
  start: number
  end: number
}

function uriOf(document: PDFDocument, annotation: unknown): string | null {
  const dict = document.context.lookupMaybe(annotation as never, PDFDict)
  if (!dict || dict.get(PDFName.of('Subtype'))?.toString() !== '/Link') return null
  const action = document.context.lookupMaybe(dict.get(PDFName.of('A')) as never, PDFDict)
  const uri = action?.get(PDFName.of('URI'))
  if (uri instanceof PDFString || uri instanceof PDFHexString) return uri.decodeText()
  return null
}

/**
 * Finds the marks of the problems in a PDF printed by the homework mode
 * and takes them out. Resolves to the PDF without them and, for each
 * problem by its number, the page it starts on (from 1); a problem whose
 * mark is missing is left out. A PDF without marks comes back as it was.
 */
export async function takeProblemMarks(
  data: Uint8Array
): Promise<{ data: Uint8Array; starts: Map<number, number>; pages: number }> {
  const document = await PDFDocument.load(data, { updateMetadata: false })
  const pages = document.getPageCount()
  const starts = new Map<number, number>()
  let found = false
  document.getPages().forEach((page, index) => {
    const annotations = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray)
    if (!annotations) return
    for (let at = annotations.size() - 1; at >= 0; at--) {
      const uri = uriOf(document, annotations.get(at))
      if (uri === null || !uri.startsWith(PROBLEM_MARK)) continue
      found = true
      const number = Number(uri.slice(PROBLEM_MARK.length))
      if (Number.isInteger(number) && !starts.has(number)) starts.set(number, index + 1)
      const annotation = annotations.get(at)
      annotations.remove(at)
      // Gone from the file too, with its action, so that the address is nowhere in it.
      if (annotation instanceof PDFRef) {
        const action = document.context.lookupMaybe(annotation, PDFDict)?.get(PDFName.of('A'))
        if (action instanceof PDFRef) document.context.delete(action)
        document.context.delete(annotation)
      }
    }
    if (annotations.size() === 0) page.node.delete(PDFName.of('Annots'))
  })
  if (!found) return { data, starts, pages }
  return { data: await document.save(), starts, pages }
}

/**
 * The pages of each problem: from the page it starts on to the page before
 * the next one starts, the last to the end of the PDF. A problem whose
 * start is unknown is left out.
 */
export function problemRanges(titles: readonly string[], starts: ReadonlyMap<number, number>, pages: number): ProblemPages[] {
  const known = titles
    .map((title, index) => ({ title, start: starts.get(index + 1) }))
    .filter((problem): problem is { title: string; start: number } => problem.start !== undefined)
  return known.map((problem, index) => {
    const next = known[index + 1]
    // Two problems on one page, as when a problem is left empty: the page is both's.
    const end = next ? Math.max(problem.start, next.start - 1) : Math.max(problem.start, pages)
    return { title: problem.title, start: problem.start, end }
  })
}

/** The pages of a problem as text: `3` or `3–4`. */
export function pageSpan(problem: ProblemPages): string {
  return problem.start === problem.end ? String(problem.start) : `${problem.start}–${problem.end}`
}

/**
 * The table of problems and pages as plain text, a line each, to paste.
 * `words` say one page and several, with `{span}` where the pages go.
 */
export function problemTable(problems: readonly ProblemPages[], words: { page: string; pages: string }): string {
  return problems
    .map((problem, index) => {
      const label = problem.start === problem.end ? words.page : words.pages
      return `${index + 1}. ${problem.title}\t${label.replace('{span}', pageSpan(problem))}`
    })
    .join('\n')
}
