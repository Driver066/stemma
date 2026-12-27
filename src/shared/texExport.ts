import { labelsIn } from './equations'
import { createTranslator } from './i18n'
import type { Translate } from './i18n'
import { labFence, readLab } from './lab/session'
import { measurements } from './lab/report'
import type { Token } from 'markdown-it'
import { imageSize, isImage, resolveMarkdownAddress, resolveWikiTarget } from './links'
import type { WikiLink } from './links'
import { formatOf, noteParser, withoutHidden } from './noteMarkdown'
import { AUTO_FENCE, isPlotFence, plotFence } from './plot/messages'
import type { PlotFence } from './plot/messages'
import { isStatItem, readPlot } from './plot/read'
import { buildScene } from './plot/scene'
import { buildSolidScene } from './plot/solid'
import { valueTex } from './plot/svg'
import { sceneTikz } from './plot/tikz'
import { symbolLatex } from './symbolic'
import { baseName, parentDir } from './paths'
import { calloutEnvironments, EXPORT_MARK, hasCjk } from './texProfiles'
import { parseMathMacros, preambleLines } from './mathMacros'
import { isDiagramFence } from './diagram'
import { backgroundHex, textColorOf } from './textColors'
import type { TexProfile } from './texProfiles'

/**
 * A note as a LaTeX file, by the rules of an export profile: which class
 * and preamble, which command each level of heading becomes, how display
 * math and code are written, and which environment each kind of callout
 * becomes. The profiles are edited in the settings; the file is written
 * beside the note, ready to build.
 */

// ------------------------------------------------------------- Escaping

const SPECIAL: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '{': '\\{',
  '}': '\\}',
  $: '\\$',
  '&': '\\&',
  '#': '\\#',
  '%': '\\%',
  _: '\\_',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}',
  '<': '\\textless{}',
  '>': '\\textgreater{}',
  '|': '\\textbar{}'
}

