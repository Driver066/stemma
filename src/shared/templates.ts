/**
 * Templates, as Obsidian's core Templates plugin reads them: notes in a
 * templates folder, inserted at the cursor with `{{title}}`, `{{date}}` and
 * `{{time}}` filled in. `{{date:YYYY-MM-DD}}` and `{{time:HH:mm}}` give a
 * format of their own, in Moment.js's tokens. Stemma adds `{{folder}}`, the
 * name of the note's folder, which in a course vault is the course.
 */

import { parse, stringify } from 'yaml'

export interface TemplateSettings {
  /** The templates folder, from the workspace's root. Empty: none. */
  folder: string
  dateFormat: string
  timeFormat: string
}

export const DEFAULT_TEMPLATE_SETTINGS: TemplateSettings = { folder: 'Templates', dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' }

/** Obsidian's settings for its Templates plugin, from `.obsidian/templates.json`, over the defaults. */
export function templateSettings(raw: unknown, fallback: TemplateSettings = DEFAULT_TEMPLATE_SETTINGS): TemplateSettings {
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const text = (value: unknown, otherwise: string): string =>
    typeof value === 'string' && value.trim() !== '' ? value.trim() : otherwise
  return {
    folder: text(input.folder, fallback.folder).replace(/^\/+|\/+$/g, ''),
    dateFormat: text(input.dateFormat, fallback.dateFormat),
    timeFormat: text(input.timeFormat, fallback.timeFormat)
  }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const pad = (value: number, width = 2): string => String(value).padStart(width, '0')

/** The ISO week of the year. */
function isoWeek(date: Date): number {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const weekday = day.getUTCDay() || 7
  day.setUTCDate(day.getUTCDate() + 4 - weekday)
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1))
  return Math.ceil(((day.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
}

/**
 * A date in Moment.js's format tokens: years, months, days, weekdays, hours,
 * minutes, seconds and weeks. Text in `[brackets]` is kept as written.
 */
export function formatDate(date: Date, format: string): string {
  const tokens: Record<string, () => string> = {
    YYYY: () => String(date.getFullYear()),
    YY: () => pad(date.getFullYear() % 100),
    MMMM: () => MONTHS[date.getMonth()],
    MMM: () => MONTHS[date.getMonth()].slice(0, 3),
    MM: () => pad(date.getMonth() + 1),
    M: () => String(date.getMonth() + 1),
    DD: () => pad(date.getDate()),
    D: () => String(date.getDate()),
    dddd: () => DAYS[date.getDay()],
    ddd: () => DAYS[date.getDay()].slice(0, 3),
    d: () => String(date.getDay()),
    HH: () => pad(date.getHours()),
    H: () => String(date.getHours()),
    hh: () => pad(date.getHours() % 12 || 12),
    h: () => String(date.getHours() % 12 || 12),
    mm: () => pad(date.getMinutes()),
    m: () => String(date.getMinutes()),
    ss: () => pad(date.getSeconds()),
    s: () => String(date.getSeconds()),
    A: () => (date.getHours() < 12 ? 'AM' : 'PM'),
    a: () => (date.getHours() < 12 ? 'am' : 'pm'),
    WW: () => pad(isoWeek(date)),
    W: () => String(isoWeek(date))
  }
  return format.replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|d|HH|H|hh|h|mm|m|ss|s|A|a|WW|W/g, (token, literal?: string) =>
    literal !== undefined ? literal : tokens[token]()
  )
}

export interface TemplateContext {
  /** The note's name, without `.md`. */
  title: string
  /** The name of the note's folder; empty at the root. */
  folder: string
  now: Date
  settings: TemplateSettings
}

/** A template's text with its variables filled in. Unknown variables stay as written. */
export function fillTemplate(text: string, context: TemplateContext): string {
  return text.replace(/\{\{\s*(title|folder|date|time)\s*(?::([^}]*))?\}\}/gi, (whole, name: string, format?: string) => {
    switch (name.toLowerCase()) {
      case 'title':
        return context.title
      case 'folder':
        return context.folder
      case 'date':
        return formatDate(context.now, format?.trim() || context.settings.dateFormat)
      case 'time':
        return formatDate(context.now, format?.trim() || context.settings.timeFormat)
      default:
        return whole
    }
  })
}

/** Front matter: `---` lines around YAML, the closing one on a line of its own. */
const FRONT_MATTER = /^---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/

/** Splits front matter from the rest of a note. */
export function splitFrontMatter(text: string): { data: Record<string, unknown> | null; raw: string; body: string } {
  const match = FRONT_MATTER.exec(text)
  if (!match) return { data: null, raw: '', body: text }
  let data: unknown = null
  try {
    data = parse(match[1] ?? '') ?? {}
  } catch {
    data = null
  }
  const valid = typeof data === 'object' && data !== null && !Array.isArray(data)
  return { data: valid ? (data as Record<string, unknown>) : null, raw: match[0], body: text.slice(match[0].length) }
}

export interface Insertion {
  /** The note's new front matter, to replace the old (or to go at the top), or null to leave it. */
  frontMatter: { from: number; to: number; text: string } | null
  /** What goes at the cursor. */
  body: string
}

/**
 * How a filled template goes into a note: its body at the cursor, and its
 * properties into the note's front matter, as in Obsidian. Properties the
 * note already has keep their values.
 */
export function insertTemplate(note: string, filled: string): Insertion {
  const template = splitFrontMatter(filled)
  if (template.data === null || Object.keys(template.data).length === 0) {
    return { frontMatter: null, body: template.data === null && template.raw === '' ? filled : template.body }
  }
  const existing = splitFrontMatter(note)
  if (existing.raw !== '' && existing.data === null) {
    // Front matter that cannot be read is left alone, and the template's goes with its body.
    return { frontMatter: null, body: filled }
  }
  const merged = { ...template.data, ...(existing.data ?? {}) }
  const text = `---\n${stringify(merged).trimEnd()}\n---\n`
  return { frontMatter: { from: 0, to: existing.raw.length, text }, body: template.body }
}

/** Templates that come with the app, shown besides the user's own. */
export const BUILT_IN_TEMPLATES: Record<'en' | 'zh-CN', { name: string; text: string }[]> = {
  en: [
    {
      name: 'Homework',
      text: '---\ncourse: {{folder}}\ndate: {{date}}\n---\n# {{title}}\n\n## Problem 1\n\n> [!problem]\n> \n\n### Solution\n\n\n## Problem 2\n\n> [!problem]\n> \n\n### Solution\n\n'
    },
    {
      name: 'Lecture notes',
      text: '---\ncourse: {{folder}}\ndate: {{date}}\n---\n# {{title}}\n\n> [!summary] Key points\n> \n\n## \n\n'
    }
  ],
  'zh-CN': [
    {
      name: '作业',
      text: '---\ncourse: {{folder}}\ndate: {{date}}\n---\n# {{title}}\n\n## 题 1\n\n> [!problem] 题意\n> \n\n### 解\n\n\n## 题 2\n\n> [!problem] 题意\n> \n\n### 解\n\n'
    },
    {
      name: '课堂笔记',
      text: '---\ncourse: {{folder}}\ndate: {{date}}\n---\n# {{title}}\n\n> [!summary] 要点\n> \n\n## \n\n'
    }
  ]
}
