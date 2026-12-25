import * as w from 'docx'
import type { Token } from 'markdown-it'
import { formatOf, noteParser, pageBreak, withoutHidden } from '../shared/noteMarkdown'
import { imageSize, isImage, resolveMarkdownAddress, resolveWikiTarget } from '../shared/links'
import type { WikiLink } from '../shared/links'
import { marginsOf, paperSize } from '../shared/pdfExport'
import type { PdfExportOptions } from '../shared/pdfExport'
import { wordEquation } from './wordMath'

interface Context {
  note: string
  files: string[]
  picture(path: string): Promise<{ width: number; height: number; data: Buffer } | null>
}

const headings = [w.HeadingLevel.HEADING_1, w.HeadingLevel.HEADING_2, w.HeadingLevel.HEADING_3,
  w.HeadingLevel.HEADING_4, w.HeadingLevel.HEADING_5, w.HeadingLevel.HEADING_6]
const twips = w.convertMillimetersToTwip
const codeFont = 'Consolas'
type Block = w.Paragraph | w.Table
type Style = w.IRunPropertiesOptions

/** Use the shared note parser so the manuscript, PDF and Word agree on what is visible. */
export async function wordDocument(text: string, options: PdfExportOptions, context: Context) {
  const page = paperSize(options)
  const margin = marginsOf(options)
  const width = Math.max(1, (page.width - margin.left - margin.right) * 96 / 25.4)
  const height = Math.max(1, (page.height - margin.top - margin.bottom) * 96 / 25.4)
  const footnotes: Record<string, w.NoteContent> = {}
  const numbering: { reference: string; levels: w.ILevelsOptions[] }[] = []
  let warnings = 0

  const math = (source: string, display: boolean): w.ParagraphChild => {
    const equation = wordEquation(source, display)
    if (equation) return equation
    warnings++
    const delimiter = display ? '$$' : '$'
    return new w.TextRun({ font: codeFont, text: delimiter + source + delimiter })
  }

  const picture = async (file: string | null, alt: string): Promise<w.ParagraphChild> => {
    const image = file && isImage(file) ? await context.picture(file).catch(() => null) : null
    if (!image || !image.width || !image.height) {
      warnings++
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

  async function inline(tokens: Token[], bold = false): Promise<w.ParagraphChild[]> {
    const children: w.ParagraphChild[] = []
    const stack: Style[] = []
    let style: Style = bold ? { bold } : {}
    let link: { at: number; url: string } | undefined
    const open = (attrs: Style): void => {
      stack.push(style)
      style = { ...style, ...attrs }
    }
    const write = (text: string, extra: Style = {}): void => {
      children.push(new w.TextRun({ ...style, ...extra, text }))
    }
    for (const token of tokens) {
      const tag = formatOf(token)
      if (tag) {
        if (tag.name === 'br') children.push(new w.TextRun({ break: 1 }))
        else if (tag.closing) style = stack.pop() ?? {}
        else open({
          ...(['u', 'ins'].includes(tag.name) || tag.style.includes('underline') ? { underline: {} } : {}),
          ...(['s', 'strike', 'del'].includes(tag.name) ? { strike: true } : {}),
          ...(['strong', 'b'].includes(tag.name) ? { bold: true } : {}),
          ...(['em', 'i'].includes(tag.name) ? { italics: true } : {}),
          ...(tag.name === 'sup' ? { superScript: true } : {}),
          ...(tag.name === 'sub' ? { subScript: true } : {})
        })
        continue
      }
      switch (token.type) {
        case 'strong_open': open({ bold: true }); break
        case 'em_open': open({ italics: true }); break
        case 's_open': open({ strike: true }); break
        case 'mark_open': open({ highlight: 'yellow' }); break
        case 'strong_close':
        case 'em_close':
        case 's_close':
        case 'mark_close': style = stack.pop() ?? {}; break
        case 'hardbreak':
        case 'softbreak': children.push(new w.TextRun({ break: 1 })); break
        case 'code_inline': write(token.content, { font: codeFont }); break
        case 'math_inline':
        case 'math_display': children.push(math(token.content, token.type === 'math_display')); break
        case 'footnote_ref':
          children.push(new w.FootnoteReferenceRun(Number((token.meta as { id: number }).id) + 1))
          break
        case 'link_open': {
          const url = String(token.attrGet('href') ?? '')
          if (/^(https?:|mailto:)/i.test(url)) {
            link = { at: children.length, url }
            open({ style: 'Hyperlink' })
          }
          break
        }
        case 'link_close':
          if (link) {
            const content = children.splice(link.at)
            children.push(new w.ExternalHyperlink({ link: link.url, children: content }))
            style = stack.pop() ?? {}
            link = undefined
          }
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
          } else write(link.alias || [link.target, link.heading].filter(Boolean).join(' › '))
          break
        }
        default: if (token.content) write(token.content)
      }
    }
    return children
  }

  const md = noteParser()
  md.block.ruler.before('paragraph', 'page_break', pageBreak, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })
  const tokens = md.parse(withoutHidden(text), {})
  const body: Block[] = []
  let out = body
  let heading: (typeof headings)[number] | undefined
  let quote = 0
  let centered = 0
  let header = false
  let rows: w.TableRow[] = []
  let cells: w.TableCell[] = []
  let inTable = false
  const lists: { reference: string; first: boolean }[] = []
  const paragraph = (children: w.ParagraphChild[], center = false): void => {
    const list = lists.at(-1)
    const level = Math.min(8, lists.length - 1)
    const left = quote * 480 + (list && !list.first ? (level + 1) * 720 : 0)
    const p = new w.Paragraph({
      children, heading, alignment: centered || center ? w.AlignmentType.CENTER : undefined,
      indent: left ? { left } : undefined,
      numbering: list?.first ? { reference: list.reference, level } : undefined,
      border: quote ? { left: { style: w.BorderStyle.SINGLE, color: '999999', size: 12, space: 8 } } : undefined
    })
    if (list) list.first = false
    if (inTable) cells.push(new w.TableCell({ children: [p] }))
    else out.push(p)
  }

  for (const token of tokens) {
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
      case 'tr_open': cells = []; break
      case 'tr_close': rows.push(new w.TableRow({ children: cells, tableHeader: header })); break
      case 'table_close':
        out.push(new w.Table({ rows, width: { size: 100, type: w.WidthType.PERCENTAGE } }))
        inTable = false
        break
      case 'hr': out.push(new w.Paragraph({ thematicBreak: true })); break
      case 'math_block': paragraph([math(token.content, true)], true); break
      case 'code_block':
      case 'fence':
        paragraph(token.content.replace(/\n$/, '').split('\n').map((line, i) =>
          new w.TextRun({ text: line, font: codeFont, break: i ? 1 : undefined })))
        break
      case 'page_break': paragraph([new w.PageBreak()]); break
      case 'inline':
        paragraph(await inline(token.children ?? [], header))
        break
    }
  }

  const western = options.font === 'serif' ? 'Times New Roman' : 'Arial'
  const eastAsia = options.font === 'serif' ? 'SimSun' : 'Microsoft YaHei'
  const paper = paperSize({ ...options, landscape: false })
  const doc = new w.Document({
    creator: 'Stemma', footnotes, numbering: { config: numbering },
    styles: {
      default: {
        document: {
          run: { font: { ascii: western, hAnsi: western, eastAsia }, size: Math.round(options.fontSize * 2) },
          paragraph: { spacing: { line: Math.round(240 * options.lineHeight), after: 120 } }
        }
      }
    },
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
  return { data: await w.Packer.toBuffer(doc), warnings }
}
