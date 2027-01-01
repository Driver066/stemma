import type { CustomCallout } from './calloutTypes'
import { allFormatEntries, formatEntry, LATEX_BAR, MARKDOWN_BAR, MARKDOWN_TOOLS } from './formatting'
import type { BarIcon, BarItem, Label } from './formatting'
import { TEXT_COLORS } from './textColors'

/**
 * The buttons of the format bar as the settings arrange them. A layout is
 * a list of ids: the id of an aid for a button (`md.bold`), the id of a
 * list for a button that offers it (`group.greek`), and `|` for a line
 * between buttons. Besides the buttons the bar has to start with, any aid
 * of their lists can have a button of its own, such as α or Heading 2.
 */

export type BarKind = 'markdown' | 'latex'

export const BAR_KINDS: readonly BarKind[] = ['markdown', 'latex']

export const SEPARATOR_ID = '|'

/** The layouts of the two bars; null for the bar as it comes. */
export type FormatBarLayouts = Record<BarKind, string[] | null>

export const DEFAULT_FORMAT_BAR_LAYOUTS: FormatBarLayouts = { markdown: null, latex: null }

/** The most buttons a layout keeps, against a broken settings file. */
const MOST_ITEMS = 300

function barOf(kind: BarKind): BarItem[] {
  return kind === 'markdown' ? MARKDOWN_BAR : LATEX_BAR
}

/** The id of a button of the bar. */
export function itemId(item: BarItem): string {
  if (item.kind === 'separator') return SEPARATOR_ID
  return item.kind === 'button' ? item.entry : item.id
}

/** The bar as it comes, as ids. */
export function defaultLayout(kind: BarKind): string[] {
  return barOf(kind).map(itemId)
}

export interface BarChoice {
  id: string
  item: Exclude<BarItem, { kind: 'separator' }>
  from: Label
}

const groups = {
  menus: { en: 'Menus', zh: '菜单' },
  styles: { en: 'Text styles', zh: '文字样式' },
  colors: { en: 'Colors', zh: '颜色' },
  paragraphs: { en: 'Paragraphs', zh: '段落' },
  notes: { en: 'Note syntax', zh: '笔记语法' },
  insert: { en: 'Insert', zh: '插入' },
  callouts: { en: 'Callouts', zh: 'Callout' },
  math: { en: 'Math', zh: '公式' },
  templates: { en: 'Templates', zh: '模板' }
}

function category(id: string, tools: BarItem[]): Label {
  if (id.startsWith('md.callout.')) return groups.callouts
  if (/^md\.(color|background)\./.test(id)) return groups.colors
  if (/^md\.(paragraph|h[1-6]|bullet|ordered|task|quote|center)$/.test(id)) return groups.paragraphs
  if (/^md\.(comment|footnote|inlineFootnote|blockId|anchor|wikilink|embed)$/.test(id)) return groups.notes
  if (/^md\.(link|table|codeblock|hr|drawing|break)/.test(id)) return groups.insert
  if (/^tex\.template\./.test(id)) return groups.templates
  if (/^tex\.(item|newline|newpage|includegraphics)$/.test(id)) return groups.insert
  if (/^(md|tex)\.(inlineMath|blockMath|displayMath)$/.test(id)) return groups.math
  if (id.startsWith('md.')) return groups.styles
  for (const item of tools) {
    if (item.kind === 'choose' && item.id !== 'group.math' && item.entries.includes(id)) return item.label
  }
  return id.startsWith('math.') ? groups.math : groups.styles
}

function single(id: string, from: Label): BarChoice {
  return { id, item: { kind: 'button', entry: id, icon: entryIcon(id) }, from }
}

const pools = new Map<BarKind, BarChoice[]>()

/** Every applicable command is available, whether or not it appears on the default bar. */
export function barChoices(kind: BarKind, custom: readonly CustomCallout[] = []): readonly BarChoice[] {
  let pool = pools.get(kind)
  if (!pool) {
    const tools = kind === 'markdown' ? MARKDOWN_TOOLS : LATEX_BAR
    pool = []
    for (const item of tools) {
      if (item.kind === 'choose') pool.push({ id: item.id, item, from: groups.menus })
    }
    const prefix = kind === 'markdown' ? 'md.' : 'tex.'
    const chemistry = tools.find((item) => item.kind === 'choose' && item.id === 'group.chemistry')
    for (const { id } of allFormatEntries()) {
      if (id.startsWith(prefix) || id.startsWith('math.') || (chemistry?.kind === 'choose' && chemistry.entries.includes(id))) {
        pool.push(single(id, category(id, tools)))
      }
    }
    pools.set(kind, pool)
  }
  if (kind !== 'markdown' || !custom.length) return pool
  const known = new Set(pool.map((choice) => choice.id))
  const extra = new Set(custom.map(({ id }) => `md.callout.${id}`))
  return [...pool, ...[...extra].filter((id) => !known.has(id) && formatEntry(id)).map((id) => single(id, groups.callouts))]
}

