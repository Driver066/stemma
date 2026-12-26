/**
 * Kinds of callout: the ones that come with the app, and the user's own,
 * made in the settings or read from Obsidian's Callout Manager plugin.
 *
 * A kind has a color and an icon. The colors that come with the app are
 * names that follow the light or dark look; the user's own are `#rrggbb`.
 */

/** Icons drawn on a 16 by 16 grid, as one SVG path each, stroked. */
export const CALLOUT_ICONS = {
  pencil: 'M11 2.5l2.5 2.5L6 12.5l-3 .5.5-3z',
  info: 'M8 14A6 6 0 108 2a6 6 0 000 12zM8 7.2v3.6M8 5.1v.1',
  clipboard: 'M5.5 3.5h-2v10h9v-10h-2M5.5 2.5h5v2h-5zM5.5 8h5M5.5 10.5h3.5',
  checkCircle: 'M8 14A6 6 0 108 2a6 6 0 000 12zM5.5 8.2l1.8 1.8 3.2-3.6',
  flame:
    'M8 14c2.4 0 4.2-1.8 4.2-4.2 0-2-1.2-3.3-2.3-4.6C9.2 4.3 8.6 3.3 8.5 2c-2 1.3-3 3-3 4.6 0 .7.2 1.4.5 2-.9-.3-1.5-1-1.7-1.8-.4.8-.6 1.7-.6 2.6C3.7 12.2 5.6 14 8 14z',
  check: 'M3.5 8.5l3 3 6-7',
  question:
    'M8 14A6 6 0 108 2a6 6 0 000 12zM6.3 6.3a1.8 1.8 0 113 1.4c-.7.5-1.3.9-1.3 1.7M8 11.3v.1',
  warning: 'M8 2.5l6 10.5H2zM8 6.5v3M8 11.3v.1',
  cross: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
  bolt: 'M9 1.5L3.5 9H8l-1 5.5L12.5 7H8z',
  bug: 'M5.5 6.5a2.5 2.5 0 015 0v3a2.5 2.5 0 01-5 0zM3 8h2.5M10.5 8H13M3.5 12l2-1.3M12.5 12l-2-1.3M4 4.5l1.8 1.2M12 4.5l-1.8 1.2',
  list: 'M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.1M2.5 8h.1M2.5 12h.1',
  quote: 'M3 9.5c0-3 1.2-4.8 3.2-5.5M3 9.5h3v3H3zM9.5 9.5c0-3 1.2-4.8 3.2-5.5M9.5 9.5h3v3h-3z',
  book: 'M2.5 3.5c2-.6 3.8-.4 5.5.6 1.7-1 3.5-1.2 5.5-.6v9c-2-.6-3.8-.4-5.5.6-1.7-1-3.5-1.2-5.5-.6zM8 4.1v9',
  bookMarked:
    'M2.5 3.5c2-.6 3.8-.4 5.5.6 1.7-1 3.5-1.2 5.5-.6v9c-2-.6-3.8-.4-5.5.6-1.7-1-3.5-1.2-5.5-.6zM8 4.1v9M10 3.4v4l1-.8 1 .8v-4.2',
  bookmark: 'M4.5 2.5h7v11L8 11l-3.5 2.5z',
  square: 'M4.5 4.5h7v7h-7z',
  bubble: 'M2.5 3.5h11V11H8l-3 2.5V11H2.5z',
  star: 'M8 2l1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 11.3l-3.7 2 .8-4.1L2 6.3l4.2-.5z',
  lightbulb: 'M6 11.5h4M6.5 13.5h3M8 2a4 4 0 00-2.4 7.2c.3.3.4.7.4 1.1v1.2h4v-1.2c0-.4.1-.8.4-1.1A4 4 0 008 2z',
  target: 'M8 14A6 6 0 108 2a6 6 0 000 12zM8 11a3 3 0 100-6 3 3 0 000 6zM8 8.1v-.2',
  flask: 'M6.5 2.5h3M7 2.5v4L3 13.5h10l-4-7v-4M4.6 10.5h6.8',
  sigma: 'M12 3H4l4.5 5L4 13h8',
  pin: 'M8 14.5s4.5-4.4 4.5-8a4.5 4.5 0 00-9 0c0 3.6 4.5 8 4.5 8zM8 8a1.6 1.6 0 100-3.2A1.6 1.6 0 008 8z',
  link: 'M7 9a2.8 2.8 0 004 0l2-2a2.8 2.8 0 00-4-4l-.8.8M9 7a2.8 2.8 0 00-4 0l-2 2a2.8 2.8 0 004 4l.8-.8',
  calendar: 'M2.5 4h11v9.5h-11zM2.5 7h11M5.5 2.5v3M10.5 2.5v3',
  flag: 'M3.5 14V2.5M3.5 3h8l-1.5 3 1.5 3h-8',
  eye: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 10a2 2 0 100-4 2 2 0 000 4z',
  gear: 'M8 10a2 2 0 100-4 2 2 0 000 4zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4',
  heart: 'M8 13.5S2 10 2 6a3 3 0 016-1 3 3 0 016 1c0 4-6 7.5-6 7.5z',
  code: 'M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5M9 3l-2 10'
} as const

