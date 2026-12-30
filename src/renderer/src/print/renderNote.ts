import katex from '../katex'
import { parse } from 'yaml'
import type { StateCore, Token } from 'markdown-it'
import { workspaceFileUrl } from '../../../shared/api'
import { QED_KINDS, endsWithQed } from '../../../shared/calloutTypes'
import { createTranslator } from '../../../shared/i18n'
import type { Translate } from '../../../shared/i18n'
import { typesetDefinitions } from '../../../shared/formulas/latex'
import { isTexReference, planEquations, referenceText, resolveReferences } from '../../../shared/equations'
import { isDrawing } from '../../../shared/drawing'
import { attachmentFileName } from '../../../shared/notebook'
import { imageSize, isImage, isStructureFile, resolveMarkdownAddress, resolveWikiTarget } from '../../../shared/links'
import { isSmilesFence, readSmilesBlock } from '../../../shared/chemistry/smiles'
import { chemBlockHtml, chemBlockKind } from '../chemistry/chemBlocks'
import { labFence, readLab } from '../../../shared/lab/session'
import { labMarkdown } from '../../../shared/lab/report'
import type { WikiLink } from '../../../shared/links'
import { formatOf, noteParser, pageBreak, withoutHidden } from '../../../shared/noteMarkdown'
import type { FormatTag } from '../../../shared/noteMarkdown'
import { diagramHtml, isDiagramFence, readDiagram } from '../../../shared/diagram'
import { plotFence, plotProblemText } from '../../../shared/plot/messages'
import { fitCaption, fitSource } from '../../../shared/tableFit'
import { isStatItem, readPlot } from '../../../shared/plot/read'
import type { PlotSpec } from '../../../shared/plot/read'
import { buildScene, themedPlotColor } from '../../../shared/plot/scene'
import { sceneSvg, valueTex } from '../../../shared/plot/svg'
import { buildSolidScene } from '../../../shared/plot/solid'
import { solidSvg } from '../../../shared/plot/solidDraw'
import { symbolLatex } from '../../../shared/symbolic'

/**
 * A note as HTML, for printing and export to PDF: Markdown as Obsidian
 * reads it, with math set by KaTeX, callouts as boxes, wiki links as their
 * text and embedded pictures shown. Single line breaks are kept, as in
 * Obsidian; front matter and `%%comments%%` are left out.
 */

export interface RenderContext {
  /** The note's workspace-relative path, for resolving links and pictures. */
  notePath: string
  /** Every file of the workspace. */
  files: readonly string[]
  /** How a kind of callout looks: a color name and an SVG path for its icon. */
  calloutLook(kind: string): { color: string; icon: string }
  /** The title of a callout that does not give one. */
  calloutTitle(kind: string): string
  /** Keep the targets of typeset links for hover previews in the editor. */
  previewLinks?: boolean
  /** Source positions and controls belong only to user-authored Markdown cells. */
  interactiveCell?: boolean
  /** Match the editing layout only in the live, user-authored cell. */
  liveCell?: boolean
  /** The picture of an `attachment:` address, for a notebook's Markdown cell. */
  attachment?(name: string): string | null
  /**
   * The values the note gives before a ```plot block, by the block's source
   * (asked once for each block, in order), for the block to use.
   */
  plotValues?(source: string): ReadonlyMap<string, number>
  /** Words in the interface language, for what chemistry blocks work out; English when not given. */
  translate?: Translate
  /**
   * What references show, by label, when the text is part of a note, such as
   * one table of it; otherwise the text's own display math is numbered.
   */
  equationLabels?: ReadonlyMap<string, string>
  /** With those labels: the text's display formulas in order, numbered as in the note. */
  equationDisplay?: readonly string[]
  /** Duplicate equation labels defined in this cell. The first definition wins. */
  repeatedLabels?: ReadonlySet<string>
}

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

function tex(source: string, displayMode: boolean): string {
  return katex.renderToString(typesetDefinitions(source), { displayMode, throwOnError: false, output: 'html', strict: false, trust: false })
}

function imageTag(url: string, alt: string, sizeText: string | null): string {
  const size = imageSize(sizeText)
  const style = size ? ` style="width:${size.width}px${size.height ? `;height:${size.height}px` : ''}"` : ''
  return `<img src="${escape(url)}" alt="${escape(alt)}"${style}>`
}

