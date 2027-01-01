import * as w from 'docx'
import type { WordIssue } from '../shared/api'
import type { Token } from 'markdown-it'
import { formatOf, noteParser, pageBreak, withoutHidden } from '../shared/noteMarkdown'
import { imageSize, isImage, resolveMarkdownAddress, resolveWikiTarget } from '../shared/links'
import type { WikiLink } from '../shared/links'
import { exportColors, wordPaper } from '../shared/exportColors'
import type { EditorColors, ExportColors } from '../shared/exportColors'
import { marginsOf, paperSize } from '../shared/pdfExport'
import type { PdfExportOptions } from '../shared/pdfExport'
import { wordEquation } from './wordMath'

interface Context {
  editor?: EditorColors
  note: string
  files: string[]
  picture(path: string): Promise<{ width: number; height: number; data: Buffer } | null>
}

const headings = [w.HeadingLevel.HEADING_1, w.HeadingLevel.HEADING_2, w.HeadingLevel.HEADING_3,
  w.HeadingLevel.HEADING_4, w.HeadingLevel.HEADING_5, w.HeadingLevel.HEADING_6]
const twips = w.convertMillimetersToTwip
const codeFont = 'Courier New'
const none = { style: w.BorderStyle.NONE, size: 0, color: 'auto' }

function manuscriptStyles(options: PdfExportOptions, colors: ExportColors): w.IStylesOptions {
  const western = options.font === 'serif' ? 'Times New Roman' : 'Arial'
  const eastAsia = options.font === 'serif' ? 'SimSun' : 'Microsoft YaHei'
  const font = { ascii: western, hAnsi: western, eastAsia }
  const size = Math.round(options.fontSize * 2)
  const heading = (level: number, scale: number, before: number, after: number) => ({
    run: { font, size: Math.round(size * scale), bold: true, italics: false, color: colors?.headings[level - 1] ?? '1B3545' },
    paragraph: { keepNext: true, keepLines: true, spacing: { before, after, line: 288 } }
  })
  return {
    default: {
      document: {
        run: { font, size, color: colors?.text ?? '19242B' },
        paragraph: { spacing: { line: Math.round(240 * options.lineHeight), after: 100 } }
      },
      heading1: heading(1, 1.85, 340, 200),
      heading2: heading(2, 1.4, 280, 100),
      heading3: heading(3, 1.2, 220, 80),
      heading4: heading(4, 1.1, 180, 60),
      heading5: heading(5, 1, 160, 60),
      heading6: heading(6, 1, 140, 40),
      hyperlink: colors ? { run: { color: colors.link, underline: {} } } : undefined,
      footnoteText: {
        run: { font, size: Math.max(14, size - 4), color: colors?.muted ?? '425564' },
        paragraph: { spacing: { line: 264, before: 40, after: 0 } }
      }
    }
  }
}
type Block = w.Paragraph | w.Table
type Style = w.IRunPropertiesOptions

