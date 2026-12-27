import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { chapterHeadings, manualTarget, searchManual, searchWords } from '../../../shared/manual'
import type { ManualChapter, ManualHit } from '../../../shared/manual'
import { calloutLook, defaultTitle } from '../editor/callouts'
import { t, useLocale } from '../i18n'
import { lastChapter, onRequest, rememberChapter, takeRequest, useManualChapters } from '../manual/manual'
import type { ManualRequest } from '../manual/manual'
import { renderNote } from '../print/renderNote'
import { markRenderedBold } from '../editor/boldHan'
import { recordEvent } from '../exercises/facts'

/**
 * Stemma's manual: its chapters on the left, or what a search found in
 * them, and the chapter being read on the right. It opens in a tab, or in
 * place of the welcome page while no folder is open.
 */

interface Shown {
  chapter: string
  anchor: string | null
  /** Counts the times a place was asked for, so that asking again scrolls there again. */
  visit: number
  /** The words to mark in the chapter, from the search that led there. */
  marks: string[]
}

function chapterOr(chapters: ManualChapter[], id: string | null | undefined): ManualChapter {
  return chapters.find((chapter) => chapter.id === id) ?? chapters[0]
}

/** Wraps each place in `root`'s text where one of `words` is, in a mark. */
function markWords(root: HTMLElement, words: string[]): void {
  if (words.length === 0) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    // Math is typeset in many small pieces, and has its source hidden beside it.
    acceptNode: (node) => (node.parentElement?.closest('.katex, svg') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
  })
  const nodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)
  for (const node of nodes) {
    const text = node.data
    const lower = text.toLowerCase()
    const found: [number, number][] = []
    for (const word of words) {
      for (let at = lower.indexOf(word); at !== -1; at = lower.indexOf(word, at + word.length)) found.push([at, at + word.length])
    }
    if (found.length === 0) continue
    found.sort((a, b) => a[0] - b[0])
    const fragment = document.createDocumentFragment()
    let done = 0
    for (const [from, to] of found) {
      if (from < done) continue
      fragment.append(text.slice(done, from))
      const mark = document.createElement('mark')
      mark.className = 'manual-mark'
      mark.textContent = text.slice(from, to)
      fragment.append(mark)
      done = to
    }
    fragment.append(text.slice(done))
    node.replaceWith(fragment)
  }
}

