import {
  AlignCenter, Braces, CodeXml, FileImage, FileMinus2, FlaskConical, Hash, Image, Link2, List, ListChecks,
  ListOrdered, MessageSquareDashed, Quote, SeparatorHorizontal, Sigma, Table2
} from 'lucide-react'
import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { CALLOUT_ICONS, calloutCssColor } from '../../../shared/calloutTypes'
import { calloutKind, defaultTitle, subscribeCalloutKinds } from '../editor/callouts'
import type { BlockInfo, ParagraphPreview } from '../editor/paragraphPreview'
import { t } from '../i18n'

function CalloutLabel({ name }: { name: string }) {
  const { color, icon } = useSyncExternalStore(subscribeCalloutKinds, () => calloutKind(name))
  return (
    <span className="paragraph-callout" style={{ color: calloutCssColor(color) }}>
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={CALLOUT_ICONS[icon]} /></svg>
      <span>{defaultTitle(name)}</span>
    </span>
  )
}

const icons = {
  quote: Quote, math: Sigma, image: Image, structure: FileImage, drawing: FileImage, embed: FileImage,
  rule: SeparatorHorizontal, pageBreak: FileMinus2, comment: MessageSquareDashed, htmlComment: MessageSquareDashed,
  anchor: Link2, centerStart: AlignCenter, centerEnd: AlignCenter, html: Braces, reference: Link2, blockId: Hash
}

function label(info: BlockInfo): { name: string; icon?: ReactNode; count?: string } {
  switch (info.kind) {
    case 'paragraph': return { name: '' }
    case 'heading': return { name: 'h' + info.level }
    case 'callout': return { name: defaultTitle(info.name) }
    case 'list':
    case 'ordered': return {
      name: t(`paragraphs.${info.kind}`),
      icon: info.kind === 'list' ? <List size={13} /> : <ListOrdered size={13} />,
      count: t(info.count === 1 ? 'paragraphs.item' : 'paragraphs.items', { count: String(info.count) })
    }
    case 'tasks': return {
      name: t('paragraphs.tasks'), icon: <ListChecks size={13} />,
      count: t('paragraphs.progress', { done: String(info.done), count: String(info.count) })
    }
    case 'table': return {
      name: t('paragraphs.table'), icon: <Table2 size={13} />,
      count: t('paragraphs.dimensions', { rows: String(info.rows), columns: String(info.columns) })
    }
    case 'code': return {
      name: info.language || t('paragraphs.code'), icon: <CodeXml size={14} />,
      count: info.closed ? t(info.lines === 1 ? 'paragraphs.line' : 'paragraphs.lines', { count: String(info.lines) }) : t('paragraphs.unclosed')
    }
    case 'lab': return { name: t('lab.menu'), icon: <FlaskConical size={13} /> }
    case 'footnote': return { name: t('paragraphs.footnote', { label: info.label }), icon: <Hash size={13} /> }
    default: {
      const Icon = icons[info.kind]
      return { name: t(`paragraphs.${info.kind}`), icon: <Icon size={13} /> }
    }
  }
}

function inlineText(row: ParagraphPreview): ReactNode {
  if (!row.inlineCode) return row.summary
  const parts: ReactNode[] = []
  let pos = 0
  for (const { from, to } of row.inlineCode) {
    parts.push(row.summary.slice(pos, from), <code key={from}>{row.summary.slice(from, to)}</code>)
    pos = to
  }
  parts.push(row.summary.slice(pos))
  return parts
}

/** Both jump and reorder buttons use the same visible words, tooltip and accessible name. */
export function paragraphLabel(row: ParagraphPreview, custom: string | undefined, number: number) {
  const { info } = row
  const { name, icon, count } = label(info)
  const fallback = info.kind === 'lab' ? t(`lab.${info.experiment}`) : info.kind === 'code'
    ? t('paragraphs.emptyCode') : !name ? t('paragraphs.paragraph') : ''
  const text = custom ?? (row.summary || fallback)
  const spoken = info.kind === 'heading' ? t('paragraphs.heading', { level: String(info.level) }) : name
  const prefix = [spoken, count].filter(Boolean).join(' · ')
  const preview = !custom && info.kind === 'code' && info.preview
  const full = [prefix, text].filter(Boolean).join(' · ')
  return {
    title: preview ? prefix + '\n' + preview : full,
    'aria-label': t('paragraphs.number', { number: String(number), text: full }),
    children: (
      <span className="paragraph-summary" data-kind={info.kind} data-custom={!!custom}>
        {name && <span className="paragraph-kind">
          {info.kind === 'callout' ? <CalloutLabel name={info.name} /> : <>{icon}<span>{name}</span></>}
          {count && <small>{count}</small>}
        </span>}
        {text && <span className="paragraph-text">{custom || !row.summary ? text : inlineText(row)}</span>}
        {preview && <span className="paragraph-code-preview">{preview}</span>}
      </span>
    )
  }
}