/** Text as LaTeX prints it as it is. */
export function escapeTex(value: string): string {
  return value.replace(/[\\{}$&#%_^~<>|]/g, (char) => SPECIAL[char])
}

const functionSymbols: Record<string, string> = {
  'ℝ': '\\mathbb{R}', 'ℤ': '\\mathbb{Z}', '∅': '\\varnothing', '−': '-', '∞': '\\infty',
  '∖': '\\setminus', '∈': '\\in', '∪': '\\cup', '≥': '\\ge', '≠': '\\ne', '∣': '\\vert',
  '±': '\\pm', 'π': '\\pi', '√': '\\surd', '∛': '{}^3\\surd', '³': '^3', 'ᵏ': '^k',
  '↦': '\\mapsto', '∘': '\\circ'
}

/** Lab reports and their editable table copies use symbols unavailable
 * as plain text in pdfLaTeX. Only pass unformatted text here. */
function measurementText(text: string): string {
  return escapeTex(text).replace(/[ℝℤ∅−∞∖∈∪≥≠∣±π√∛³ᵏ↦∘]/g, ch => '$' + functionSymbols[ch] + '$')
    .replaceAll('θ₀', '$\\theta_0$')
    .replaceAll('μₛ', '$\\mu_s$').replaceAll('μₖ', '$\\mu_k$').replace(/[μµ]/g, '$\\mu$')
    .replaceAll('ω', '$\\omega$').replaceAll('ₜ', '$_t$').replaceAll('ᵣ', '$_r$')
    .replaceAll('φ', '$\\varphi$')
    .replaceAll('Kₘₐₓ', '$K_{\\max}$').replaceAll('Ṅ', '$\\dot N$').replaceAll('⁻¹', '$^{-1}$')
    .replaceAll('θ', '$\\theta$').replaceAll('λ', '$\\lambda$').replaceAll('ℓ', '$\\ell$')
    .replaceAll('Uᴄ', '$U_C$').replaceAll('₀', '$_0$').replaceAll('·', '$\\cdot$')
    .replaceAll('²', '$^2$').replaceAll('°', '$^\\circ$').replaceAll('Ω', '$\\Omega$')
    .replaceAll('Δ', '$\\Delta$').replaceAll('ₐ', '$_a$').replaceAll('ₑ', '$_e$')
}

/** A URL as an argument of `\href` or `\url`. */
function escapeUrl(url: string): string {
  return url.replace(/[\\#%{}]/g, (char) => '\\' + char)
}

/** Languages by the name `listings` knows them by. */
const LISTINGS: Record<string, string> = {
  python: 'Python',
  py: 'Python',
  c: 'C',
  cpp: 'C++',
  'c++': 'C++',
  cc: 'C++',
  java: 'Java',
  matlab: 'Matlab',
  octave: 'Octave',
  r: 'R',
  sql: 'SQL',
  bash: 'bash',
  sh: 'sh',
  shell: 'bash',
  tex: 'TeX',
  latex: 'TeX',
  html: 'HTML',
  xml: 'XML',
  fortran: 'Fortran',
  haskell: 'Haskell',
  ruby: 'Ruby',
  perl: 'Perl',
  go: 'Go'
}

// ------------------------------------------------------------ Conversion

export interface TexExportContext {
  translate?: Translate
  /** The note's workspace path. The LaTeX file is written beside it. */
  notePath: string
  /** Every file of the workspace, for pictures and links. */
  files: readonly string[]
  /** The title of a callout that does not give one. */
  calloutTitle(kind: string): string
  /** The user's own math commands from the settings, as written there; see mathMacros.ts. */
  macros?: string
  /** The values the note gives before a ```plot block, by the block's source, asked once for each block in order. */
  plotValues?(source: string): ReadonlyMap<string, number>
  /**
   * The picture made of the note's `index`th ```plot block, counted from 0
   * as `plotSources` lists them: its path from the LaTeX file. Null, or no
   * function, leaves the block as code where the profile wants pictures.
   */
  plotPicture?(index: number): string | null
}

/**
 * The name of the picture of a note's `index`th ```plot block, counted from
 * 0, beside its LaTeX: the LaTeX file's name, without what TeX cannot read
 * in a file name. `copy` numbers another name, where that one is taken.
 */
export function plotPictureName(stem: string, index: number, copy = 0): string {
  return `${stem.replace(/[%#{}\\^]/g, '_')}-plot-${index + 1}${copy > 0 ? `-${copy + 1}` : ''}.png`
}

/** The sources of a note's ```plot blocks, in the order the export meets them. */
export function plotSources(text: string): string[] {
  return plotFences(text).map(({ source }) => source)
}

/** A note's ```plot blocks with what their fences say (```plot3d, `local`), in the order the export meets them. */
export function plotFences(text: string): { source: string; fence: PlotFence }[] {
  const blocks: { source: string; fence: PlotFence }[] = []
  for (const token of noteParser().parse(withoutHidden(text), {})) {
    const fence = token.type === 'fence' ? plotFence(token.info) : null
    if (fence) blocks.push({ source: token.content.replace(/\n$/, ''), fence })
  }
  return blocks
}

/** `:=` as the `\coloneqq` of mathtools, which the editor shows it as. */
function mathTex(math: string): string {
  return math.replace(/:=\s*/g, (found) => `\\coloneqq${found.length > 2 ? found.slice(2) : ' '}`)
}

/** A color such as #2f7fe0 for xcolor's HTML model. */
const htmlColor = (hex: string): string => hex.slice(1).toUpperCase()

/** A CSS color for xcolor's HTML model: one from the menus, or `#rgb` and `#rrggbb`; null for others. */
function texColor(value: string): string | null {
  const css = value.trim()
  const listed = textColorOf(css)
  if (listed) return htmlColor(listed.light)
  if (/^#[0-9a-f]{6}$/i.test(css)) return htmlColor(css)
  if (/^#[0-9a-f]{3}$/i.test(css)) return htmlColor(`#${[...css.slice(1)].map((digit) => digit + digit).join('')}`)
  return null
}

/** The path of a workspace file as seen from a folder of the workspace. */
function relativePath(fromDir: string, to: string): string {
  const from = fromDir === '' || fromDir === '.' ? [] : fromDir.split('/')
  const target = to.split('/')
  let common = 0
  while (common < from.length && common < target.length - 1 && from[common] === target[common]) common++
  return [...from.slice(common).map(() => '..'), ...target.slice(common)].join('/')
}

/** Display math that is an environment of its own, such as `align`, goes in as it is. */
const OWN_ENVIRONMENT = /^\s*\\begin\{(align|alignat|flalign|gather|multline|equation|eqnarray)\*?\}/

// A colorbox cannot break across lines. Keep spaces between boxes, and give
// long runs without spaces break points between CJK words.
const cjkWords = new Intl.Segmenter('zh', { granularity: 'word' })

function highlightedText(text: string): string {
  return text.replace(/\S+/gu, (word) => {
    if (word.length <= 12 || !hasCjk(word)) return `\\hl{${escapeTex(word)}}`
    return Array.from(cjkWords.segment(word), ({ segment, index, isWordLike }) => {
      // A little flexible space helps TeX justify a line. Keep punctuation with the preceding word.
      const gap = index && isWordLike ? '\\hspace{0pt plus .15em minus .03em}' : ''
      return `${gap}\\hl{${escapeTex(segment)}}`
    }).join('')
  })
}

class Writer {
  hasHighlights = false
  private readonly callouts: Map<string, string>
  /** How many numbered lists the list being written is inside. */
  private enumerations = 0
  /** What markdown-it kept while parsing the note, such as its footnotes; parts parsed again share it. */
  env: Record<string, unknown> = {}
  /** The text of each footnote, by its number less one: the inline tokens of its paragraphs. */
  private readonly footnotes = new Map<number, Token[][]>()
  /** How many ```plot blocks have been met. */
  private plots = 0

  constructor(
    private readonly profile: TexProfile,
    private readonly context: TexExportContext,
    private readonly md: ReturnType<typeof noteParser>
  ) {
    this.callouts = calloutEnvironments(profile.callouts)
  }

  /** The tokens from `start` up to `end`, as blocks of LaTeX. */
  blocks(tokens: Token[], start: number, end: number): string {
    const out: string[] = []
    let index = start
    while (index < end) {
      const token = tokens[index]
      const close = token.nesting === 1 ? closeOf(tokens, index) : index
      const block = this.block(tokens, index, close)
      if (block !== '') out.push(block)
      index = close + 1
    }
    return out.join('\n\n')
  }

  private block(tokens: Token[], index: number, close: number): string {
    const token = tokens[index]
    switch (token.type) {
      case 'paragraph_open':
        return this.paragraph(tokens[index + 1])
      case 'heading_open': {
        const level = Number(token.tag.slice(1))
        const command = this.profile.headings[Math.min(level, this.profile.headings.length) - 1]?.trim() || 'paragraph'
        return `\\${command}${this.profile.numbered ? '' : '*'}{${this.inline(tokens[index + 1].children ?? [])}}`
      }
      case 'bullet_list_open':
      case 'ordered_list_open':
        return this.list(tokens, index, close)
      case 'blockquote_open':
        return this.quote(tokens, index, close)
      case 'fence': {
        const kind = labFence(token.info)
        if (kind) {
          const data = readLab(kind, token.content)
          if (data) {
            const t = this.context.translate ?? createTranslator('en')
            const title = t(`lab.${kind}`) + ' (' + t('lab.simulation') + ')'
            const rows = data.records.length ? data.records : [data.setup]
            // Wrap long rows and let large sets of measurements break across pages.
            const lines = rows.map((s, i) => {
              const { headers, values } = measurements(s, t)
              return `${i + 1}. ` + headers.map((h, j) => measurementText(h) + ' = ' + measurementText(values[j])).join(', ')
            })
            return ['\\textbf{' + escapeTex(title) + '}', ...lines].join('\n\n')
          }
        }
        // A commutative diagram goes as it is written, for the tikz-cd package.
        if (isDiagramFence(token.info)) return this.diagram(token.content)
        if (isPlotFence(token.info)) {
          const plot = this.plot(token.content.replace(/\n$/, ''), this.plots++, plotFence(token.info) ?? AUTO_FENCE)
          if (plot !== null) return plot
        }
        return this.code(token.content, token.info.trim().split(/\s+/)[0] ?? '')
      }
      case 'code_block':
        return this.code(token.content, token.info.trim().split(/\s+/)[0] ?? '')
      case 'math_block':
        return this.displayMath(token.content)
      case 'hr':
        return '\\par\\noindent\\rule{\\linewidth}{0.4pt}\\par'
      case 'table_open':
        return this.table(tokens, index, close)
      case 'html_block':
        return escapeTex(token.content.trim())
      case 'center_open':
        return `\\begin{center}\n${this.blocks(tokens, index + 1, close)}\n\\end{center}`
      default:
        return ''
    }
  }

  private paragraph(inline: Token | undefined): string {
    const children = inline?.children ?? []
    // A picture on its own is centred, as Obsidian shows it.
    const pictures = children.filter((child) => child.type !== 'softbreak' && !(child.type === 'text' && child.content.trim() === ''))
    if (pictures.length === 1 && this.isPicture(pictures[0])) {
      return `\\begin{center}\n${this.inline(pictures)}\n\\end{center}`
    }
    return this.inline(children)
  }

  private isPicture(token: Token): boolean {
    if (token.type === 'image') return true
    if (token.type !== 'wiki_embed') return false
    const { link } = token.meta as { link: WikiLink }
    const path = resolveWikiTarget(link.target, this.context.notePath, this.context.files)
    return path !== null && isImage(path)
  }

  private list(tokens: Token[], index: number, close: number): string {
    const ordered = tokens[index].type === 'ordered_list_open'
    const environment = ordered ? 'enumerate' : 'itemize'
    const items: string[] = []
    if (ordered) this.enumerations++
    let at = index + 1
    while (at < close) {
      const end = closeOf(tokens, at)
      if (tokens[at].type === 'list_item_open') {
        let body = this.blocks(tokens, at + 1, end)
        let label = ''
        // `- [ ] task` and `- [x] done` as boxes.
        const task = /^\[([ xX])\]\s+/.exec(body)
        if (task) {
          label = task[1] === ' ' ? '[$\\square$]' : '[$\\boxtimes$]'
          body = body.slice(task[0].length)
        }
        // A `[` right after `\item` would be taken for its label.
        if (label === '' && body.startsWith('[')) label = '{}'
        items.push(`\\item${label} ${indent(body)}`)
      }
      at = end + 1
    }
    if (ordered) this.enumerations--
    const start = ordered ? Number(tokens[index].attrGet('start') ?? 1) : 1
    // The counter of this depth of numbered list: enumi, enumii, and so on.
    const counter = `enum${'i'.repeat(Math.min(this.enumerations + 1, 4))}`
    const setStart = ordered && start !== 1 ? `\n\\setcounter{${counter}}{${start - 1}}` : ''
    return `\\begin{${environment}}${setStart}\n${items.join('\n')}\n\\end{${environment}}`
  }

  private quote(tokens: Token[], index: number, close: number): string {
    const paragraph = tokens[index + 1]
    const inline = tokens[index + 2]
    const callout =
      paragraph?.type === 'paragraph_open' && inline?.type === 'inline'
        ? /^\[!([^\]|]+)(?:\|[^\]]*)?\][+-]?[ \t]*([^\n]*)/.exec(inline.content)
        : null
    if (!callout) return `\\begin{quote}\n${this.blocks(tokens, index + 1, close)}\n\\end{quote}`

    const kind = callout[1].trim().toLowerCase()
    const given = callout[2].trim()
    // What follows the title line stays as the first paragraph. The tokens
    // of the note's own parse are used, so that footnotes keep their numbers.
    const children = inline.children ?? []
    const breakAt = children.findIndex((child) => child.type === 'softbreak' || child.type === 'hardbreak')
    const first = breakAt === -1 ? '' : this.inline(children.slice(breakAt + 1))
    const rest = this.blocks(tokens, closeOf(tokens, index + 1) + 1, close)
    const body = [first, rest].filter((part) => part !== '').join('\n\n')
    const titleTokens = withoutPrefix(breakAt === -1 ? children : children.slice(0, breakAt), callout[0].length - given.length)
    const title = !given
      ? ''
      : titleTokens
        ? this.inline(titleTokens).trim()
        : this.inline(this.md.parseInline(given, this.env)[0]?.children ?? [])
    const environment = this.callouts.get(kind)
    if (environment) {
      // In braces, so that a `]` in the title, as in $[0,1]$, does not end it.
      return `\\begin{${environment}}${title ? `[{${title}}]` : ''}\n${body}\n\\end{${environment}}`
    }
    const heading = title || escapeTex(this.context.calloutTitle(kind))
    return `\\begin{quote}\n\\textbf{${heading}}\\par\n${body}\n\\end{quote}`
  }

  private diagram(content: string): string {
    const source = content.trim()
    const body = /^\\begin\s*\{tikzcd\}/.test(source) ? source : `\\begin{tikzcd}\n${source}\n\\end{tikzcd}`
    return `\\[\n${body}\n\\]`
  }

  private code(content: string, language: string): string {
    const source = content.replace(/\n$/, '')
    const lang = language.toLowerCase()
    switch (this.profile.code) {
      case 'lstlisting': {
        const known = LISTINGS[lang]
        return `\\begin{lstlisting}${known ? `[language=${known}]` : ''}\n${source}\n\\end{lstlisting}`
      }
      case 'minted':
        return `\\begin{minted}{${/^[a-z0-9+#-]+$/.test(lang) ? lang : 'text'}}\n${source}\n\\end{minted}`
      default:
        return `\\begin{verbatim}\n${source}\n\\end{verbatim}`
    }
  }

  /**
   * A ```plot block as a picture or a TikZ drawing, centred, with a legend
   * when it draws more than one thing or uses values, as the PDF has it.
   * Null where it has nothing to draw or no picture was made of it.
   */
  private plot(source: string, index: number, fence: PlotFence): string | null {
    const spec = readPlot(source, this.context.plotValues?.(source) ?? new Map(), fence)
    if (spec.items.length === 0 && spec.solids.length === 0) return null
    // In three dimensions a picture, also where the others are TikZ; its legend as a flat plot's.
    const scene = spec.three ? buildSolidScene(spec) : buildScene(spec)
    let picture: string
    if (this.profile.plots === 'tikz' && !('box' in scene)) picture = sceneTikz(scene)
    else {
      const file = this.context.plotPicture?.(index)
      if (!file) return null
      picture = `\\includegraphics[width=${this.profile.imageWidth.trim() || '\\linewidth'}]{${texFileName(file)}}`
    }
    const entries: string[] = []
    if (spec.items.length > 1 || spec.solids.length > 1 || spec.items.some((item) => item.kind === 'area' || isStatItem(item)) || spec.params.length > 0 || spec.fromNote.length > 0) {
      for (const entry of scene.legend) {
        entries.push(`\\textcolor[HTML]{${htmlColor(entry.color)}}{\\rule[0.5ex]{1.2em}{1.2pt}}~$${mathTex(entry.latex)}$`)
      }
      for (const param of spec.params) entries.push(`$${symbolLatex(param.name)} = ${valueTex(param.value)}$`)
      for (const { name, value } of spec.fromNote) entries.push(`$${symbolLatex(name)} = ${valueTex(value)}$`)
    }
    const legend = entries.length > 0 ? `\n\n{\\small ${entries.join('\\quad\n')}}` : ''
    return `\\begin{center}\n${picture}${legend}\n\\end{center}`
  }

  private displayMath(raw: string): string {
    const content = mathTex(raw)
    const math = content.trim()
    if (OWN_ENVIRONMENT.test(math)) return math
    // A formula with a label is numbered, so that \eqref finds it (equations.ts).
    if (labelsIn(math).length > 0 && !/\\(?:notag|nonumber)(?![a-zA-Z])/.test(math)) {
      return `\\begin{equation}\n${math}\n\\end{equation}`
    }
    switch (this.profile.displayMath) {
      case 'equation':
      case 'equation*':
        return `\\begin{${this.profile.displayMath}}\n${math}\n\\end{${this.profile.displayMath}}`
      case 'dollars':
        return `$$\n${math}\n$$`
      default:
        return `\\[\n${math}\n\\]`
    }
  }

  private table(tokens: Token[], index: number, close: number): string {
    const rows: string[][] = []
    let aligns: string[] = []
    let row: string[] | null = null
    let functionTable = false
    for (let at = index; at < close; at++) {
      const token = tokens[at]
      if (token.type === 'tr_open') row = []
      else if (token.type === 'tr_close' && row) {
        rows.push(row)
        row = null
      } else if ((token.type === 'th_open' || token.type === 'td_open') && row) {
        const style = String(token.attrGet('style') ?? '')
        const align = /center/.test(style) ? 'c' : /right/.test(style) ? 'r' : 'l'
        if (rows.length === 0) aligns.push(align)
        const children = tokens[at + 1].children ?? []
        const plain = children.length === 1 && children[0].type === 'text'
        if (token.type === 'th_open' && plain && children[0].content === 'P ↦ Q') functionTable = true
        row.push(plain && (functionTable || token.type === 'th_open' || /^[\d.]+ Ω$/.test(children[0].content))
          ? measurementText(children[0].content) : this.inline(children))
      }
    }
    if (aligns.length === 0) aligns = ['l']
    const lines = rows.map((cells, number) => `${cells.join(' & ')} \\\\${number === 0 ? ' \\hline' : ''}`)
    return `\\begin{center}\n\\begin{tabular}{${aligns.join(' ')}}\n\\hline\n${lines.join('\n')}\n\\hline\n\\end{tabular}\n\\end{center}`
  }

  /** The children of an inline token, as LaTeX. */
  inline(children: Token[]): string {
    let out = ''
    let highlightDepth = 0
    const paint = (tex: string): string => highlightDepth ? `\\hl{${tex}}` : tex
    const text = (value: string): string => highlightDepth ? highlightedText(value) : escapeTex(value)
    for (const token of children) {
      const tag = formatOf(token)
      if (token.type === 'mark_open' || token.type === 'mark_close' || tag?.name === 'mark') {
        const closing = token.type === 'mark_close' || tag?.closing
        this.hasHighlights = true
        // Box the contents, leaving footnotes and line breaks outside the boxes.
        // For a fragment the enclosing document decides how to render the whole span.
        if (this.profile.standalone) highlightDepth += closing ? -1 : 1
        else out += closing ? '}' : '\\hl{'
        continue
      }
      switch (token.type) {
        case 'text':
          out += text(token.content)
          break
        case 'softbreak':
          out += this.profile.keepLineBreaks ? '\\\\\n' : '\n'
          break
        case 'hardbreak':
          out += '\\\\\n'
          break
        case 'strong_open':
          out += '\\textbf{'
          break
        case 'em_open':
          out += '\\emph{'
          break
        case 's_open':
          out += '\\sout{'
          break
        case 'strong_close':
        case 'em_close':
        case 's_close':
          out += '}'
          break
        case 'code_inline':
          out += paint(`\\texttt{${escapeTex(token.content)}}`)
          break
        case 'math_inline':
          out += paint(`$${mathTex(token.content)}$`)
          break
        case 'math_display':
          out += `\n${this.displayMath(token.content)}\n`
          break
        case 'link_open': {
          const href = String(token.attrGet('href') ?? '')
          // Links to the note's own files lead nowhere in the document: their text remains.
          out += /^(https?:|mailto:)/i.test(href) ? `\\href{${escapeUrl(href)}}{` : '{'
          break
        }
        case 'link_close':
          out += '}'
          break
        case 'image':
          out += this.picture(
            resolveMarkdownAddress(String(token.attrGet('src') ?? ''), this.context.notePath, this.context.files),
            token.content
          )
          break
        case 'wiki_link': {
          const { link } = token.meta as { link: WikiLink }
          out += text(link.alias || [link.target, link.heading].filter(Boolean).join(' › '))
          break
        }
        case 'wiki_embed': {
          const { link } = token.meta as { link: WikiLink }
          const path = resolveWikiTarget(link.target, this.context.notePath, this.context.files)
          out += path !== null && isImage(path) ? this.picture(path, link.alias) : text(link.alias || link.target)
          break
        }
        case 'html_inline':
          out += text(token.content)
          break
        case 'html_format':
          out += this.htmlFormat(token)
          break
        case 'hashtag':
          out += text(token.content)
          break
        case 'eq_ref':
          // LaTeX numbers the formulas itself.
          out += paint(token.content)
          break
        case 'footnote_ref':
          out += this.footnote(token)
          break
        case 'footnote_anchor':
          break
        default:
          if (token.children) out += this.inline(token.children)
          else out += text(token.content)
      }
    }
    return out
  }

  /** Formatting HTML, such as `<u>`, as the LaTeX command that looks the same. */
  private htmlFormat(token: Token): string {
    const tag = formatOf(token)
    if (!tag) return ''
    if (tag.name === 'br') return '\\\\\n'
    if (tag.closing) return '}'
    const command = HTML_COMMANDS[tag.name]
    if (command) return command
    // `<span style="color: …">` in its color, the light shade for one from the menus.
    const color = texColor(/(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(tag.style)?.[1] ?? '')
    const background = /(?:^|;)\s*background-color:\s*var\(--background-([\w-]+)\)/i.exec(tag.style)
    const shade = background && textColorOf(`var(--color-${background[1]})`)
    if (shade) return `\\colorbox[HTML]{${htmlColor(backgroundHex(shade.light))}}{`
    return color ? `\\textcolor[HTML]{${color}}{` : '{'
  }

  /**
   * Notes the text of each footnote, from the list that markdown-it-footnote
   * puts at the end of the tokens.
   */
  collectFootnotes(tokens: Token[]): void {
    let id: number | null = null
    for (const token of tokens) {
      if (token.type === 'footnote_open') {
        id = (token.meta as { id: number }).id
        this.footnotes.set(id, [])
      } else if (token.type === 'footnote_close') {
        id = null
      } else if (id !== null && token.type === 'inline') {
        this.footnotes.get(id)?.push(token.children ?? [])
      }
    }
  }

  /**
   * A footnote where it is referred to. The first reference carries the
   * text; later ones repeat its number.
   */
  private footnote(token: Token): string {
    const { id, subId } = token.meta as { id: number; subId?: number }
    const label = `stemma-fn-${id + 1}`
    if (subId) return `\\textsuperscript{\\ref{${label}}}`
    const text = (this.footnotes.get(id) ?? []).map((children) => this.inline(children).trim()).join('\\par ')
    return `\\footnote{${text}\\label{${label}}}`
  }

  /** `\includegraphics` for a workspace picture; its size in pixels as Obsidian gives it, in points. */
  private picture(path: string | null, sizeText: string | null): string {
    if (path === null) return ''
    const size = imageSize(sizeText)
    // Obsidian's pixels are CSS pixels, 0.75 of a point.
    const width = size ? `${Math.round(size.width * 0.75)}pt` : this.profile.imageWidth.trim()
    const options = width ? `[width=${width}]` : ''
    const file = relativePath(parentDir(this.context.notePath), path)
    // LaTeX cannot read such a name as a file name: a framed note says which picture is missing.
    if (/[%#{}\\]|\^\^/.test(file)) return `\\fbox{\\texttt{${escapeTex(file)}}}`
    return `\\includegraphics${options}{${texFileName(file)}}`
  }
}

/**
 * A file name as `\includegraphics` reads it. pdfLaTeX turns each letter
 * outside ASCII into a command, which breaks the name ("Missing
 * \endcsname inserted"), and `~`, `$`, `&` or `^` are not plain letters to
 * TeX: `\detokenize` hands over the bytes as they are, spaces included,
 * in pdfLaTeX, XeLaTeX and LuaLaTeX alike. Plain names are left plain.
 */
export function texFileName(file: string): string {
  return /^[A-Za-z0-9._\/:+=@,-]*$/.test(file) ? file : `\\detokenize{${file}}`
}

/**
 * Whether LaTeX made by an export puts Chinese, Japanese or Korean text on
 * the page. The names of pictures, which `\detokenize` hands over as they
 * are, and the comment that says where the file came from are not on it.
 */
export function typesetsCjk(tex: string): boolean {
  const shown = tex
    .split('\n')
    .filter((line) => !line.startsWith('%'))
    .join('\n')
    .replace(/\\detokenize\{[^}]*\}/g, '')
  return hasCjk(shown)
}

/**
 * The tokens of a line without its first `length` characters of text, as
 * a callout's title line without its `[!kind]`. Null if those characters
 * are not all plain text.
 */
function withoutPrefix(children: Token[], length: number): Token[] | null {
  let left = length
  const result: Token[] = []
  for (const token of children) {
    if (left === 0) {
      result.push(token)
      continue
    }
    if (token.type !== 'text') return null
    if (token.content.length <= left) {
      left -= token.content.length
      continue
    }
    const rest = Object.assign(Object.create(Object.getPrototypeOf(token)) as Token, token)
    rest.content = token.content.slice(left)
    left = 0
    result.push(rest)
  }
  return result
}

/** The LaTeX that opens what a formatting tag does to its text. */
const HTML_COMMANDS: Record<string, string> = {
  u: '\\underline{',
  ins: '\\underline{',
  s: '\\sout{',
  del: '\\sout{',
  strike: '\\sout{',
  b: '\\textbf{',
  strong: '\\textbf{',
  i: '\\emph{',
  em: '\\emph{',
  sub: '\\textsubscript{',
  sup: '\\textsuperscript{',
  small: '{\\small ',
  kbd: '\\texttt{'
}

/** The index of the token that closes the one at `index`. */
function closeOf(tokens: Token[], index: number): number {
  let depth = 0
  for (let at = index; at < tokens.length; at++) {
    depth += tokens[at].nesting
    if (depth === 0) return at
  }
  return tokens.length - 1
}

function indent(text: string): string {
  return text.replace(/\n(?=.)/g, '\n  ')
}

/** The note `text` as a LaTeX file, by `profile`. */
export function noteToTex(text: string, profile: TexProfile, context: TexExportContext): string {
  const md = noteParser()
  const env = {}
  const tokens = md.parse(withoutHidden(text), env)
  const writer = new Writer(profile, context, md)
  writer.env = env
  writer.collectFootnotes(tokens)
  let body = writer.blocks(tokens, 0, tokens.length)
  if (!profile.standalone && writer.hasHighlights) body = `\\providecommand{\\hl}[1]{#1}\n${body}`
  // A body for another file loads no packages: `:=` gets a stand-in, where that file has no mathtools.
  if (!profile.standalone && body.includes('\\coloneqq')) body = `\\providecommand{\\coloneqq}{\\mathrel{\\mathop:}=}\n${body}`
  const name = baseName(context.notePath).replace(/\.md$/i, '')
  const head: string[] = []
  if (profile.program) head.push(`% !TeX program = ${profile.program}`)
  head.push(
    `${EXPORT_MARK}${context.notePath} with the export profile "${profile.name}".`,
    '% Stemma checks for edits before replacing this file.'
  )
  if (!profile.standalone) return `${head.join('\n')}\n\n${body}\n`
  const options = profile.classOptions.trim()
  let preamble = profile.preamble.trim()
  // Chemistry written with mhchem needs its package, where the profile does not load it.
  const loads = (name: string): boolean =>
    new RegExp(String.raw`\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*\b${name}\b`).test(preamble)
  const add = (line: string): void => void (preamble = `${preamble}\n${line}`.trim())
  if (/\\(?:ce|pu)\s*\{/.test(body) && !loads('mhchem')) add('\\usepackage[version=4]{mhchem}')
  // What `:=`, plots and their legends use, where the profile does not load it.
  if (body.includes('\\coloneqq') && !loads('mathtools')) add('\\usepackage{mathtools}')
  const color = writer.hasHighlights || body.includes('\\textcolor[HTML]') || body.includes('\\colorbox[HTML]')
  if (color && !loads('xcolor') && !loads('tikz')) add('\\usepackage{xcolor}')
  if (body.includes('\\begin{tikzpicture}') && !loads('tikz')) add('\\usepackage{tikz}')
  if (body.includes('\\includegraphics') && !loads('graphicx')) add('\\usepackage{graphicx}')
  // Commutative diagrams written with `\begin{CD}` need amscd.
  if (/\\begin\s*\{CD\}/.test(body) && !loads('amscd')) add('\\usepackage{amscd}')
  // Diagrams from ```tikzcd blocks need tikz-cd.
  if (/\\begin\s*\{tikzcd\}/.test(body) && !loads('tikz-cd')) add('\\usepackage{tikz-cd}')
  // The user's own commands, where the profile does not define them itself.
  const macros = parseMathMacros(context.macros ?? '').macros.filter(
    (macro) => !new RegExp(`\\\\(?:newcommand|renewcommand|providecommand|DeclareMathOperator\\*?|def)\\s*\\{?\\${macro.name}(?![a-zA-Z])`).test(preamble)
  )
  if (macros.length > 0) preamble = `${preamble}\n% Your own math commands, from Stemma's settings.\n${preambleLines(macros)}`.trim()
  if (writer.hasHighlights) {
    // Keep a profile's own \hl (e.g. soul), and plain text in PDF bookmarks.
    const box = String.raw`{\setlength{\fboxsep}{0pt}\colorbox[HTML]{FFF3A3}{\rule[-.22em]{0pt}{1.05em}#1}}`
    const highlight = loads('hyperref') ? `\\texorpdfstring{${box}}{#1}` : box
    add(`\\providecommand{\\hl}[1]{${highlight}}`)
  }
  return [
    head.join('\n'),
    `\\documentclass${options ? `[${options}]` : ''}{${profile.documentClass.trim() || 'article'}}`,
    preamble,
    profile.title ? `\\title{${escapeTex(name)}}\n\\author{}\n\\date{}` : '',
    '\\begin{document}',
    profile.title ? '\\maketitle' : '',
    body,
    '\\end{document}',
    ''
  ]
    .filter((part, index, parts) => part !== '' || index === parts.length - 1)
    .join('\n\n')
}

/** Whether a file was made by an export, and may be replaced by another. */
export function isExported(text: string): boolean {
  return text.split('\n', 4).some((line) => line.startsWith(EXPORT_MARK))
}
