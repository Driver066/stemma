import type { Text } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { parseCallout } from '../../../shared/calloutTypes'
import { labFence } from '../../../shared/lab/catalog'
import type { Kind as LabKind } from '../../../shared/lab/catalog'
import { readAnchor } from '../../../shared/inlineHtml'
import { imageSize, isImage, isStructureFile } from '../../../shared/links'
import { cellBars } from '../../../shared/tableRows'

/** Keep the editable text separate from the live, translated label and counts. */
export type BlockInfo =
  | { kind: 'heading'; level: number }
  | { kind: 'callout'; name: string }
  | { kind: 'list' | 'ordered'; count: number }
  | { kind: 'tasks'; count: number; done: number }
  | { kind: 'table'; rows: number; columns: number }
  | { kind: 'code'; language: string; lines: number; closed: boolean; preview: string }
  | { kind: 'lab'; experiment: LabKind }
  | { kind: 'footnote'; label: string }
  | { kind: 'quote' | 'math' | 'image' | 'embed' | 'drawing' | 'structure' | 'rule' | 'pageBreak'
      | 'comment' | 'htmlComment' | 'anchor' | 'centerStart' | 'centerEnd' | 'html' | 'reference' | 'blockId' | 'paragraph' }

interface Span { from: number; to: number; code: boolean }

export interface ParagraphPreview {
  info: BlockInfo
  summary: string
  inlineCode?: Span[]
}

const hidden = new Set([
  'HeaderMark', 'EmphasisMark', 'StrikethroughMark', 'HighlightMark', 'QuoteMark', 'TaskMarker', 'ListMark',
  'LinkMark', 'URL', 'LinkTitle', 'LinkLabel', 'FootnoteRef', 'FootnoteDefLabel', 'InlineFootnote',
  'BlockId', 'PercentComment', 'Comment', 'HTMLTag'
])

