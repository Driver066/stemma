import { stringify } from 'yaml'

/**
 * Clipping a web page from the built-in browser into a note: the page's
 * main text (or what is selected in it) as Markdown, its pictures saved
 * beside it, its math as `$…$` again, and where and when it came from in
 * the note's properties, as Obsidian Web Clipper writes them.
 */

/** What the page script finds in the page. */
export interface PagePicked {
  /** The whole page, with each piece of math marked by `data-stemma-math` and what to drop by `data-stemma-drop`. */
  html: string
  /** What is selected in the page, marked the same way, or null. */
  selected: string | null
  /** The TeX of each piece of math marked, by its number. */
  maths: { tex: string; display: boolean }[]
  url: string
  /** The address relative links and pictures are read from, which a <base> of the page can change. */
  base?: string
  title: string
}

/**
 * Runs in the page itself, where MathJax's records of the TeX it typeset
 * can be read. It marks each piece of math with the TeX it was
 * typeset from, copies the page and what is selected, and takes the marks
 * off again. Plain JavaScript in a string, as it goes to the page as it is.
 */
export const PAGE_SCRIPT = String.raw`(() => {
  const maths = []
  const marked = []
  const mark = (element, tex, display) => {
    if (!element || typeof tex !== 'string' || !tex.trim()) return
    if (element.closest('[data-stemma-math]') || element.querySelector('[data-stemma-math]')) return
    element.setAttribute('data-stemma-math', String(maths.length))
    maths.push({ tex: tex, display: !!display })
    marked.push(element)
  }
  const drop = (element) => {
    if (!element || element.hasAttribute('data-stemma-drop')) return
    element.setAttribute('data-stemma-drop', '')
    marked.push(element)
  }
  // MathJax 3 and 4 keep each piece of math with its TeX.
  try {
    const doc = window.MathJax && window.MathJax.startup && window.MathJax.startup.document
    const items = doc && doc.math ? Array.from(doc.math) : []
    for (const item of items) {
      const name = item.inputJax && (item.inputJax.name || (item.inputJax.constructor && item.inputJax.constructor.NAME))
      if (item.typesetRoot && (!name || /tex/i.test(String(name)))) mark(item.typesetRoot, item.math, item.display)
    }
  } catch (error) {}
  // MathJax 2 leaves the TeX in a script after what it typeset.
  for (const script of document.querySelectorAll('script[type^="math/tex"]')) {
    const display = /mode\s*=\s*display/.test(script.type)
    const frame = script.id ? document.getElementById(script.id + '-Frame') : null
    const shown = frame ? frame.closest('.MathJax_Display, .MathJax_SVG_Display, .MathJax_MathML') || frame : null
    if (shown) {
      mark(shown, script.textContent, display)
      drop(script)
    } else {
      mark(script, script.textContent, display)
    }
  }
  for (const preview of document.querySelectorAll('.MathJax_Preview, mjx-assistive-mml, .MJX_Assistive_MathML')) drop(preview)
  // KaTeX keeps the TeX in an annotation.
  for (const katex of document.querySelectorAll('.katex')) {
    const annotation = katex.querySelector('annotation[encoding="application/x-tex"]')
    if (!annotation) continue
    const display = katex.closest('.katex-display')
    mark(display || katex, annotation.textContent, !!display)
  }
  // MathML with its TeX, as Wikipedia writes it.
  for (const math of document.querySelectorAll('math')) {
    const annotation = math.querySelector('annotation[encoding="application/x-tex"]')
    const tex = annotation ? annotation.textContent : math.getAttribute('alttext')
    if (!tex) continue
    const wiki = math.closest('.mwe-math-element')
    const display = math.getAttribute('display') === 'block' || !!(wiki && wiki.querySelector('.mwe-math-fallback-image-display'))
    mark(wiki || math, tex, display)
  }
  // Pictures of math that say their TeX.
  for (const image of document.querySelectorAll('img.mwe-math-fallback-image-inline, img.mwe-math-fallback-image-display, img.tex, img.latex, img[src*="latex.codecogs.com"]')) {
    const tex = image.getAttribute('alt')
    if (tex) mark(image, tex, image.classList.contains('mwe-math-fallback-image-display'))
  }
  let selected = null
  const selection = window.getSelection()
  if (selection && !selection.isCollapsed && selection.toString().trim()) {
    const box = document.createElement('div')
    for (let i = 0; i < selection.rangeCount; i++) box.appendChild(selection.getRangeAt(i).cloneContents())
    selected = box.innerHTML
  }
  const html = document.documentElement.outerHTML
  for (const element of marked) {
    element.removeAttribute('data-stemma-math')
    element.removeAttribute('data-stemma-drop')
  }
  return { html: html, selected: selected, maths: maths, url: location.href, base: document.baseURI, title: document.title }
})()`

/** The text that stands for a piece of math while the page becomes Markdown. */
export function mathMark(index: number): string {
  return `⟦stemma-math-${index}⟧`
}

const MARK = /⟦stemma-math-(\d+)⟧/g

/** Whether the brace that opens `text` is closed by its last character. */
function closesAtEnd(text: string): boolean {
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '\\') i++
    else if (c === '{') depth++
    else if (c === '}' && --depth === 0) return i === text.length - 1
  }
  return false
}