/** A pinned custom callout keeps working even if its color override is removed. */
export function barChoice(kind: BarKind, id: string): BarChoice | undefined {
  const choice = barChoices(kind).find((choice) => choice.id === id)
  if (!choice && kind === 'markdown' && id.startsWith('md.callout.') && formatEntry(id)) return single(id, groups.callouts)
  return choice
}

/**
 * The buttons a bar shows: for a layout, its buttons in its order, without
 * ids the bar does not know, a button twice, or lines at the ends or side
 * by side.
 */
export function barItems(kind: BarKind, layout: readonly string[] | null): BarItem[] {
  if (!layout) return barOf(kind)
  const items: BarItem[] = []
  const shown = new Set<string>()
  for (const id of layout) {
    if (id === SEPARATOR_ID) {
      if (items.length > 0 && items[items.length - 1].kind !== 'separator') items.push({ kind: 'separator' })
      continue
    }
    const choice = barChoice(kind, id)
    if (!choice || shown.has(id)) continue
    shown.add(id)
    items.push(choice.item)
  }
  if (items[items.length - 1]?.kind === 'separator') items.pop()
  return items
}

/** A layout read from the settings: a list of ids, or null for the bar as it comes. */
export function normalizeLayout(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  return value.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length < 100).slice(0, MOST_ITEMS)
}

export function normalizeLayouts(value: unknown): FormatBarLayouts {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return { markdown: normalizeLayout(input.markdown), latex: normalizeLayout(input.latex) }
}

/** Whether a layout shows the bar as it comes. */
export function isDefaultLayout(kind: BarKind, layout: readonly string[] | null): boolean {
  if (!layout) return true
  const shown = barItems(kind, layout).map(itemId)
  const original = defaultLayout(kind)
  return shown.length === original.length && shown.every((id, index) => id === original[index])
}

/**
 * The layout of a bar in force, as the settings list it: its own, or the
 * bar as it comes, without ids the bar does not know, a button twice or
 * two lines side by side. A line at an end stays, so that one just added
 * shows; the bar itself leaves it out.
 */
export function currentLayout(kind: BarKind, layout: readonly string[] | null): string[] {
  if (!layout) return defaultLayout(kind)
  const ids: string[] = []
  for (const id of layout) {
    if (id === SEPARATOR_ID) {
      if (ids[ids.length - 1] !== SEPARATOR_ID) ids.push(id)
    } else if (barChoice(kind, id) && !ids.includes(id)) ids.push(id)
  }
  return ids
}

/** The layout with a button taken off. */
export function withoutItem(layout: readonly string[], index: number): string[] {
  return layout.filter((_, at) => at !== index)
}

/** The layout with the button at `from` moved to `to`. */
export function movedItem(layout: readonly string[], from: number, to: number): string[] {
  if (from === to || from < 0 || from >= layout.length) return [...layout]
  const next = [...layout]
  const [moved] = next.splice(from, 1)
  next.splice(Math.max(0, Math.min(to, next.length)), 0, moved)
  return next
}

/**
 * How an aid looks as a button of its own: as in the bar if it has a
 * button there; Greek letters and symbols as themselves; headings as H1–H6;
 * colors as a dot of the color; math and chemistry typeset; anything else
 * as the start of its name.
 */
export function entryIcon(id: string): BarIcon {
  for (const bar of [MARKDOWN_TOOLS, LATEX_BAR]) {
    const button = bar.find((item) => item.kind === 'button' && item.entry === id)
    if (button && button.kind === 'button') return button.icon
  }
  const entry = formatEntry(id)
  if (id.startsWith('md.callout.')) return { callout: id.slice('md.callout.'.length) }
  if (id.startsWith('math.greek.')) return { text: entry?.label.en ?? '?', style: 'serif' }
  const heading = /^md\.h([1-6])$/.exec(id)
  if (heading) return { text: `H${heading[1]}`, style: 'bold' }
  if (id === 'md.paragraph') return { text: '¶' }
  if (id === 'md.background.none') return { icon: 'background' }
  if (id.startsWith('md.background.')) return { swatch: id.slice('md.background.'.length), background: true }
  const color = /^md\.color\.(.+)$/.exec(id)
  if (color && TEXT_COLORS.some((known) => known.id === color[1])) return { swatch: color[1] }
  if (id === 'md.color.none') return { icon: 'textColor' }
  const syntax = entry?.syntax
  if (syntax && (id.startsWith('math.') || id === 'chem.ce' || id === 'chem.pu') && /[\\^_{]/.test(syntax)) {
    return { math: syntax.startsWith('\\left') || syntax.startsWith('\\frac') ? `\\scriptstyle ${syntax}` : syntax }
  }
  if (syntax && id.startsWith('chem.') && !/[`⌬]/.test(syntax) && syntax.length <= 12) return { math: `\\ce{${syntax}}` }
  return { short: true }
}

/** The start of a name, for a button with no picture: Fig for Figure, 定理 for 定理. */
export function shortName(name: string): string {
  const latin = /^[A-Za-z][A-Za-z+]*/.exec(name)
  if (latin) return latin[0].slice(0, 3)
  return [...name.replace(/\s.*$/, '')].slice(0, 2).join('')
}