// Stemma's text and background swatches are written into the note as CSS variables.
function inlineColors(style: string, colors: NonNullable<ExportColors>): Style {
  const result: { color?: string; shading?: { fill: string } } = {}
  for (const [property, value] of style.split('; ').map((rule) => rule.split(': '))) {
    if (property !== 'color' && property !== 'background-color') continue
    const name = /^var\(--((?:color|background)-[a-z]+)\)$/.exec(value)?.[1]
    const hex = name ? colors.named[name] : value
    if (!hex || !/^#[a-f0-9]{6}$/i.test(hex)) continue
    if (property === 'color') result.color = hex
    else result.shading = { fill: hex }
  }
  return result
}

/** Use the shared note parser so the manuscript, PDF and Word agree on what is visible. */
async function manuscript(text: string, options: PdfExportOptions, context: Context) {
  const colors = exportColors(options.colorTheme, context.editor, wordPaper(options.paperAppearance))
  const rule = { style: w.BorderStyle.SINGLE, color: colors?.rule ?? 'A8B9C3', size: 6 }
  const padding = { style: w.BorderStyle.SINGLE, color: colors?.code ?? 'F2F5F7', size: 4, space: 7 }
  const page = paperSize(options)
  const margin = marginsOf(options)
  const width = Math.max(1, (page.width - margin.left - margin.right) * 96 / 25.4)
  const height = Math.max(1, (page.height - margin.top - margin.bottom) * 96 / 25.4)
  const footnotes: Record<string, w.NoteContent> = {}
  const numbering: { reference: string; levels: w.ILevelsOptions[] }[] = []
  const issues: WordIssue[] = []
  const sourceLines: number[] = []
  let row = 0
  const warn = (kind: WordIssue['kind'], sample: string): void => {
    issues.push({ kind, line: sourceLines[row] ?? row + 1, sample: sample.trim().slice(0, 120) })
  }

  const math = (source: string, display: boolean): w.ParagraphChild => {
    const equation = wordEquation(source, display, colors?.math)
    if (equation) return equation
    warn('equation', source)
    const delimiter = display ? '$$' : '$'
    return new w.TextRun({ font: codeFont, text: delimiter + source + delimiter })
  }

  const picture = async (file: string | null, alt: string): Promise<w.ParagraphChild> => {
    const image = file && isImage(file) ? await context.picture(file).catch(() => null) : null
    if (!image || !image.width || !image.height) {
      warn('image', alt || file || '')
      return new w.TextRun('[' + (alt || file || 'image') + ']')
    }
    const preferred = imageSize(alt)
    const requestedWidth = preferred?.width || image.width
    const requestedHeight = preferred?.height || image.height * requestedWidth / image.width
    const ratio = Math.min(1, width / requestedWidth, height / requestedHeight)
    return new w.ImageRun({
      type: 'png', data: image.data,
      transformation: { width: Math.max(1, Math.round(requestedWidth * ratio)), height: Math.max(1, Math.round(requestedHeight * ratio)) },
      altText: { name: file ?? alt, description: alt, title: alt }
    })
  }

  const boldStyle: Style = colors?.bold ? { bold: true, color: colors.bold } : { bold: true }
  const italicStyle: Style = colors?.italic ? { italics: true, color: colors.italic } : { italics: true }
  const markStyle: Style = colors ? { shading: { fill: colors.highlight } } : { highlight: 'yellow' }

  async function inline(tokens: Token[], bold = false): Promise<w.ParagraphChild[]> {
    const start = row
    const children: w.ParagraphChild[] = []
    const stack: Style[] = []
    let style: Style = bold ? { bold } : quote && !heading && colors ? { color: colors.muted } : {}
    let link: { at: number; url: string } | undefined
    const open = (attrs: Style): void => {
      stack.push(style)
      style = { ...style, ...attrs }
    }
    const write = (text: string, extra: Style = {}): void => {
      children.push(new w.TextRun({ ...style, ...extra, text }))
    }
    for (const token of tokens) {
      const line = inlineLines.get(token)
      if (line !== undefined) row = start + line
      const tag = formatOf(token)
      if (tag) {
        if (tag.name === 'br') children.push(new w.TextRun({ break: 1 }))
        else if (tag.closing) style = stack.pop() ?? {}
        else open({
          ...(['u', 'ins'].includes(tag.name) || tag.style.includes('underline') ? { underline: {} } : {}),
          ...(['s', 'strike', 'del'].includes(tag.name) ? { strike: true } : {}),
          ...(['strong', 'b'].includes(tag.name) ? boldStyle : {}),
          ...(['em', 'i'].includes(tag.name) ? italicStyle : {}),
          ...(tag.name === 'mark' && colors ? markStyle : {}),
          ...(colors && inlineColors(tag.style, colors)),
          ...(tag.name === 'sup' ? { superScript: true } : {}),
          ...(tag.name === 'sub' ? { subScript: true } : {})
        })
        continue
      }
      switch (token.type) {
        case 'strong_open': open(boldStyle); break
        case 'em_open': open(italicStyle); break
        case 's_open': open({ strike: true }); break
        case 'mark_open': open(markStyle); break
        case 'strong_close':
        case 'em_close':
        case 's_close':
        case 'mark_close': style = stack.pop() ?? {}; break
        case 'hardbreak':
        case 'softbreak': children.push(new w.TextRun({ break: 1 })); break
        case 'code_inline':
          write(token.content, { font: codeFont, ...(colors && { shading: { fill: colors.code } }) })
          break
        case 'math_inline':
        case 'math_display': children.push(math(token.content, token.type === 'math_display')); break
        case 'footnote_ref':
          children.push(new w.FootnoteReferenceRun(Number((token.meta as { id: number }).id) + 1))
          break
        case 'link_open': {
          const url = String(token.attrGet('href') ?? '')
          if (/^(https?:|mailto:)/i.test(url)) {
            link = { at: children.length, url }
            open({ style: 'Hyperlink', ...(colors && { color: colors.link }) })
          } else if (colors) {
            open({ color: colors.link })
          }
          break
        }
        case 'link_close':
          if (link) {
            const content = children.splice(link.at)
            children.push(new w.ExternalHyperlink({ link: link.url, children: content }))
            style = stack.pop() ?? {}
            link = undefined
          } else if (colors) style = stack.pop() ?? {}
          break
        case 'image': {
          const address = String(token.attrGet('src') ?? '')
          children.push(await picture(resolveMarkdownAddress(address, context.note, context.files), token.content || address))
          break
        }
        case 'wiki_link':
        case 'wiki_embed': {
          const { link } = token.meta as { link: WikiLink }
          const file = resolveWikiTarget(link.target, context.note, context.files)
          if (token.type === 'wiki_embed' && isImage(file ?? link.target)) {
            children.push(await picture(file, link.alias || link.target))
          } else write(link.alias || [link.target, link.heading].filter(Boolean).join(' › '), colors ? { color: colors.link } : {})
          break
        }
        default: if (token.content) write(token.content)
      }
    }
    return children
  }

  const md = noteParser()
  // Count the actual source before markdown-it normalizes multiline code
  // spans and inline equations. Their internal newlines are not break tokens.
  const inlineLines = new WeakMap<Token, number>()
  md.inline.State = class extends md.inline.State {
    private scanned = 0
    private line = 0

    override push(type: string, tag: string, nesting: -1 | 0 | 1): Token {
      const token = super.push(type, tag, nesting)
      if (type === 'image' || type === 'wiki_embed' || type === 'math_inline' || type === 'math_display') {
        while (this.scanned < this.pos) if (this.src[this.scanned++] === '\n') this.line++
        inlineLines.set(token, this.line)
      }
      return token
    }
  }
  md.block.ruler.before('paragraph', 'page_break', pageBreak, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })
  const tokens = md.parse(withoutHidden(text, sourceLines), {})
  const body: Block[] = []
  let out = body
  let heading: (typeof headings)[number] | undefined
  let quote = 0
  let centered = 0
  let header = false
  let rows: w.TableRow[] = []
  let cells: w.TableCell[] = []
  let inTable = false
  let align: w.IParagraphOptions['alignment']
  const lists: { reference: string; first: boolean }[] = []
  const paragraph = (children: w.ParagraphChild[], kind: 'text' | 'display' | 'code' = 'text'): void => {
    const list = lists.at(-1)
    const level = Math.min(8, lists.length - 1)
    const left = quote * 480 + (list && !list.first ? (level + 1) * 720 : 0)
    const code = kind === 'code'
    const p = new w.Paragraph({
      children, heading, widowControl: true,
      style: out !== body && !heading ? 'FootnoteText' : undefined,
      alignment: inTable ? align : centered || kind === 'display' ? w.AlignmentType.CENTER : undefined,
      spacing: inTable ? { before: 0, after: 0, line: 276 }
        : code ? { before: 80, after: 140, line: 290 }
        : heading && !out.length ? { before: 0 } : undefined,
      shading: code ? { fill: padding.color } : undefined,
      indent: code ? { left: left + 180, right: 120 } : left ? { left } : undefined,
      numbering: list?.first ? { reference: list.reference, level } : undefined,
      border: code ? { top: padding, right: padding, bottom: padding, left: padding } : quote ? { left: { style: w.BorderStyle.SINGLE, color: colors?.accent ?? '7292A4', size: 16, space: 9 } } : undefined
    })
    if (list) list.first = false
    if (inTable) cells.push(new w.TableCell({
      children: [p], shading: header ? { fill: colors?.table ?? 'E7EFF3' } : undefined,
      borders: header ? { bottom: rule } : undefined
    }))
    else out.push(p)
  }

  for (const token of tokens) {
    if (token.map) row = token.map[0]
    switch (token.type) {
      case 'footnote_open': {
        out = []
        footnotes[String(Number((token.meta as { id: number }).id) + 1)] = { children: out }
        break
      }
      case 'footnote_close': out = body; break
      case 'heading_open': heading = headings[Number(token.tag.slice(1)) - 1]; break
      case 'heading_close': heading = undefined; break
      case 'blockquote_open': quote++; break
      case 'blockquote_close': quote--; break
      case 'center_open': centered++; break
      case 'center_close': centered--; break
      case 'ordered_list_open':
      case 'bullet_list_open': {
        const ordered = token.type === 'ordered_list_open'
        const reference = 'list' + numbering.length
        const start = Number(token.attrGet('start') ?? 1)
        numbering.push({
          reference,
          levels: Array.from({ length: 9 }, (_, level) => ({
            level, start,
            format: ordered ? w.LevelFormat.DECIMAL : w.LevelFormat.BULLET,
            text: ordered ? '%' + (level + 1) + '.' : '•',
            style: { paragraph: { indent: { left: (level + 1) * 720, hanging: 360 } } }
          }))
        })
        lists.push({ reference, first: true })
        break
      }
      case 'list_item_open': if (lists.length) lists[lists.length - 1].first = true; break
      case 'ordered_list_close':
      case 'bullet_list_close': lists.pop(); break
      case 'table_open': rows = []; inTable = true; break
      case 'thead_open': header = true; break
      case 'thead_close': header = false; break
      case 'th_open':
      case 'td_open': {
        const style = token.attrGet('style')
        align = style === 'text-align:right' ? w.AlignmentType.RIGHT
          : style === 'text-align:center' ? w.AlignmentType.CENTER : w.AlignmentType.LEFT
        break
      }
      case 'tr_open': cells = []; break
      case 'tr_close': rows.push(new w.TableRow({ children: cells, tableHeader: header, keepNext: header, cantSplit: true })); break
      case 'table_close':
        out.push(new w.Table({
          rows, width: { size: 100, type: w.WidthType.PERCENTAGE },
          margins: { top: 75, bottom: 75, left: 120, right: 120 },
          borders: { top: rule, bottom: rule, left: none, right: none, insideVertical: none,
            insideHorizontal: { ...rule, size: 4, color: colors?.border ?? 'DAE2E7' } }
        }))
        inTable = false
        break
      case 'hr': out.push(new w.Paragraph(colors ? { border: { bottom: rule } } : { thematicBreak: true })); break
      case 'math_block': paragraph([math(token.content, true)], 'display'); break
      case 'code_block':
      case 'fence':
        paragraph(token.content.replace(/\n$/, '').split('\n').map((line, i) =>
          new w.TextRun({ text: line, font: codeFont, size: Math.max(14, Math.round(options.fontSize * 1.8)),
            break: i ? 1 : undefined })), 'code')
        break
      case 'page_break': paragraph([new w.PageBreak()]); break
      case 'inline':
        paragraph(await inline(token.children ?? [], header),
          token.children?.length === 1 && token.children[0].type === 'math_display' ? 'display' : 'text')
        break
    }
  }

  return { body, footnotes, numbering, issues, margin, colors }
}

/** Use the same fallbacks as export, without building or writing the archive. */
export async function wordIssues(text: string, options: PdfExportOptions, context: Context): Promise<WordIssue[]> {
  return (await manuscript(text, options, context)).issues.sort((a, b) => a.line - b.line)
}

export async function wordDocument(text: string, options: PdfExportOptions, context: Context) {
  const { body, footnotes, numbering, issues, margin, colors } = await manuscript(text, options, context)
  const paper = paperSize({ ...options, landscape: false })
  const doc = new w.Document({
    creator: 'Stemma', footnotes, numbering: { config: numbering },
    styles: manuscriptStyles(options, colors),
    background: colors && options.paperAppearance !== 'white' ? { color: colors.paper } : undefined,
    sections: [{
      properties: {
        page: {
          size: {
            width: twips(paper.width), height: twips(paper.height),
            orientation: options.landscape ? w.PageOrientation.LANDSCAPE : w.PageOrientation.PORTRAIT
          },
          margin: { top: twips(margin.top), bottom: twips(margin.bottom), left: twips(margin.left), right: twips(margin.right) }
        }
      },
      children: body
    }]
  })
  return { data: await w.Packer.toBuffer(doc), warnings: issues.length }
}
