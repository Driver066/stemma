import TurndownService from 'turndown'

/**
 * Turns the HTML of a clipped page into Markdown as Stemma and Obsidian
 * write it: ATX headings, `-` lists, fenced code with its language, GFM
 * tables, `~~` and `==`, and pictures as the links that `pictures` gives
 * for those saved with the note. A `$` of the page's text is escaped, so
 * that it is not taken for math.
 */

type Node = TurndownService.Node

/** The language of a code block, from the classes of its `pre` or `code`. */
function codeLanguage(node: Node): string {
  const code = node.nodeName === 'PRE' ? (node.querySelector('code') ?? node) : node
  const classes = `${(code as HTMLElement).className ?? ''} ${(node as HTMLElement).className ?? ''} ${
    (node.parentNode as HTMLElement | null)?.className ?? ''
  }`
  const found = /(?:^|\s)(?:language|lang|highlight-source|highlight-text|brush:?)-?([A-Za-z0-9+#_-]+)/.exec(classes)
  const language = found?.[1]?.toLowerCase() ?? ''
  return language === 'none' || language === 'plaintext' || language === 'text' ? '' : language
}

/** A table cell's text on one line, with its bars escaped. */
function cellText(content: string): string {
  return content
    .replace(/\n+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim()
}

function cellsOf(row: Element): Element[] {
  return Array.from(row.childNodes as unknown as ArrayLike<Element>).filter((cell) => cell.nodeName === 'TH' || cell.nodeName === 'TD')
}

export function clipToMarkdown(html: string | Node, pictures: ReadonlyMap<string, string> = new Map()): string {
  const service = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
    linkStyle: 'inlined'
  })
  const escape = service.escape.bind(service)
  service.escape = (text: string): string => escape(text).replace(/\$/g, '\\$')

  service.remove(['script', 'style', 'noscript', 'template', 'button', 'select', 'textarea'])

  service.addRule('picture', {
    filter: 'img',
    replacement(_content, node) {
      const element = node as HTMLImageElement
      const source = element.getAttribute('src') ?? ''
      const saved = pictures.get(source)
      if (saved) return saved
      if (!/^https?:\/\//i.test(source)) return ''
      const alt = (element.getAttribute('alt') ?? '').replace(/[[\]\n]/g, ' ').trim()
      return `![${alt}](${source.replace(/[()\s<>]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)})`
    }
  })

  service.addRule('codeBlock', {
    filter: (node) => node.nodeName === 'PRE',
    replacement(_content, node) {
      const text = (node.textContent ?? '').replace(/\n$/, '')
      // Longer than any run of backticks in the code, so that no line of it ends the block.
      const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length))
      const fence = '`'.repeat(Math.max(3, longest + 1))
      return `\n\n${fence}${codeLanguage(node)}\n${text}\n${fence}\n\n`
    }
  })

  service.addRule('strikethrough', {
    filter: (node) => /^(DEL|S|STRIKE)$/.test(node.nodeName),
    replacement: (content) => (content.trim() ? `~~${content}~~` : content)
  })

  service.addRule('highlight', {
    filter: ['mark'],
    replacement: (content) => (content.trim() ? `==${content}==` : content)
  })

  service.addRule('taskItem', {
    filter: (node) => node.nodeName === 'INPUT' && (node as HTMLInputElement).getAttribute('type') === 'checkbox' && node.parentNode?.nodeName === 'LI',
    replacement: (_content, node) => ((node as HTMLInputElement).hasAttribute('checked') ? '[x] ' : '[ ] ')
  })

  // List items with one space after the marker, as notes are written.
  service.addRule('listItem', {
    filter: 'li',
    replacement(content, node) {
      const parent = node.parentNode as HTMLElement | null
      let marker = '- '
      if (parent?.nodeName === 'OL') {
        const items = Array.from(parent.childNodes).filter((child) => child.nodeName === 'LI')
        const start = Number(parent.getAttribute('start') ?? '1')
        marker = `${(Number.isFinite(start) ? start : 1) + items.indexOf(node as ChildNode)}. `
      }
      const indent = ' '.repeat(marker.length)
      const body = content.replace(/^\n+/, '').replace(/\n+$/, '\n').replace(/\n(?=.)/g, `\n${indent}`)
      return marker + body + (node.nextSibling && !body.endsWith('\n') ? '\n' : '')
    }
  })

  service.addRule('tableCell', {
    filter: ['th', 'td'],
    replacement: (content) => ` ${cellText(content)} |`
  })

  service.addRule('tableRow', {
    filter: 'tr',
    replacement(content, node) {
      const row = node as HTMLTableRowElement
      let table: globalThis.Node | null = row.parentNode
      while (table && table.nodeName !== 'TABLE') table = table.parentNode
      const first = (table as HTMLTableElement | null)?.querySelector('tr')
      let line = `\n|${content}`
      // The first row is the head, as GFM wants one, whether or not it is of th.
      if (first === row) line += `\n|${cellsOf(row).map(() => ' --- |').join('')}`
      return line
    }
  })

  service.addRule('table', {
    filter: 'table',
    replacement: (content) => `\n\n${content.replace(/\n{2,}/g, '\n').trim()}\n\n`
  })

  // Parts of a table that only group its rows.
  service.addRule('tableSection', {
    filter: ['thead', 'tbody', 'tfoot'],
    replacement: (content) => content
  })

  service.addRule('caption', {
    filter: 'caption',
    replacement: (content) => (content.trim() ? `\n\n${content.trim()}\n\n` : '')
  })

  return service
    .turndown(html)
    .replace(/^(\s*- )\[([ x])\]\s+/gm, '$1[$2] ')
}
