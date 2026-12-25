import { printLayout } from '../../../shared/pdfExport'
import type { PdfExportOptions } from '../../../shared/pdfExport'

/** A range up to a safe word boundary, without cutting a formula, picture or footnote marker. */
function cuts(block: HTMLElement): Range[] {
  const ranges: Range[] = []
  const add = (node: Node, offset: number): void => {
    const range = document.createRange()
    range.selectNodeContents(block)
    range.setEnd(node, offset)
    ranges.push(range)
  }
  if (block.matches('ul, ol, blockquote')) {
    for (let i = 1; i < block.childNodes.length; i++) {
      if (block.childNodes[i - 1].nodeType === Node.ELEMENT_NODE && block.childNodes[i].nextSibling) add(block, i)
    }
  } else if (block.matches('p')) {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
    const words = new Intl.Segmenter(undefined, { granularity: 'word' })
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (text.parentElement?.closest('sup, .katex, svg, math, code')) continue
      for (const word of words.segment(text.textContent ?? '')) {
        if (word.isWordLike && word.index) add(text, word.index)
      }
    }
  }
  return ranges
}

function newPage(note: HTMLElement, height: number) {
  const sheet = document.createElement('section')
  sheet.className = 'print-sheet'
  sheet.style.minHeight = height + 'px'
  const body = document.createElement('div')
  body.className = 'print-body'
  const footer = document.createElement('section')
  footer.className = 'footnotes'
  const list = document.createElement('ol')
  list.className = 'footnotes-list'
  footer.append(list)
  sheet.append(body, footer)
  note.append(sheet)
  return { sheet, body, footer, list }
}

interface PrintBlock {
  node: HTMLElement
  before: boolean
  after: boolean
}

/** Surface page boundaries inside a list or quotation before measuring sheets.
 * Range extraction preserves the enclosing markup on both sides of the break. */
function blocksOf(node: HTMLElement): PrintBlock[] {
  const style = getComputedStyle(node)
  let before = style.breakBefore === 'page'
  const after = style.breakAfter === 'page'
  const result: PrintBlock[] = []
  const breaks = [...node.querySelectorAll('.page-break, .homework-break, hr, h1, h2')].map((child) => {
    const css = getComputedStyle(child)
    return { child, before: css.breakBefore === 'page', after: css.breakAfter === 'page' }
  })
  for (const boundary of breaks) {
    const child = boundary.child
    if (!(boundary.before || boundary.after) || !node.contains(child)) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    if (boundary.before) range.setEndBefore(child)
    else range.setEndAfter(child)
    const head = node.cloneNode(false) as HTMLElement
    head.append(range.extractContents())
    head.querySelector('.page-break')?.remove()
    if (head.textContent?.trim() || head.querySelector('img, svg, table, hr')) {
      result.push({ node: head, before, after: true })
      node.removeAttribute('id')
      if (node instanceof HTMLOListElement) node.start += Math.max(0, head.children.length - 1)
    } else result.push({ node: document.createElement('div'), before, after: true })
    before = false
  }
  if (result.length === 0 || node.textContent?.trim() || node.querySelector('img, svg, table, hr')) {
    result.push({ node, before, after })
  }
  return result
}

/**
 * Chromium prints Markdown footnotes as endnotes. In page mode, measure the
 * rendered blocks and the notes they cite together, after fonts and images
 * have loaded. Leave ordinary documents to Chromium's own pagination.
 */
export function paginateFootnotes(note: HTMLElement, choices: PdfExportOptions): void {
  const section = note.querySelector(':scope > .footnotes')
  if (!section) return
  const notes = new Map([...section.querySelectorAll<HTMLLIElement>('.footnote-item')].map((n) => [n.id, n]))
  const { pageSize, margins, scale } = printLayout(choices)
  // Allow for conversion from CSS pixels to whole printer points.
  const height = Math.floor((pageSize.height - margins.top - margins.bottom) * 96 / scale) - 5
  const width = Math.floor((pageSize.width - margins.left - margins.right) * 96 / scale) - 3
  if (height < 60 || width < 60 || !notes.size) return
  note.style.width = width + 'px'
  section.remove()
  note.querySelector(':scope > .footnotes-sep')?.remove()
  const blocks = [...note.children].flatMap((node) => blocksOf(node as HTMLElement))
  note.replaceChildren()
  let page = newPage(note, height)
  const next = (): void => {
    if (page.body.childElementCount) page = newPage(note, height)
  }
  // Show a note once per sheet. Keep the original target on its first occurrence.
  const used = new Set<string>()
  const ids = (): Set<string> => new Set([...page.body.querySelectorAll<HTMLAnchorElement>('.footnote-ref a')]
    .map((link) => link.hash.slice(1)))
  const measure = (): boolean => {
    page.list.replaceChildren()
    for (const id of ids()) {
      const original = notes.get(id)
      if (!original) continue
      const item = original.cloneNode(true) as HTMLLIElement
      item.value = Number(id.slice(2))
      if (used.has(id)) item.removeAttribute('id')
      page.list.append(item)
    }
    page.footer.hidden = !page.list.childElementCount
    return page.sheet.getBoundingClientRect().height <= height + 0.1
  }
  const finish = (): void => {
    for (const id of ids()) used.add(id)
    next()
  }
  let force = false
  for (const { node, before, after } of blocks) {
    if (before || force) finish()
    force = after
    if (node.matches('.page-break')) continue
    page.body.append(node)
    while (!measure()) {
      // Fit the longest prefix that leaves room for its own notes. Ranges
      // preserve inline markup, including links, emphasis and reference ids.
      const head = node.cloneNode(false) as HTMLElement
      node.replaceWith(head)
      // Create the live ranges after detaching the original. Removing it
      // afterwards would collapse their endpoints to the parent.
      const choices = cuts(node)
      let low = 0
      let high = choices.length
      while (low < high) {
        const mid = Math.floor((low + high) / 2)
        head.replaceChildren(choices[mid].cloneContents())
        if (measure()) low = mid + 1
        else high = mid
      }
      const keep: Element[] = []
      if (low) {
        head.replaceChildren(choices[low - 1].extractContents())
        if (node instanceof HTMLOListElement) node.start += head.children.length
        node.removeAttribute('id')
      } else {
        head.remove()
        // Carry dangling headings to the following page unless they already
        // begin this sheet (in which case moving them would never make progress).
        let tail = page.body.lastElementChild
        while (tail?.matches('h1, h2, h3, h4')) {
          keep.unshift(tail)
          tail = tail.previousElementSibling
        }
        if (tail) keep.forEach((heading) => heading.remove())
        else keep.length = 0
        if (!page.body.childElementCount) {
          // Let the browser flow an indivisible oversized block across sheets.
          page.body.append(node)
          measure()
          break
        }
      }
      measure()
      finish()
      page.body.append(...keep, node)
    }
  }
}