/**
 * A structure file's picture, drawn by fillStructures once the HTML is on
 * the page, since Indigo draws it in a worker.
 */
function structureTag(path: string, alt: string, sizeText: string | null): string {
  const size = imageSize(sizeText)
  const style = size ? ` style="width:${size.width}px"` : ''
  return `<img class="structure-picture" data-structure-file="${escape(path)}" alt="${escape(alt)}"${style}>`
}

/** A drawing's picture, drawn by fillStructures (with Excalidraw) once the HTML is on the page. */
function drawingTag(path: string, alt: string, sizeText: string | null): string {
  const size = imageSize(sizeText)
  const style = size ? ` style="width:${size.width}px"` : ''
  return `<img class="drawing-picture" data-drawing-file="${escape(path)}" alt="${escape(alt)}"${style}>`
}

/** A ```smiles block as its pictures, drawn by fillStructures as structure files are. */
export function smilesFigure(source: string): string {
  const figures = readSmilesBlock(source).map(
    (line) =>
      `<figure class="smiles-figure"><img class="structure-picture" data-smiles="${escape(line.smiles)}" alt="${escape(line.name || line.smiles)}">` +
      (line.name ? `<figcaption>${escape(line.name)}</figcaption>` : '') +
      '</figure>'
  )
  return `<div class="smiles-block">${figures.join('')}</div>
`
}

// --------------------------------------------------------------- Callouts

/** Turns quotes that start with `[!kind]` into callout boxes. */
function callouts(context: RenderContext) {
  return (state: StateCore): void => {
    const tokens = state.tokens
    for (let index = 0; index < tokens.length; index++) {
      const open = tokens[index]
      if (open.type !== 'blockquote_open') continue
      const paragraph = tokens[index + 1]
      const inline = tokens[index + 2]
      if (paragraph?.type !== 'paragraph_open' || inline?.type !== 'inline') continue
      const match = /^\[!([^\]|]+)(?:\|[^\]]*)?\]([+-]?)[ \t]*([^\n]*)/.exec(inline.content)
      if (!match) continue
      const kind = match[1].trim().toLowerCase()
      const look = context.calloutLook(kind)
      const title = match[3].trim() || context.calloutTitle(kind)
      const fold = context.interactiveCell && match[2]
      open.tag = fold ? 'details' : 'div'
      if (fold === '+') open.attrSet('open', '')
      if (/^#[0-9a-f]{6}$/i.test(look.color)) {
        // A color of the user's own.
        open.attrSet('class', 'callout')
        open.attrSet('style', `--callout-color: ${look.color}`)
      } else {
        open.attrSet('class', `callout callout-${look.color}`)
      }
      open.attrSet('data-callout', kind)
      // The quote's closing tag, at the same depth.
      let depth = 0
      for (let close = index; close < tokens.length; close++) {
        if (tokens[close].type === 'blockquote_open') depth++
        else if (tokens[close].type === 'blockquote_close' && --depth === 0) {
          tokens[close].tag = open.tag
          break
        }
      }
      // A proof ends with ∎ unless it already has one.
      if (QED_KINDS.has(kind) && open.map) {
        const source = state.src.split('\n').slice(open.map[0], open.map[1]).join('\n')
        if (!endsWithQed(source)) open.attrJoin('class', 'callout-qed')
      }
      const heading = new state.Token('html_block', '', 0)
      const tag = fold ? 'summary' : 'div'
      heading.content =
        `<${tag} class="callout-title"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">` +
        `<path d="${escape(look.icon)}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>` +
        `<span>${state.md.renderInline(title, state.env)}</span></${tag}>\n`
      // What follows the title line stays as the first paragraph.
      const newline = inline.content.indexOf('\n')
      if (newline === -1) {
        tokens.splice(index + 1, 3, heading)
      } else {
        if (context.liveCell && paragraph.map) paragraph.map = [paragraph.map[0] + 1, paragraph.map[1]]
        inline.content = inline.content.slice(newline + 1)
        inline.children = []
        state.md.inline.parse(inline.content, state.md, state.env, inline.children)
        tokens.splice(index + 1, 0, heading)
      }
    }
  }
}

