import { useMemo } from 'react'
import { manualLanguage, readChapter, sortChapters } from '../../../shared/manual'
import type { ManualChapter, ManualLanguage } from '../../../shared/manual'
import { createChannel } from '../events'
import { useLocale } from '../i18n'

/**
 * The manual that comes with the app, in the interface language, and the
 * requests to show it at a chapter.
 */

const sources = import.meta.glob('../../../../manual/*/*.md', {
  query: '?raw',
  import: 'default',
  eager: true
}) as Record<string, string>

const byLanguage = new Map<ManualLanguage, ManualChapter[]>()

export function manualChapters(language: ManualLanguage): ManualChapter[] {
  let chapters = byLanguage.get(language)
  if (!chapters) {
    chapters = sortChapters(
      Object.entries(sources)
        .filter(([file]) => file.split('/').slice(-2)[0] === language)
        .map(([file, source]) => readChapter(file, source))
    )
    byLanguage.set(language, chapters)
  }
  return chapters
}

/** The chapters in the language of the interface, again when it changes. */
export function useManualChapters(): ManualChapter[] {
  const locale = useLocale()
  return useMemo(() => manualChapters(manualLanguage(locale)), [locale])
}

export interface ManualRequest {
  chapter: string
  anchor?: string | null
}

let pending: ManualRequest | null = null
const requests = createChannel<void>()

/** Asks the manual, open or about to open, to show a chapter. */
export function requestChapter(request: ManualRequest): void {
  pending = request
  requests.publish()
}

/** The chapter asked for and not yet shown, taken so that it is shown once. */
export function takeRequest(): ManualRequest | null {
  const request = pending
  pending = null
  return request
}

/** Calls `listener` when a chapter is asked for. */
export function onRequest(listener: () => void): () => void {
  return requests.subscribe(listener)
}

const CHAPTER_KEY = 'stemma.manualChapter'

/** The chapter last read, to open the manual where it was left. */
export function lastChapter(): string | null {
  return localStorage.getItem(CHAPTER_KEY)
}

export function rememberChapter(chapter: string): void {
  localStorage.setItem(CHAPTER_KEY, chapter)
}