export type CalloutIcon = keyof typeof CALLOUT_ICONS

export const CALLOUT_ICON_NAMES = Object.keys(CALLOUT_ICONS) as CalloutIcon[]

/** The colors that come with the app; they follow the light or dark look. */
export const NAMED_COLORS = ['blue', 'teal', 'green', 'orange', 'red', 'purple', 'gray'] as const
export type NamedColor = (typeof NAMED_COLORS)[number]

/** A kind's color: a named color, or the user's own as `#rrggbb`. */
export type CalloutColor = NamedColor | `#${string}`

export interface CalloutKind {
  color: CalloutColor
  icon: CalloutIcon
}

/** The kinds that come with the app: Obsidian's, then those of math and physics notes. */
export const BUILT_IN_CALLOUTS: Readonly<Record<string, CalloutKind>> = {
  note: { color: 'blue', icon: 'pencil' },
  abstract: { color: 'teal', icon: 'clipboard' },
  summary: { color: 'teal', icon: 'clipboard' },
  tldr: { color: 'teal', icon: 'clipboard' },
  info: { color: 'blue', icon: 'info' },
  todo: { color: 'blue', icon: 'checkCircle' },
  tip: { color: 'teal', icon: 'flame' },
  hint: { color: 'teal', icon: 'flame' },
  important: { color: 'teal', icon: 'flame' },
  success: { color: 'green', icon: 'check' },
  check: { color: 'green', icon: 'check' },
  done: { color: 'green', icon: 'check' },
  question: { color: 'orange', icon: 'question' },
  help: { color: 'orange', icon: 'question' },
  faq: { color: 'orange', icon: 'question' },
  warning: { color: 'orange', icon: 'warning' },
  caution: { color: 'orange', icon: 'warning' },
  attention: { color: 'orange', icon: 'warning' },
  failure: { color: 'red', icon: 'cross' },
  fail: { color: 'red', icon: 'cross' },
  missing: { color: 'red', icon: 'cross' },
  danger: { color: 'red', icon: 'bolt' },
  error: { color: 'red', icon: 'bolt' },
  bug: { color: 'red', icon: 'bug' },
  example: { color: 'purple', icon: 'list' },
  quote: { color: 'gray', icon: 'quote' },
  cite: { color: 'gray', icon: 'quote' },
  // For coursework.
  theorem: { color: 'purple', icon: 'book' },
  lemma: { color: 'purple', icon: 'book' },
  proposition: { color: 'purple', icon: 'book' },
  corollary: { color: 'purple', icon: 'book' },
  definition: { color: 'blue', icon: 'bookmark' },
  proof: { color: 'gray', icon: 'square' },
  remark: { color: 'gray', icon: 'bubble' },
  exercise: { color: 'orange', icon: 'pencil' },
  problem: { color: 'orange', icon: 'pencil' },
  solution: { color: 'green', icon: 'check' },
  formula: { color: 'teal', icon: 'sigma' },
  /** What a problem gives: definitions and assumptions, which the working may use and which are not checked. */
  given: { color: 'gray', icon: 'clipboard' }
}