/** Don't stop at punctuation in code, math, escaped characters or file names. */
function sentence(text: string, spans: Span[]): string {
  // Mask literals before matching. A trailing "!" in code can touch a real sentence ending.
  let visible = ''
  let at = 0
  for (const { from, to } of spans) {
    visible += text.slice(at, from) + '·'.repeat(to - from)
    at = to
  }
  visible += text.slice(at)
  for (const match of visible.matchAll(/[。！？!?]+[”’」』"')）]*|\.+[”’"')]*(?=\s|$)/gu)) {
    const end = match.index + match[0].length
    if (/(?:\b(?:Dr|Mr|Ms|Mrs|Prof|St|e\.g|i\.e|[A-Z])\.)$/i.test(visible.slice(0, end))) continue
    return text.slice(0, end)
  }
  return text
}

function read(doc: Text, node: SyntaxNode | null | undefined): string {
  return node ? doc.sliceString(node.from, node.to) : ''
}

function media(doc: Text, node: SyntaxNode): ParagraphPreview {
  const wiki = node.name === 'Embed'
  const target = read(doc, node.getChild(wiki ? 'WikiLinkTarget' : 'URL')).replace(/^<|>$/g, '')
  const file = target.split(/[?#]/)[0]
  const kind = isStructureFile(file) ? 'structure' : /\.excalidraw(?:\.md)?$/i.test(file) ? 'drawing'
    : !wiki || isImage(file) ? 'image' : 'embed'
  const alt = wiki ? read(doc, node.getChild('WikiLinkAlias')) : inline(doc, node, false).summary
  const caption = imageSize(alt) ? alt.slice(0, Math.max(0, alt.lastIndexOf('|'))).trim() : alt
  let name = /^(?:data|blob):/i.test(file) ? '' : file.split(/[\\/]/).pop() ?? ''
  try { name = decodeURIComponent(name) } catch { /* Keep an unescaped percent sign in a file name. */ }
  return { info: { kind }, summary: caption || name }
}

/** Read only visible inline content, in document order. Keep literal ranges for sentence breaks and typography. */
function inline(doc: Text, node: SyntaxNode, first = true, start = node.from): Pick<ParagraphPreview, 'summary' | 'inlineCode'> {
  const spans: Span[] = []
  let text = ''
  function add(value: string, literal = false, code = false): void {
    let part = value.replace(/\s+/g, ' ')
    if (!text || text.endsWith(' ')) part = part.trimStart()
    if (literal && part) spans.push({ from: text.length, to: text.length + part.length, code })
    text += part
  }
  function visit(parent: SyntaxNode): void {
    let at = Math.max(start, parent.from)
    for (let child = parent.firstChild; child; child = child.nextSibling) {
      if (child.to <= at) continue
      if (child.from > at) add(doc.sliceString(at, child.from))
      at = child.to
      if (hidden.has(child.name)) continue
      if (child.name === 'InlineCode' || child.name === 'InlineMath' || child.name === 'Autolink') {
        const left = child.firstChild
        const right = child.lastChild
        if (left && right && left.to <= right.from) add(doc.sliceString(left.to, right.from).trim(), true, child.name === 'InlineCode')
      } else if (child.name === 'Escape') {
        add(read(doc, child).slice(1), true)
      } else if (child.name === 'WikiLink') {
        add(read(doc, child.getChild('WikiLinkAlias')) || read(doc, child.getChild('WikiLinkTarget')).replace(/#/g, ' › '))
      } else if (child.name === 'Image' || child.name === 'Embed') {
        add(media(doc, child).summary, true)
      } else {
        visit(child)
      }
    }
    if (at < parent.to) add(doc.sliceString(at, parent.to))
  }
  visit(node)
  const summary = (first ? sentence(text, spans) : text).trimEnd()
  const inlineCode = spans.filter((span) => span.code && span.to <= summary.length)
  return inlineCode.length ? { summary, inlineCode } : { summary }
}

function listPreview(doc: Text, block: SyntaxNode): ParagraphPreview {
  const items = block.getChildren('ListItem')
  const count = items.length
  const markers = items.map((item) => read(doc, item.getChild('Task')?.getChild('TaskMarker')).toLowerCase())
  const tasks = markers.every(Boolean)
  const pending = tasks ? markers.findIndex((mark) => mark !== '[x]') : -1
  const item = items[Math.max(0, pending)]
  const node = item?.getChild('Task') ?? item?.getChild('Paragraph')
  const info: BlockInfo = tasks
    ? { kind: 'tasks', count, done: markers.filter((mark) => mark === '[x]').length }
    : { kind: block.name === 'OrderedList' ? 'ordered' : 'list', count }
  if (!node) return { info, summary: '' }
  // An index often starts with a named link, followed by a long description.
  const link = node.firstChild
  if (link?.name === 'WikiLink' && link.from === node.from && link.getChild('WikiLinkAlias')) {
    return { info, summary: read(doc, link.getChild('WikiLinkAlias')) }
  }
  return { info, ...inline(doc, node) }
}

function tablePreview(doc: Text, block: SyntaxNode): ParagraphPreview {
  const header = block.getChild('TableHeader')!
  const rows = block.getChildren('TableRow')
  // Empty cells have no TableCell node. Count the separator cells instead.
  const separator = read(doc, block.getChild('TableDelimiter')).trim()
  const columns = cellBars(separator).length + 1 - Number(separator.startsWith('|')) - Number(separator.endsWith('|'))
  for (const row of [header, ...rows]) {
    const labels: string[] = []
    for (const cell of row.getChildren('TableCell')) {
      const label = inline(doc, cell, false).summary
      if (label) labels.push(label)
      if (labels.length === 3) break
    }
    if (labels.length) return { info: { kind: 'table', rows: rows.length, columns }, summary: labels.join(' · ') }
  }
  return { info: { kind: 'table', rows: rows.length, columns }, summary: '' }
}

const languages = new Map([
  ['java', 'Java'], ['python', 'Python'], ['python3', 'Python'], ['py', 'Python'], ['c', 'C'],
  ['cpp', 'C++'], ['c++', 'C++'], ['cc', 'C++'], ['cxx', 'C++'], ['javascript', 'JavaScript'],
  ['js', 'JavaScript'], ['ts', 'TypeScript'], ['typescript', 'TypeScript'], ['latex', 'LaTeX'], ['tex', 'LaTeX']
])

function codePreview(doc: Text, block: SyntaxNode): ParagraphPreview {
  const fenced = block.name === 'FencedCode'
  const info = read(doc, block.getChild('CodeInfo'))
  const name = /[\w+#-]+/.exec(info)?.[0] ?? ''
  const closed = !fenced || block.getChildren('CodeMark').length === 2
  const experiment = closed && labFence(info)
  if (experiment) return { info: { kind: 'lab', experiment }, summary: '' }
  const first = doc.lineAt(block.from).number + Number(fenced)
  const end = doc.lineAt(block.to)
  const finalBlank = !closed && block.to === doc.length && !end.length
  const last = end.number - Number((fenced && closed) || finalBlank)
  const lines = Math.max(0, last - first + 1)
  const preview: string[] = []
  for (let i = first; i <= last && preview.length < 4; i++) {
    const line = doc.line(i).text
    if (line.trim() || preview.length) preview.push(line)
  }
  return {
    info: { kind: 'code', language: languages.get(name.toLowerCase()) ?? name, lines, closed, preview: preview.join('\n').trimEnd() },
    summary: preview[0]?.trim() ?? ''
  }
}

export function paragraphPreview(doc: Text, block: SyntaxNode): ParagraphPreview {
  const heading = /Heading(\d)$/.exec(block.name)
  if (heading) return { info: { kind: 'heading', level: Number(heading[1]) }, ...inline(doc, block, false) }
  switch (block.name) {
    case 'FencedCode':
    case 'CodeBlock': return codePreview(doc, block)
    case 'BulletList':
    case 'OrderedList': return listPreview(doc, block)
    case 'Table': return tablePreview(doc, block)
    case 'Blockquote': {
      const line = doc.lineAt(block.from)
      const callout = parseCallout(line.text)
      const info: BlockInfo = callout ? { kind: 'callout', name: callout.kind } : { kind: 'quote' }
      for (let child = block.firstChild; child; child = child.nextSibling) {
        if (child.name === 'BlockMath' || child.name === 'OrderedList' || child.name === 'BulletList') {
          const { summary, inlineCode } = paragraphPreview(doc, child)
          if (summary) return { info, summary, inlineCode }
        }
        if (child.name !== 'Paragraph') continue
        const title = callout && child.from <= line.to
        const visible = inline(doc, child, !title, title ? line.from + callout.titleFrom : child.from)
        if (visible.summary) return { info, ...visible }
      }
      return { info, summary: '' }
    }
    case 'BlockMath': {
      const marks = block.getChildren('MathMark')
      const body = doc.sliceString(marks[0].to, marks[1]?.from ?? block.to)
      const formula = block.parent?.name === 'Blockquote' ? body.replace(/^[ \t]*>[ \t]?/gm, '') : body
      return { info: { kind: 'math' }, summary: formula.trim().split('\n', 1)[0].trim() }
    }
    case 'FootnoteDefinition': {
      const label = read(doc, block.getChild('FootnoteDefLabel')?.getChild('FootnoteLabel') ?? null)
      return { info: { kind: 'footnote', label }, ...inline(doc, block) }
    }
    case 'PercentCommentBlock': return { info: { kind: 'comment' }, summary: '' }
    case 'CommentBlock': return { info: { kind: 'htmlComment' }, summary: '' }
    case 'HorizontalRule': return { info: { kind: 'rule' }, summary: '' }
    case 'PageBreak': return { info: { kind: 'pageBreak' }, summary: '' }
    case 'CustomAnchor': return { info: { kind: 'anchor' }, summary: readAnchor(read(doc, block)) ?? '' }
    case 'CenterTag': return { info: { kind: read(doc, block).startsWith('</') ? 'centerEnd' : 'centerStart' }, summary: '' }
    case 'HTMLBlock': return { info: { kind: 'html' }, summary: '' }
    case 'LinkReference': return { info: { kind: 'reference' }, summary: read(doc, block.getChild('LinkLabel')).slice(1, -1) }
    default: {
      const child = block.firstChild
      if (child?.name === 'BlockId' && child.from === block.from) return { info: { kind: 'blockId' }, summary: read(doc, child).slice(1) }
      if (child && (child.name === 'Embed' || child.name === 'Image') && child.from === block.from &&
          !doc.sliceString(child.to, block.to).trim()) return media(doc, child)
      return { info: { kind: 'paragraph' }, ...inline(doc, block) }
    }
  }
}
