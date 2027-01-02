import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import type { Card, Grade } from 'ts-fsrs'
import type { Token } from 'markdown-it'
import { qualifyLocalLinks, rewriteLinks } from './links'
import type { WikiLink } from './links'
import { formatOf, noteParser, withoutHidden } from './noteMarkdown'

import type { MaskedPicture } from './imageTape'
import type { PdfPlace } from './synctex'

export interface Citation extends PdfPlace { pdf: string }
export interface Choice { text: string; correct: boolean }
export const defaultChoices = (): Choice[] => [{ text: '', correct: true }, { text: '', correct: false }]
export type Face = 'front' | 'back'
export type CardKind = 'basic' | 'single' | 'cloze' | 'word' | 'choice' | 'occlusion'
export type Practice = 'daily' | 'free' | 'mistakes'
export interface CardText {
  kind: CardKind
  front: string
  back: string
  /** One Markdown value per accepted meaning or per alternative to a numbered blank. */
  alternatives: Record<string, string[]>
  source?: string
  citations?: Citation[]
  picture?: MaskedPicture
  choices?: Choice[]
  multiple?: boolean
  ankiId?: string
}
export interface StudyCard extends CardText {
  id: string
  deck: string
  schedule: Card
  started?: number
  trouble: boolean
  attempts: number
  misses: number
  version: number
}
export interface Deck { id: string; name: string; newLimit: number }
export interface Library {
  decks: Deck[]
  cards: StudyCard[]
  revision: number
}
export interface Gap { id: string; from: number; to: number; text: string }

export const blankCard = (): CardText => ({ kind: 'basic', front: '', back: '', alternatives: {} })
export const grades = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const
export type { Grade }

export function createCard(text: CardText, deck: string, now: Date): StudyCard {
  return { ...text, deck, id: crypto.randomUUID(), schedule: createEmptyCard(now), version: 0, trouble: false, attempts: 0, misses: 0 }
}