export function ManualView({ onClose }: { onClose?(): void }) {
  useLocale()
  const chapters = useManualChapters()
  const [shown, setShown] = useState<Shown>(() => {
    const request = takeRequest()
    return {
      chapter: chapterOr(chapters, request?.chapter ?? lastChapter()).id,
      anchor: request?.anchor ?? null,
      visit: 0,
      marks: []
    }
  })
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const searchRef = useRef<HTMLInputElement>(null)
  const hitsRef = useRef<HTMLUListElement>(null)
  const listId = useId()
  const lastVisit = useRef(-1)
  const contentRef = useRef<HTMLDivElement>(null)
  const articleRef = useRef<HTMLElement>(null)

  const chapter = chapterOr(chapters, shown.chapter)
  const index = chapters.indexOf(chapter)
  const headings = useMemo(() => chapterHeadings(chapter), [chapter])
  const html = useMemo(
    () => renderNote(chapter.text, { notePath: '', files: [], calloutLook, calloutTitle: defaultTitle, translate: t }),
    [chapter]
  )
  const hits = useMemo(() => searchManual(chapters, query), [chapters, query])

  const searching = query.trim() !== ''
  const active = selected < hits.length ? selected : 0
  useLayoutEffect(() => {
    hitsRef.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, hits])

  const show = (request: ManualRequest, marks: string[] = []): void => {
    setShown((previous) => ({
      chapter: chapterOr(chapters, request.chapter).id,
      anchor: request.anchor ?? null,
      visit: previous.visit + 1,
      marks
    }))
  }

  // A chapter asked for while the manual is open, from the menu or the status bar.
  useEffect(
    () =>
      onRequest(() => {
        const request = takeRequest()
        if (request) show(request)
        else searchRef.current?.focus()
      }),
    // `show` reads only the chapters.
    [chapters]
  )

  useEffect(() => rememberChapter(chapter.id), [chapter.id])

  // The chapter's page: its headings get their anchors in order, and the words searched for are marked.
  useLayoutEffect(() => {
    const content = contentRef.current
    const article = articleRef.current
    if (!content || !article) return
    // Clearing search marks must not take the reader back to the heading.
    const keepScroll = lastVisit.current === shown.visit
    const previousTop = article.scrollTop
    lastVisit.current = shown.visit
    content.innerHTML = html
    content.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((element, at) => {
      const heading = headings[at]
      if (heading) element.id = `manual-${heading.anchor}`
    })
    markWords(content, shown.marks)
    markRenderedBold(content)
    const target = shown.anchor ? content.querySelector<HTMLElement>(`[id="manual-${CSS.escape(shown.anchor)}"]`) : null
    const mark = shown.marks.length > 0 ? content.querySelector<HTMLElement>('.manual-mark') : null
    // Below the heading, the section's first word searched for.
    const place = target && mark && target.compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING ? target : (target ?? mark)
    if (keepScroll) article.scrollTop = previousTop
    else if (place) {
      article.scrollTop = place.getBoundingClientRect().top - article.getBoundingClientRect().top + article.scrollTop - 12
    } else article.scrollTop = 0
  }, [html, headings, shown])

  const onContentClick = (event: MouseEvent<HTMLElement>): void => {
    const link = (event.target as HTMLElement).closest('a[href]')
    if (!link) return
    event.preventDefault()
    const href = link.getAttribute('href') ?? ''
    if (/^(https?:|mailto:)/i.test(href)) {
      // Opens in a browser tab, or in the system's browser, as the settings say.
      window.open(href)
      return
    }
    const target = manualTarget(href, chapter.id)
    if (target && chapters.some((candidate) => candidate.id === target.chapter)) show(target)
  }

  const openHit = (hit: ManualHit): void => show({ chapter: hit.chapter, anchor: hit.anchor }, searchWords(query))

  const search = (value: string): void => {
    setQuery(value)
    setSelected(0)
    if (!value.trim() && shown.marks.length) setShown((before) => ({ ...before, marks: [] }))
  }

  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (hits.length === 0) return
      setSelected((current) => (current + (event.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length)
    } else if (event.key === 'Enter') {
      const hit = hits[active]
      if (hit) {
        if (hits.length > 1 && active === hits.length - 1) recordEvent('manual:last-result')
        openHit(hit)
      }
    } else if (event.key === 'Escape' && query !== '') {
      event.preventDefault()
      search('')
    }
  }

  return (
    <div className="manual-panel">
      <aside className="manual-side">
        {onClose && (
          <button type="button" className="manual-back" onClick={onClose}>
            {t('manual.back')}
          </button>
        )}
        <input
          ref={searchRef}
          type="search"
          className="formula-search manual-search"
          placeholder={t('manual.searchPlaceholder')}
          aria-label={t('manual.search')}
          value={query}
          aria-controls={searching ? listId : undefined}
          aria-activedescendant={hits.length ? `${listId}-${active}` : undefined}
          onChange={(event) => search(event.target.value)}
          onKeyDown={onSearchKey}
        />
        {searching && hits.length > 0 && (
          <span className="manual-position muted" role="status">
            {t('manual.position', { at: String(active + 1), count: String(hits.length) })}
          </span>
        )}
        {searching ? (
          <ul id={listId} ref={hitsRef} className="manual-hits" role="listbox" aria-label={t('manual.results')}>
            {hits.map((hit, at) => (
              <li
                key={`${hit.chapter}#${hit.anchor ?? ''}`}
                role="option"
                className="manual-hit"
                id={`${listId}-${at}`}
                aria-selected={at === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setSelected(at)
                  openHit(hit)
                }}
              >
                <span className="manual-hit-place">
                  {hit.chapterTitle}
                  {hit.heading && ` › ${hit.heading}`}
                </span>
                <span className="manual-hit-snippet">
                  {hit.snippet.before}
                  {hit.snippet.match && <mark>{hit.snippet.match}</mark>}
                  {hit.snippet.after}
                </span>
              </li>
            ))}
            {hits.length === 0 && <li className="tree-note">{t('manual.noMatch')}</li>}
          </ul>
        ) : (
          <nav className="manual-toc" aria-label={t('manual.contents')}>
            <ol>
              {chapters.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    className="manual-toc-chapter"
                    aria-current={entry === chapter ? 'page' : undefined}
                    onClick={() => show({ chapter: entry.id })}
                  >
                    {entry.title}
                  </button>
                  {entry === chapter && (
                    <ol className="manual-toc-sections">
                      {headings
                        .filter((heading) => heading.level === 2)
                        .map((heading) => (
                          <li key={heading.anchor}>
                            <button type="button" className="manual-toc-section" onClick={() => show({ chapter: entry.id, anchor: heading.anchor })}>
                              {heading.text}
                            </button>
                          </li>
                        ))}
                    </ol>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
      </aside>
      <article ref={articleRef} className="manual-view" onClick={onContentClick}>
        <div className="manual-page">
          <div className="manual-masthead">
            <div className="manual-heading">
              <span className="manual-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <h1 className="manual-title">{chapter.title}</h1>
            </div>
            <span className="manual-landscape" aria-hidden="true" />
          </div>
          <div ref={contentRef} className="manual-content nb-markdown" />
          <nav className="manual-pager" aria-label={t('manual.pager')}>
            {index > 0 ? (
              <button type="button" className="manual-pager-link" onClick={() => show({ chapter: chapters[index - 1].id })}>
                <span className="muted">{t('manual.previous')}</span>
                <span>{chapters[index - 1].title}</span>
              </button>
            ) : (
              <span />
            )}
            {index < chapters.length - 1 && (
              <button type="button" className="manual-pager-link manual-pager-next" onClick={() => show({ chapter: chapters[index + 1].id })}>
                <span className="muted">{t('manual.next')}</span>
                <span>{chapters[index + 1].title}</span>
              </button>
            )}
          </nav>
        </div>
      </article>
    </div>
  )
}

/** The manual in a tab. */
export function ManualPanel() {
  return <ManualView />
}