/** The TeX of a piece of math, ready to go between dollars. */
export function clippedTex(tex: string, display: boolean): string {
  let text = tex.trim()
  const wrapped = /^\{\\displaystyle\s*([\s\S]*)\}$/.exec(text)
  // Only when the first brace pairs with the last: not in {\displaystyle x}+{y}.
  if (wrapped && closesAtEnd(text)) text = wrapped[1].trim()
  text = text.replace(/^\\displaystyle\s*/, '')
  // Dollars inside a line end it: a line of math stays one line.
  return display ? text.replace(/\n{2,}/g, '\n') : text.replace(/\s*\n\s*/g, ' ')
}

/**
 * Puts the math back in place of its marks: in a line between `$`, on a
 * line of its own between `$$` lines, keeping the quote marks or list
 * indentation of the line it is in.
 */
export function restoreMath(markdown: string, maths: readonly { tex: string; display: boolean }[]): string {
  return markdown
    .split('\n')
    .map((line) => {
      const alone = /^((?:[ \t]*>)*[ \t]*(?:[-*+] |\d+[.)] )?[ \t]*)⟦stemma-math-(\d+)⟧[ \t]*$/.exec(line)
      if (alone) {
        const math = maths[Number(alone[2])]
        if (math?.display) {
          const prefix = alone[1]
          // Lines after the first are indented as the item's text is, under a list marker.
          const continued = prefix.replace(/[-*+] $|\d+[.)] $/, (marker) => ' '.repeat(marker.length))
          const body = clippedTex(math.tex, true)
            .split('\n')
            .map((text) => continued + text)
          return [`${prefix}$$`, ...body, `${continued}$$`].join('\n')
        }
      }
      return line.replace(MARK, (_whole, index: string) => {
        const math = maths[Number(index)]
        if (!math) return ''
        const tex = clippedTex(math.tex, false)
        return math.display ? `$$${tex}$$` : `$${tex}$`
      })
    })
    .join('\n')
}

/** A file name for the note of a page, from its title, or its site when it has none. */
export function clipFileName(title: string, url: string): string {
  let name = title
    // A colon or a bar separates parts of a title: "Chapter 3: Energy", "Page | Site".
    .replace(/\s*[:|]\s*/g, ' - ')
    .replace(/[\\/*?"<>#^[\]\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
  if (name.length > 100) name = name.slice(0, 100).trim()
  if (name === '') {
    try {
      name = new URL(url).hostname || 'Clipping'
    } catch {
      name = 'Clipping'
    }
  }
  return `${name}.md`
}

/** A date as YYYY-MM-DD in the computer's time zone. */
export function localDate(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export interface ClipInfo {
  title: string
  url: string
  author?: string | null
  /** When the page says it was published, as it says it. */
  published?: string | null
  description?: string | null
  created: Date
}

/** The properties at the top of a clipped note, in YAML front matter. */
export function clipFrontMatter(info: ClipInfo): string {
  const properties: Record<string, unknown> = { title: info.title, source: info.url }
  if (info.author?.trim()) properties.author = info.author.trim()
  const published = info.published ? /^\d{4}-\d{2}-\d{2}/.exec(info.published.trim())?.[0] : undefined
  if (published) properties.published = published
  properties.created = localDate(info.created)
  if (info.description?.trim()) properties.description = info.description.trim().replace(/\s+/g, ' ')
  properties.tags = ['clippings']
  return `---\n${stringify(properties, { lineWidth: 0 })}---\n`
}

/**
 * Markdown with no runs of empty lines and no spaces at line ends, outside
 * fenced code, which is left as it is. Two spaces before a line that goes on
 * are a hard line break, as from `<br>`, and are kept.
 */
export function tidyMarkdown(markdown: string): string {
  const lines = markdown.split('\n')
  const out: string[] = []
  let fence: string | null = null
  for (const [index, line] of lines.entries()) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence !== null) {
      out.push(line)
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) fence = null
      continue
    }
    if (marker && !(marker[0] === '`' && line.slice(line.indexOf(marker) + marker.length).includes('`'))) {
      fence = marker
      out.push(line.trimEnd())
      continue
    }
    const next = lines[index + 1]
    const hardBreak = / {2,}$/.test(line) && line.trim() !== '' && next !== undefined && next.trim() !== ''
    const tidy = hardBreak ? `${line.trimEnd()}  ` : line.trimEnd()
    if (tidy === '' && out.length > 0 && out[out.length - 1] === '') continue
    out.push(tidy)
  }
  return out.join('\n').replace(/^\n+|\s+$/g, '')
}

/** The name a picture of a page is saved by, from its address and type. */
export function pictureName(url: string, type: string, index: number): string {
  const extensions: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/svg+xml': 'svg',
    'image/avif': 'avif',
    'image/bmp': 'bmp'
  }
  const wanted = extensions[type.split(';')[0].trim().toLowerCase()]
  let stem = ''
  if (!url.startsWith('data:')) {
    try {
      const last = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '')
      stem = last.replace(/\.[A-Za-z0-9]{1,5}$/, '')
    } catch {
      stem = ''
    }
  }
  stem = stem.replace(/[#|^[\]\\/:*?"<>\u0000-\u001f\s]+/g, '-').replace(/^[-.]+|-+$/g, '').slice(0, 60)
  if (!stem) stem = `image-${index + 1}`
  const fromUrl = /\.([A-Za-z0-9]{1,5})(?:$|[?#])/.exec(url.startsWith('data:') ? '' : url)?.[1]?.toLowerCase()
  const extension = wanted ?? (fromUrl && /^(png|jpe?g|gif|webp|svg|avif|bmp)$/.test(fromUrl) ? fromUrl : 'png')
  return `${stem}.${extension}`
}