/** `- [ ] task` and `- [x] done` as boxes. */
function taskLists(state: StateCore, sourceLines?: number[]): void {
  for (let index = 2; index < state.tokens.length; index++) {
    const inline = state.tokens[index]
    if (inline.type !== 'inline' || state.tokens[index - 2]?.type !== 'list_item_open') continue
    const match = /^\[([ xX])\]\s/.exec(inline.content)
    const first = inline.children?.[0]
    if (!match || !first || first.type !== 'text') continue
    first.content = first.content.slice(match[0].length)
    const box = new state.Token('html_inline', '', 0)
    const line = inline.map && sourceLines?.[inline.map[0]]
    const attrs = line ? `data-task-line="${line}" aria-label="${escape(inline.content.slice(match[0].length))}"` : 'disabled'
    box.content = `<input type="checkbox" ${attrs}${match[1] === ' ' ? '' : ' checked'}> `
    inline.children!.unshift(box)
    state.tokens[index - 2].attrSet('class', 'task')
  }
}

// ------------------------------------------------- Tags, HTML, footnotes

function obsidianRules(md: ReturnType<typeof noteParser>, liveCell = false): void {
  md.renderer.rules.hashtag = (tokens, index) => `<span class="tag">${escape(tokens[index].content)}</span>`
  md.renderer.rules.html_format = (tokens, index) => {
    const { name, closing, style, written } = formatOf(tokens[index]) as FormatTag
    if (name === 'br') return liveCell ? `<br data-cell-break="${escape(written)}">` : '<br>'
    // Every tag is written as a span: only its look is kept.
    if (closing) return '</span>'
    return style ? `<span style="${escape(style)}">` : '<span>'
  }
  // Footnotes are numbered as Obsidian numbers them, without brackets or a way back.
  md.renderer.rules.footnote_caption = (tokens, index) => String(Number((tokens[index].meta as { id: number }).id) + 1)
  md.renderer.rules.footnote_anchor = () => ''
}

// ------------------------------------------------------------------ Plots

/**
 * A ```plot block as its picture, with a legend when it draws more than one
 * thing or uses values: its sliders' and those `known` from the note.
 */
function plotFigure(spec: PlotSpec, source: string): string | null {
  // A block with nothing to draw stays its text.
  if (spec.items.length === 0 && spec.solids.length === 0) return null
  // In three dimensions, as first seen.
  const scene = spec.three ? buildSolidScene(spec) : buildScene(spec)
  const link = fitSource(source.split('\n', 1)[0])
  const legend =
    spec.items.length > 1 || spec.solids.length > 1 || spec.items.some((item) => item.kind === 'area' || isStatItem(item)) || spec.params.length > 0 || spec.fromNote.length > 0
      ? `<figcaption class="plot-legend">` +
        (link ? `<span class="plot-legend-param">${escape(fitCaption(link))}</span>` : '') +
        scene.legend.map((entry) => `<span class="plot-legend-item" style="--plot-color: ${themedPlotColor(entry.color)}">${tex(entry.latex, false)}</span>`).join('') +
        spec.params.map((param) => `<span class="plot-legend-param">${tex(`${symbolLatex(param.name)} = ${valueTex(param.value)}`, false)}</span>`).join('') +
        spec.fromNote.map(({ name, value }) => `<span class="plot-legend-param">${tex(`${symbolLatex(name)} = ${valueTex(value)}`, false)}</span>`).join('') +
        `</figcaption>`
      : ''
  return `<figure class="plot">${'box' in scene ? solidSvg(scene) : sceneSvg(scene)}${legend}</figure>\n`
}

/** A ```ice, ```reagents or ```calibration block as what it works out to. */
function chemFigure(info: string, source: string, translate: Translate): string | null {
  const kind = chemBlockKind(info)
  return kind ? `${chemBlockHtml(kind, source.replace(/\n$/, ''), translate)}\n` : null
}

const english = createTranslator('en')

/** Print reproducible readings rather than the internal JSON. Feed only
 * validated numeric rows and translated labels through the table parser. */
function labFigure(token: Token, t: Translate): string | null {
  const kind = labFence(token.info)
  const lab = kind && readLab(kind, token.content)
  if (!lab) return null
  const rows = lab.records.length ? lab.records : [lab.setup]
  return `<div class="lab-report">${noteParser().render(labMarkdown(rows, t))}</div>\n`
}

// ------------------------------------------------------------------ Setup

