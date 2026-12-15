import { PROBLEM_MARK } from '../../../shared/homework'
import type { HomeworkInfo } from '../../../shared/homework'
import type { HomeworkCover, ProblemSplit } from '../../../shared/pdfExport'

/** The kinds of callout that hold a problem. */
const PROBLEM_CALLOUTS = '[data-callout="problem"], [data-callout="exercise"]'
const HEADING = 'h1, h2, h3, h4, h5, h6'

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

/**
 * The name, course, assignment and date of a homework, printed at the top
 * of its first page or on a page of their own. The labels are English, as
 * the graders who read them mostly are. Empty fields are left out.
 */
export function coverHtml(info: HomeworkInfo, cover: HomeworkCover): string {
  if (cover === 'none') return ''
  const rows: [string, string | undefined][] = [
    ['Name', info.name],
    ['Course', info.course],
    ['Assignment', info.assignment],
    ['Date', info.date]
  ]
  const fields = rows
    .filter((row): row is [string, string] => row[1] !== undefined && row[1] !== '')
    .map(([label, value]) => `<div class="homework-field"><dt>${label}</dt><dd>${escape(value)}</dd></div>`)
    .join('')
  if (cover === 'page') {
    const title = info.assignment ? `<h1 class="homework-cover-title">${escape(info.assignment)}</h1>` : ''
    return `<section class="homework-cover" data-cover="page">${title}<dl>${fields}</dl></section>`
  }
  return fields ? `<section class="homework-cover" data-cover="header"><dl>${fields}</dl></section>` : ''
}

/** What the reader sees of an element, as plain text. */
function plainText(element: Element): string {
  const copy = element.cloneNode(true) as Element
  for (const extra of copy.querySelectorAll('.footnote-ref, svg, .katex-mathml')) extra.remove()
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/** Which of the note's elements start a problem, by the choice made: `auto` takes the first kind the note has. */
function problemStarts(blocks: HTMLElement[], split: ProblemSplit): HTMLElement[] {
  const h2 = blocks.filter((block) => block.tagName === 'H2')
  const callouts = blocks.filter((block) => block.matches(PROBLEM_CALLOUTS))
  // The note's own `#` title is not a problem.
  const h1 = blocks.filter((block) => block.tagName === 'H1' && !block.classList.contains('print-title'))
  const chosen =
    split === 'auto'
      ? h2.length > 0
        ? 'h2'
        : callouts.length > 0
          ? 'callout'
          : h1.length > 1
            ? 'h1'
            : null
      : split
  if (chosen === 'h2') return h2
  if (chosen === 'h1') return h1
  if (chosen !== 'callout') return []
  // A heading right above a problem goes with it, onto its page.
  return callouts.map((callout) => {
    const above = callout.previousElementSibling
    return above instanceof HTMLElement && above.matches(HEADING) && !above.classList.contains('print-title') ? above : callout
  })
}

function titleOf(start: HTMLElement): string {
  if (start.matches(HEADING)) return plainText(start)
  const title = start.querySelector(':scope > .callout-title')
  return title ? plainText(title) : ''
}

/** Whether an element is only the frame of the homework: its cover, the title, the properties, a `#` title or nothing. */
function isFrame(element: Element): boolean {
  return (
    element.matches('.homework-cover, .print-title, .print-properties, h1') ||
    (element.textContent?.trim() === '' && !element.querySelector('img, svg, canvas'))
  )
}

/**
 * Starts each problem of a laid-out note on a page of its own and marks
 * where it starts, for the main process to read the pages from the PDF.
 * The first problem stays on the first page when only the cover and the
 * title come before it. Returns the problems' titles, in order; a problem
 * without one is called by its number.
 */
export function layoutHomework(note: HTMLElement, split: ProblemSplit): string[] {
  const blocks = [...note.children].filter((child): child is HTMLElement => child instanceof HTMLElement)
  const starts = problemStarts(blocks, split)
  const titles = starts.map(titleOf)
  // Titles that are all the same, such as callouts that give none, are told apart by number.
  const same = titles.length > 1 && titles.every((title) => title === titles[0])
  starts.forEach((start, index) => {
    start.classList.add('homework-problem')
    const before = index > 0 || blocks.slice(0, blocks.indexOf(start)).some((block) => !isFrame(block))
    if (before) start.classList.add('homework-break')
    const mark = document.createElement('a')
    mark.className = 'homework-mark'
    mark.href = `${PROBLEM_MARK}${index + 1}`
    mark.setAttribute('aria-hidden', 'true')
    mark.tabIndex = -1
    start.prepend(mark)
  })
  return titles.map((title, index) => (title === '' || same ? `${title || 'Problem'} ${index + 1}`.trim() : title))
}