/** The kinds that Obsidian itself knows, for completing `> [!`; the others are aliases or the app's own. */
export const OBSIDIAN_CALLOUTS = [
  'note', 'abstract', 'info', 'todo', 'tip', 'success', 'question', 'warning', 'failure', 'danger', 'bug', 'example', 'quote'
] as const

/** A kind of the user's own, or a change to one that comes with the app. */
export interface CustomCallout {
  /** The name written in `[!name]`, in lower case. */
  id: string
  color: CalloutColor
  icon: CalloutIcon
}

export const MAX_CUSTOM_CALLOUTS = 200

const ID = /^[^\s\]|[]{1,40}$/

export function isCalloutId(id: string): boolean {
  return ID.test(id)
}

function isColor(value: unknown): value is CalloutColor {
  return (
    typeof value === 'string' &&
    ((NAMED_COLORS as readonly string[]).includes(value) || /^#[0-9a-f]{6}$/i.test(value))
  )
}

function isIcon(value: unknown): value is CalloutIcon {
  return typeof value === 'string' && Object.hasOwn(CALLOUT_ICONS, value)
}

/** Turns anything, such as settings written by hand, into a list of valid kinds, one per name. */
export function normalizeCustomCallouts(raw: unknown): CustomCallout[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const kinds: CustomCallout[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const { id, color, icon } = item as Record<string, unknown>
    if (typeof id !== 'string') continue
    const name = id.trim().toLowerCase()
    if (!isCalloutId(name) || seen.has(name)) continue
    seen.add(name)
    kinds.push({
      id: name,
      color: isColor(color) ? (color.toLowerCase() as CalloutColor) : 'blue',
      icon: isIcon(icon) ? icon : 'pencil'
    })
    if (kinds.length >= MAX_CUSTOM_CALLOUTS) break
  }
  return kinds
}

/**
 * The icon that stands in for a Lucide icon of Obsidian's, by the words in
 * its name; the app draws a few dozen icons of its own, not Lucide's.
 */
export function iconForLucide(name: string): CalloutIcon {
  const words = name.toLowerCase().replace(/^lucide-/, '')
  const rules: [RegExp, CalloutIcon][] = [
    [/book-?marked|book-?open-?check/, 'bookMarked'],
    [/book|library|notebook/, 'book'],
    [/bookmark/, 'bookmark'],
    [/pencil|pen|edit|highlighter/, 'pencil'],
    [/info/, 'info'],
    [/clipboard|list-?checks/, 'clipboard'],
    [/check-?circle|circle-?check/, 'checkCircle'],
    [/check/, 'check'],
    [/flame|fire/, 'flame'],
    [/help|question/, 'question'],
    [/alert|warning|triangle/, 'warning'],
    [/zap|bolt/, 'bolt'],
    [/^x|-x|cross|ban/, 'cross'],
    [/bug/, 'bug'],
    [/list/, 'list'],
    [/quote/, 'quote'],
    [/square|box/, 'square'],
    [/message|chat|comment/, 'bubble'],
    [/star|sparkle/, 'star'],
    [/lightbulb|lamp|idea/, 'lightbulb'],
    [/target|crosshair|focus/, 'target'],
    [/flask|beaker|test-?tube|atom/, 'flask'],
    [/sigma|function|calculator|pi|variable/, 'sigma'],
    [/pin|map/, 'pin'],
    [/link/, 'link'],
    [/calendar|clock/, 'calendar'],
    [/flag/, 'flag'],
    [/eye/, 'eye'],
    [/settings|cog|gear|wrench/, 'gear'],
    [/heart/, 'heart'],
    [/code|terminal|brackets/, 'code']
  ]
  for (const [pattern, icon] of rules) if (pattern.test(words)) return icon
  return 'pencil'
}

/** `"125, 103, 233"`, as Obsidian writes a callout's color, as `#7d67e9`. */
export function colorFromRgb(text: string): CalloutColor | null {
  const parts = text.split(',').map((part) => Number(part.trim()))
  if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null
  return `#${parts.map((part) => part.toString(16).padStart(2, '0')).join('')}`
}

/**
 * The kinds that Obsidian's Callout Manager plugin adds or changes, read
 * from its data.json: the names under `callouts.custom`, and the color and
 * icon in the last change of each entry of `callouts.settings`.
 */
export function calloutsFromCalloutManager(raw: unknown): CustomCallout[] {
  if (typeof raw !== 'object' || raw === null) return []
  const callouts = (raw as { callouts?: unknown }).callouts
  if (typeof callouts !== 'object' || callouts === null) return []
  const { custom, settings } = callouts as { custom?: unknown; settings?: unknown }
  const ids = new Set<string>(Array.isArray(custom) ? custom.filter((id): id is string => typeof id === 'string') : [])
  const changes = new Map<string, { color?: string; icon?: string }>()
  if (typeof settings === 'object' && settings !== null) {
    for (const [id, list] of Object.entries(settings as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue
      const merged: { color?: string; icon?: string } = {}
      for (const entry of list) {
        const change = (entry as { changes?: unknown } | null)?.changes
        if (typeof change !== 'object' || change === null) continue
        const { color, icon } = change as Record<string, unknown>
        if (typeof color === 'string') merged.color = color
        if (typeof icon === 'string') merged.icon = icon
      }
      if (merged.color !== undefined || merged.icon !== undefined) {
        changes.set(id, merged)
        ids.add(id)
      }
    }
  }
  const kinds: CustomCallout[] = []
  for (const id of ids) {
    const name = id.trim().toLowerCase()
    if (!isCalloutId(name)) continue
    const base = BUILT_IN_CALLOUTS[name] ?? { color: 'blue', icon: 'pencil' }
    const change = changes.get(id)
    kinds.push({
      id: name,
      color: (change?.color && colorFromRgb(change.color)) || base.color,
      icon: change?.icon ? iconForLucide(change.icon) : base.icon
    })
  }
  return normalizeCustomCallouts(kinds)
}

/**
 * Every kind, by name: those that come with the app, then those read from
 * Callout Manager, then the user's own from the settings, each later one
 * winning for the same name.
 */
export function calloutKinds(...layers: readonly CustomCallout[][]): Map<string, CalloutKind> {
  const kinds = new Map<string, CalloutKind>(Object.entries(BUILT_IN_CALLOUTS))
  for (const layer of layers) for (const kind of layer) kinds.set(kind.id, { color: kind.color, icon: kind.icon })
  return kinds
}

/** A kind's color as CSS. */
export function calloutCssColor(color: CalloutColor): string {
  if (color.startsWith('#')) return color
  return color === 'gray' ? 'var(--text-muted)' : `var(--icon-${color})`
}

/** Kinds of callout that end with a ∎, as a proof does in LaTeX. */
export const QED_KINDS: ReadonlySet<string> = new Set(['proof'])

/**
 * True if the text of a proof already ends with its own mark, as `$\blacksquare$`,
 * `\qed` or `∎`, so that no second one is drawn.
 */
export function endsWithQed(text: string): boolean {
  const end = text.replace(/[\s>$]+$/, '')
  return /(?:\\(?:blacksquare|square|qed|qedsymbol|qedhere|Box|hfill\s*\\blacksquare)|[∎□■◻◼])$/.test(end)
}

export interface Callout {
  /** The kind as written, in lower case. */
  kind: string
  /** The title written after the kind, or '' to use the kind's own name. */
  title: string
  /**
   * `-` if the callout starts folded, `+` if it starts open but can be
   * folded, and null if it cannot be folded.
   */
  fold: '+' | '-' | null
  /** Where `[!kind]` starts in the line, and where the title starts. */
  markFrom: number
  titleFrom: number
}

/** Reads the first line of a quote as the start of a callout, if it is one. */
export function parseCallout(line: string): Callout | null {
  const match = /^([ \t]*>[ \t]?)\[!([^\]|]+)(?:\|[^\]]*)?\]([+-]?)[ \t]*/.exec(line)
  if (!match) return null
  return {
    kind: match[2].trim().toLowerCase(),
    title: line.slice(match[0].length).trim(),
    fold: match[3] === '+' || match[3] === '-' ? match[3] : null,
    markFrom: match[1].length,
    titleFrom: match[0].length
  }
}