export function renderNote(text: string, context: RenderContext): string {
  const md = noteParser()
  md.core.ruler.push('callouts', callouts(context))
  const sourceLines = context.interactiveCell ? [] as number[] : undefined
  md.core.ruler.push('task_lists', (state) => taskLists(state, sourceLines))
  md.block.ruler.before('paragraph', 'page_break', pageBreak, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })
  md.renderer.rules.page_break = () => '<div class="page-break"></div>\n'

  const translate = context.translate ?? english
  const warning = (message: string): string => `<div class="nb-science-warning">${escape(message)}</div>\n`
  const defaultFence = md.renderer.rules.fence!
  md.renderer.rules.fence = (tokens, index, options, env, self) => {
    const { info, content } = tokens[index]
    const fence = plotFence(info)
    if (fence) {
      const spec = readPlot(content, context.plotValues?.(content.replace(/\n$/, '')), fence)
      const figure = plotFigure(spec, content) ?? defaultFence(tokens, index, options, env, self)
      if (!context.interactiveCell) return figure
      // A partial plot can also have a line that could not be drawn.
      return figure + spec.problems.map(({ line, problem }) => problem.kind === 'unknown'
        ? warning(plotProblemText(translate, line, problem)) : '').join('')
    }
    if (isDiagramFence(info)) return `<figure class="diagram-figure">${diagramHtml(readDiagram(content), (latex) => tex(latex, false))}</figure>\n`
    if (isSmilesFence(info)) return smilesFigure(content)
    return chemFigure(info, content, translate) ?? labFigure(tokens[index], translate) ?? defaultFence(tokens, index, options, env, self)
  }
  if (context.liveCell) {
    const fence = md.renderer.rules.fence
    md.renderer.rules.fence = (tokens, index, options, env, self) => {
      const token = tokens[index]
      const body = fence(tokens, index, options, env, self)
      return `<div class="nb-fence"${self.renderAttrs(token)}>${body}</div>\n`
    }
    md.renderer.rules.table_open = (tokens, index, _options, _env, self) =>
      `<div class="nb-table"${self.renderAttrs(tokens[index])}><table>\n`
    md.renderer.rules.table_close = () => '</table>\n</div>\n'
  }
  // Display math is numbered in the order the note has it, as the editor
  // numbers it (equations.ts). The note is parsed below, once links are
  // checked as they should be; until then formulas are only gathered.
  const display: string[] = []
  let plan = planEquations([])
  // The numbered TeX of each formula, in the order they are written out:
  // callout titles while the note is parsed, then the rest as gathered.
  let prepared: string[] | null = null
  let shown = 0
  const labels = (): ReadonlyMap<string, string> => context.equationLabels ?? plan.labels
  const numbered = (content: string): string => {
    if (prepared === null) {
      // A callout title, written out while the note is parsed.
      display.push(content)
      return resolveReferences(content, labels())
    }
    const at = shown++
    return display[at] === content && prepared[at] !== undefined ? prepared[at] : resolveReferences(content, labels())
  }
  // Preserve the written TeX, before reference substitution and automatic numbering, for Copy LaTeX.
  const formula = (source: string, display: boolean): string => {
    const html = tex(display ? numbered(source) : resolveReferences(source, labels()), display)
    return context.interactiveCell ? `<span data-cell-latex="${escape(source)}">${html}</span>` : html
  }
  md.renderer.rules.math_inline = (tokens, index) => formula(tokens[index].content, false)
  md.renderer.rules.math_display = (tokens, index) => formula(tokens[index].content, true)
  md.renderer.rules.math_block = (tokens, index, _options, _env, self) =>
    `<div class="math-block"${self.renderAttrs(tokens[index])}>${formula(tokens[index].content, true)}</div>\n`
  md.renderer.rules.eq_ref = (tokens, index) => {
    const { kind, name } = tokens[index].meta as { kind: string; name: string }
    const shownText = referenceText(kind, name, labels())
    // A tag of its own may be TeX, typeset as the formula's number is.
    const shown = isTexReference(shownText) ? tex(`\\text{${shownText}}`, false) : escape(shownText)
    if (context.interactiveCell && labels().has(name)) {
      return `<button type="button" class="equation-ref" data-equation-label="${escape(name)}">${shown}</button>`
    }
    return `<span class="equation-ref${labels().has(name) ? '' : ' equation-ref-missing'}">${shown}</span>`
  }
  const internalLink = (link: WikiLink, shown: string): string => {
    const target = context.previewLinks ? ` data-wiki-target="${escape(link.target)}"` : ''
    const heading = context.previewLinks && link.heading ? ` data-wiki-heading="${escape(link.heading)}"` : ''
    if (context.interactiveCell) return `<a class="internal-link"${target}${heading} href="#">${escape(shown)}</a>`
    return `<span class="internal-link"${target}${heading}>${escape(shown)}</span>`
  }
  md.renderer.rules.wiki_link = (tokens, index) => {
    const { link } = tokens[index].meta as { link: WikiLink }
    const shown = link.alias || [link.target, link.heading].filter(Boolean).join(' › ')
    return internalLink(link, shown)
  }
  md.renderer.rules.wiki_embed = (tokens, index) => {
    const { link } = tokens[index].meta as { link: WikiLink }
    const path = resolveWikiTarget(link.target, context.notePath, context.files)
    if (path !== null && isImage(path)) {
      const alt = link.alias !== null && imageSize(link.alias) === null ? link.alias : link.target
      return imageTag(workspaceFileUrl(path), alt, link.alias)
    }
    if (path !== null && isStructureFile(path)) {
      const alt = link.alias !== null && imageSize(link.alias) === null ? link.alias : link.target
      return structureTag(path, alt, link.alias)
    }
    if (path !== null && isDrawing(path)) {
      const alt = link.alias !== null && imageSize(link.alias) === null ? link.alias : link.target
      return drawingTag(path, alt, link.alias)
    }
    return internalLink(link, link.alias || link.target)
  }
  const defaultImage = md.renderer.rules.image!
  md.renderer.rules.image = (tokens: Token[], index, options, env, self) => {
    const token = tokens[index]
    const src = String(token.attrGet('src') ?? '')
    const alt = token.content
    const size = imageSize(alt)
    const shownAlt = size ? alt.slice(0, alt.lastIndexOf('|')) : alt
    if (context.attachment && /^attachment:/i.test(src)) {
      const url = context.attachment(attachmentFileName(src))
      return url ? imageTag(url, shownAlt, size ? alt : null) : escape(shownAlt)
    }
    // A picture from the web keeps its address.
    if (/^https?:\/\//i.test(src)) return imageTag(src, shownAlt, size ? alt : null)
    const path = resolveMarkdownAddress(src, context.notePath, context.files)
    if (path === null) return defaultImage(tokens, index, options, env, self)
    if (isStructureFile(path)) return structureTag(path, shownAlt, size ? alt : null)
    if (isDrawing(path)) return drawingTag(path, shownAlt, size ? alt : null)
    return imageTag(workspaceFileUrl(path), shownAlt, size ? alt : null)
  }
  // Links to the note's own files lead nowhere in a PDF: their text remains.
  md.validateLink = (url) =>
    /^(https?:|mailto:)/i.test(url.trim()) ||
    (context.attachment !== undefined && /^attachment:/i.test(url.trim())) ||
    !/^[a-z][a-z0-9+.-]*:/i.test(url.trim())
  obsidianRules(md, context.liveCell)

  const source = withoutHidden(text, sourceLines)
  let env = {}
  let tokens = md.parse(source, env)
  const titles = display.length
  // The line each formula is on, where the parser kept it: not for callout
  // titles, nor for footnotes, which it moves to the end.
  const lines: (number | null)[] = display.map(() => null)
  const collect = (list: Token[], line: number | null): void => {
    for (const token of list) {
      const here = token.map ? token.map[0] : token.block ? null : line
      if (token.type === 'math_block' || token.type === 'math_display') {
        display.push(token.content)
        lines.push(here)
      }
      if (token.children) collect(token.children, here)
    }
  }
  collect(tokens, null)
  const order = sourceOrder(source, display, lines)
  if (!context.equationLabels) plan = planEquations(order.map((at) => display[at]))
  // Tables and notebook cells take their numbers from the whole document.
  // Their callout titles are rendered out of order, as in a complete note.
  const given = context.equationLabels ? context.equationDisplay : plan.display
  const ready: string[] = []
  order.forEach((at, index) => {
    ready[at] = given?.length === display.length ? given[index] : resolveReferences(display[at], labels())
  })
  prepared = ready
  shown = 0
  // Callout titles are written out while the note is parsed: with a formula
  // or a reference in one, parse again now that the numbers are known.
  if (titles > 0 || (/\[!/.test(source) && /\\(?:eq)?ref\s*\{/.test(source))) {
    env = {}
    tokens = md.parse(source, env)
  }
  if (sourceLines) {
    const lines = context.liveCell ? source.split('\n') : []
    let previousEnd = -1
    for (const token of tokens) {
      const leaf = context.liveCell && (token.type === 'math_block' || token.type === 'fence')
      if ((!leaf && token.nesting !== 1) || !token.map) continue
      const [start, end] = token.map
      token.attrSet('data-source-line', String(sourceLines[start]))
      if (context.liveCell && token.type === 'fence') {
        token.attrSet('data-source-end', String(sourceLines[end - 1]))
        token.attrSet('data-info', token.info.trim())
      }
      // Preserve the absence of a blank line between consecutive notebook blocks.
      if (token.level === 0) {
        if (start === previousEnd) token.attrSet('data-adjacent', '')
        if (context.liveCell) {
          // Preserve extra blank lines without changing the exported document.
          const gap = start - Math.max(0, previousEnd)
          if (gap > 1 || (previousEnd < 0 && gap > 0)) token.attrJoin('style', `;--nb-blank-lines:${gap}`)
        }
        previousEnd = end
        // Markdown-it includes the trailing blank line in a list's map.
        while (previousEnd > start && lines[previousEnd - 1]?.trim() === '') previousEnd--
      }
    }
  }
  const html = md.renderer.render(tokens, md.options, env)
  if (!context.interactiveCell || !context.repeatedLabels?.size) return html
  return html + Array.from(context.repeatedLabels, (name) => warning(translate('equations.repeated', { name }))).join('')
}

/**
 * The formulas' indexes in the order the note has them: by the line the
 * parser says each is on, else where it is found written out in the note,
 * else just after the formula before it.
 */
function sourceOrder(source: string, formulas: readonly string[], lines: readonly (number | null)[]): number[] {
  const lineStarts = [0]
  for (let at = source.indexOf('\n'); at !== -1; at = source.indexOf('\n', at + 1)) lineStarts.push(at + 1)
  const lineOf = (offset: number): number => {
    let line = 0
    while (line + 1 < lineStarts.length && lineStarts[line + 1] <= offset) line++
    return line
  }
  // The lines where the parser already placed a formula, by its source:
  // a formula placed by searching is not one of those.
  const placed = new Map<string, Set<number>>()
  formulas.forEach((tex, index) => {
    const line = lines[index]
    if (line !== null) placed.set(tex, (placed.get(tex) ?? new Set()).add(line))
  })
  const searched = new Map<string, number>()
  const places: number[] = []
  let last = 0
  formulas.forEach((tex, index) => {
    const line = lines[index]
    let place = line !== null ? (lineStarts[line] ?? last) : -1
    if (place === -1) {
      const written = `$$${tex}$$`
      let found = source.indexOf(written, searched.get(written) ?? 0)
      while (found !== -1 && placed.get(tex)?.has(lineOf(found))) found = source.indexOf(written, found + 1)
      if (found !== -1) searched.set(written, found + 1)
      place = found === -1 ? last : found
    }
    last = place
    places[index] = place
  })
  return formulas.map((_tex, index) => index).sort((a, b) => places[a] - places[b] || a - b)
}

/** The note's front matter as a table of its properties, or nothing if it has none. */
export function propertiesTable(text: string): string {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (!match) return ''
  let data: unknown
  try {
    data = parse(match[1])
  } catch {
    return ''
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return ''
  const shown = (value: unknown): string =>
    Array.isArray(value)
      ? value.map(shown).join(', ')
      : value instanceof Date
        ? value.toISOString().slice(0, 10)
        : typeof value === 'object' && value !== null
          ? JSON.stringify(value)
          : String(value ?? '')
  const rows = Object.entries(data as Record<string, unknown>)
    .map(([key, value]) => `<tr><th>${escape(key)}</th><td>${escape(shown(value))}</td></tr>`)
    .join('')
  return rows ? `<table class="print-properties"><tbody>${rows}</tbody></table>` : ''
}