/** PDF selection and text-only OCR supply prose, unlike the note editor and mixed OCR. */
export function literalExcerpt(text: string): string {
  return text.replace(/[\\`*_{}[\]$#~|<>^%=&!]/g, '\\$&')
    .replace(/^(\s*)([+-])(?=\s)/gm, '$1\\$2')
    .replace(/^(\s*\d+)([.)])(?=\s)/gm, '$1\\$2')
}

export function appendSelection(card: CardText, face: Face, text: string, source: string, files: readonly string[]): CardText {
  let addition = text.replace(/%%\/?tape%%/g, '').trim()
  if (!addition) return card
  // Both faces share the first note's base path. Move only the incoming
  // Markdown, preserving the file each embedded image or wiki link names.
  if (card.source && card.source !== source) {
    const named = qualifyLocalLinks(addition, source, files)
    addition = rewriteLinks(named, source, card.source, { before: files, after: files, moved: (path) => path }) ?? named
  }
  return {
    ...card,
    kind: face === 'back' && card.kind === 'single' ? 'basic' : card.kind,
    source: card.source || source,
    [face]: [card[face], addition].filter(Boolean).join('\n\n')
  }
}

export function gaps(front: string): Gap[] {
  return Array.from(front.matchAll(/\{\{c(\d+)::([^\n]+?)\}\}/g), (match) => ({
    id: match[1], from: match.index, to: match.index + match[0].length, text: match[2]
  }))
}

/** Keep numbers stable when a blank is added before an existing one. */
export function addGap(front: string, from: number, to: number): string {
  const selected = front.slice(from, to)
  const text = selected.trim()
  if (!text || /\n|\{\{|\}\}/.test(text)) return front
  const existing = gaps(front)
  if (existing.some((gap) => gap.from < to && gap.to > from)) return front
  const id = Math.max(0, ...existing.map((gap) => Number(gap.id))) + 1
  const at = from + selected.indexOf(text)
  return front.slice(0, at) + '{{c' + id + '::' + text + '}}' + front.slice(at + text.length)
}

export function fillGaps(front: string, reveal: boolean): string {
  let index = 0
  return front.replace(/\{\{c\d+::([^\n]+?)\}\}/g, (_, text: string) => reveal ? text : '〔' + ++index + '〕')
}

export function validCard(text: CardText): boolean {
  if (text.kind === 'occlusion') return !!text.picture?.path && !!text.picture.regions.length
  if (!text.front.trim()) return false
  if (text.kind === 'choice') {
    const items = text.choices ?? []
    const count = items.filter((item) => item.correct).length
    return items.length >= 2 && items.every((item) => item.text.trim()) && (text.multiple ? count >= 1 : count === 1)
  }
  if (text.kind === 'single') return true
  if (text.kind !== 'cloze') return !!text.back.trim()
  const parts = gaps(text.front)
  return parts.length > 0 && parts.every((part) => part.text.trim() && Number.isSafeInteger(+part.id)) &&
    new Set(parts.map((part) => part.id)).size === parts.length && !fillGaps(text.front, true).includes('{{c')
}

let parser: ReturnType<typeof noteParser> | undefined

/** Read the visible words from the same Markdown tokens used on the card.
 * Format pairs contribute no text, even when nested. Code stays literal. */
function tokenText(token: Token): string {
  if (token.type === 'hardbreak' || token.type === 'softbreak' || formatOf(token)?.name === 'br') return '\n'
  if (token.type === 'wiki_link' || token.type === 'wiki_embed') {
    const { link } = token.meta as { link: WikiLink }
    return link.alias || [link.target, link.heading].filter(Boolean).join(' › ')
  }
  if (token.children) return token.children.map(tokenText).join('')
  return token.content
}

export function plain(text: string): string {
  parser ??= noteParser()
  return parser.parse(withoutHidden(text), {}).map(tokenText).filter(Boolean).join('\n').trim()
}

/** Only the original, string-valued records used semicolons as delimiters.
 * Once a collection is saved again, even a single answer is an array. */
export function readAlternatives(values: Record<string, string | string[]>): CardText['alternatives'] {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [
    key, typeof value === 'string' ? value.split(/[;；\n]/).map((v) => v.trim()).filter(Boolean) : value
  ]))
}

export function answers(card: CardText) {
  if (card.kind === 'word') return [{ id: 'meaning', text: card.back }]
  if (card.kind === 'cloze') return gaps(card.front).map(({ id, text }) => ({ id, text }))
  return []
}

export function options(card: CardText, item: { id: string; text: string }): string[] {
  return [item.text, ...(card.alternatives[item.id] ?? [])].map((s) => s.trim()).filter(Boolean)
}

export function checkChoices(choices: Choice[], selected: number[]): boolean {
  return choices.every((choice, i) => choice.correct === selected.includes(i))
}

export function matches(value: string, choices: string[]): boolean {
  const normalize = (s: string) => s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
  return !!value.trim() && choices.some((option) => normalize(value) === normalize(plain(option)))
}

// Explicit ratings advance FSRS only in daily study. A practice error can
// return to the mistakes list without bringing a scheduled review forward.
const scheduler = fsrs({ enable_fuzz: false })
export function intervals(card: StudyCard, now: Date) {
  return scheduler.repeat(card.schedule, now)
}

export function rate(card: StudyCard, mode: Practice, grade: Grade, incorrect: boolean, now: Date): StudyCard {
  const missed = incorrect || grade === Rating.Again
  const daily = mode === 'daily'
  return {
    ...card,
    schedule: daily ? intervals(card, now)[grade].card : card.schedule,
    started: daily ? (card.started ?? now.getTime()) : card.started,
    attempts: card.attempts + 1,
    misses: card.misses + Number(missed),
    trouble: missed || grade === Rating.Hard,
    version: card.version + 1
  }
}

/** Calendar boundaries in local time, including short and long DST days. */
export function day(now: Date, offset = 0): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
}

export function plan(cards: StudyCard[], newLimit: number, now: Date) {
  const midnight = day(now).getTime()
  const started = cards.filter((card) => card.started !== undefined && card.started >= midnight).length
  const due = cards.filter((card) => card.started !== undefined && card.schedule.due <= now)
    .sort((a, b) => +a.schedule.due - +b.schedule.due)
  const fresh = cards.filter((card) => card.started === undefined).slice(0, Math.max(0, newLimit - started))
  const future = cards.filter((card) => card.started !== undefined && card.schedule.due > now)
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const date = day(now, i + 1), end = day(now, i + 2)
    return { date, count: future.filter(({ schedule }) => schedule.due >= date && schedule.due < end).length }
  })
  const next = future.sort((a, b) => +a.schedule.due - +b.schedule.due)[0]?.schedule.due
  return { due, fresh, started, forecast, next }
}

export function queue(cards: StudyCard[], newLimit: number, mode: Practice, now: Date): StudyCard[] {
  if (mode === 'daily') {
    const { due, fresh } = plan(cards, newLimit, now)
    return [...due, ...fresh]
  }
  if (mode === 'mistakes') return cards.filter((item) => item.trouble).sort((a, b) => b.misses - a.misses)
  return cards.slice()
}
