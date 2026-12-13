/**
 * PDFs for the tests, written out by hand: a line of text on each page,
 * links, and bookmarks.
 */

/** A link on a page of a test PDF: to another page, counted from 0, or to a web address. */
export type PdfLink = { rect: [number, number, number, number]; page: number } | { rect: [number, number, number, number]; uri: string }

/** A PDF with one line of text on each page, in a standard font that is not embedded. */
export function pdf(pages: string[], links: PdfLink[][] = [], bookmarks: Bookmark[] = []): Buffer {
  const objects: string[] = []
  const add = (body: string): number => objects.push(body)
  add('<< /Type /Catalog /Pages 2 0 R >>')
  add('') // the page list, filled in below
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  const kids: number[] = []
  // Pages come after their contents, so each page's number is known ahead.
  const pageNumbers = pages.map((_, index) => 4 + index * 2 + 1)
  pages.forEach((text, index) => {
    const stream = `BT /F1 24 Tf 72 700 Td (${text}) Tj ET`
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
    const annots = (links[index] ?? [])
      .map((link) => {
        const target = 'uri' in link ? `/A << /S /URI /URI (${link.uri}) >>` : `/Dest [${pageNumbers[link.page]} 0 R /XYZ 0 792 null]`
        return `<< /Type /Annot /Subtype /Link /Rect [${link.rect.join(' ')}] /Border [0 0 1] ${target} >>`
      })
      .join(' ')
    kids.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${content} 0 R${annots ? ` /Annots [${annots}]` : ''} >>`
      )
    )
  })
  if (bookmarks.length > 0) objects[0] = `<< /Type /Catalog /Pages 2 0 R /Outlines ${addBookmarks(objects, bookmarks, pageNumbers)} 0 R >>`
  objects[1] = `<< /Type /Pages /Kids [${kids.map((kid) => `${kid} 0 R`).join(' ')}] /Count ${kids.length} >>`
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, index) => {
    offsets.push(out.length)
    out += `${index + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) out += `${String(offset).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

/** A bookmark of a test PDF: its title, the page it leads to, counted from 0, and the bookmarks under it. */
export interface Bookmark {
  title: string
  page: number
  closed?: boolean
  items?: Bookmark[]
}

/** Adds the outline of `bookmarks` to `objects` and returns its object number. */
function addBookmarks(objects: string[], bookmarks: Bookmark[], pageNumbers: number[]): number {
  const add = (): number => objects.push('')
  const set = (number: number, body: string): void => {
    objects[number - 1] = body
  }
  const root = add()
  const level = (items: Bookmark[], parent: number): { first: number; last: number; count: number } => {
    const numbers = items.map(() => add())
    let count = 0
    items.forEach((item, index) => {
      const below = item.items?.length ? level(item.items, numbers[index]) : null
      count += 1 + (below && !item.closed ? below.count : 0)
      const links = [
        `/Parent ${parent} 0 R`,
        index > 0 ? `/Prev ${numbers[index - 1]} 0 R` : '',
        index < items.length - 1 ? `/Next ${numbers[index + 1]} 0 R` : '',
        below ? `/First ${below.first} 0 R /Last ${below.last} 0 R /Count ${item.closed ? -below.count : below.count}` : ''
      ]
      set(numbers[index], `<< /Title (${item.title}) ${links.filter(Boolean).join(' ')} /Dest [${pageNumbers[item.page]} 0 R /XYZ 0 792 null] >>`)
    })
    return { first: numbers[0], last: numbers[numbers.length - 1], count }
  }
  const top = level(bookmarks, root)
  set(root, `<< /Type /Outlines /First ${top.first} 0 R /Last ${top.last} 0 R /Count ${top.count} >>`)
  return root
}
