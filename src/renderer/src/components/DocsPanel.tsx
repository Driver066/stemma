import { useEffect, useRef, useState } from 'react'
import { FILE_SCHEME } from '../../../shared/api'
import { docsLanguageFor } from '../../../shared/docs'
import type { DocsHit, DocsId, DocsSource, PackageDoc } from '../../../shared/docs'
import { docsRequests, markStarting, reloadDocs, takePendingRequest, useDocsSources } from '../docs/docs'
import type { DocsRequest } from '../docs/docs'
import { getLocale, t, useLocale } from '../i18n'
import { DocBody } from './DocBody'

/**
 * The documentation panel: Python, Java and cppreference documentation,
 * downloaded when first wanted and read without a connection, and what an
 * installed Python package says about its own names.
 */

const CPPREFERENCE_ARCHIVES = 'https://en.cppreference.com/w/Cppreference:Archives'

type Shown = { kind: 'page'; id: DocsId; path: string } | { kind: 'package'; doc: PackageDoc } | { kind: 'none' }

/** A reference can be requested before its installed pages have been read. */
function referenceStart(sources: DocsSource[], part: 'c' | 'cpp'): Shown {
  const book = sources.find((source) => source.id === 'cpp')?.installed
  const path = book?.entrances.find((entry) => entry.part === part)?.path
  return path ? { kind: 'page', id: 'cpp', path } : { kind: 'none' }
}

function pageUrl(id: DocsId, page: string, revision: number): string {
  const [file, anchor] = page.split('#')
  const encoded = file.split('/').map(encodeURIComponent).join('/')
  const query = id === 'java' || id === 'python' ? '?set=' + revision : ''
  return `${FILE_SCHEME}://docs/${id}/${encoded}${query}${anchor ? `#${anchor}` : ''}`
}

function megabytes(bytes: number): string {
  return (bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)
}

/** A name an installed Python package could have, such as `numpy.linspace`. */
function isPythonName(query: string): boolean {
  return /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/.test(query.trim())
}

export function DocsPanel() {
  useLocale()
  const sources = useDocsSources()
  const [query, setQuery] = useState('')
  const [language, setLanguage] = useState<DocsRequest['language']>()
  const [hits, setHits] = useState<DocsHit[]>([])
  const [view, setView] = useState<Shown | { kind: 'reference'; part: 'c' | 'cpp' }>({ kind: 'none' })
  const shown = view.kind === 'reference' ? referenceStart(sources, view.part) : view
  const [selected, setSelected] = useState(0)
  const [looking, setLooking] = useState(false)
  const [packageMissing, setPackageMissing] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const installed = sources.filter((source) => source.installed !== null)

  // Two JDKs can provide different versions of the very same page and anchor.
  const [javaRevision, setJavaRevision] = useState(0)
  useEffect(() => window.stemma.docs.onEvent((event) => {
    if (event.kind !== 'done') return
    if (event.id === 'java' || event.id === 'python') setJavaRevision((version) => version + 1)
    if (event.id === 'python') {
      setView((old) => old.kind === 'package' || (old.kind === 'page' && old.id === 'python') ? { kind: 'none' } : old)
      setPackageMissing(null)
    }
  }), [])
  const hasJava = installed.some((source) => source.id === 'java')
  useEffect(() => {
    if (!hasJava) setView((value) => value.kind === 'page' && value.id === 'java' ? { kind: 'none' } : value)
  }, [hasJava])

  // A request to look something up, made before or after the panel opened.
  useEffect(() => {
    const take = (): void => {
      const request = takePendingRequest()
      if (!request) return
      setLanguage(request.language)
      if (request.query !== undefined) setQuery(request.query)
      else if (request.language === 'c' || request.language === 'cpp') {
        setQuery('')
        setView({ kind: 'reference', part: request.language })
      }
      searchRef.current?.focus()
      searchRef.current?.select()
    }
    take()
    return docsRequests.subscribe(take)
  }, [])

  // Searching follows typing, and a set that has just been installed.
  const installedKey = installed.map((source) => `${source.id}:${source.installed?.version}:${source.installed?.language}`).join(',')
  useEffect(() => {
    let current = true
    const wanted = query.trim()
    if (wanted === '') {
      setHits([])
      return
    }
    const timer = setTimeout(() => {
      void window.stemma.docs.search(wanted).then((found) => {
        if (!current) return
        // Prefer the right part of cppreference, keeping the search ranking within each language.
        const rank = (hit: DocsHit): number => {
          if (!language) return 0
          if (language === 'python' || language === 'java') return hit.id === language ? 0 : 1
          if (hit.id !== 'cpp') return 2
          return hit.kind === (language === 'c' ? 'C' : 'C++') ? 0 : 1
        }
        setHits(found.sort((a, b) => rank(a) - rank(b)))
        setSelected(0)
      })
    }, 120)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [query, language, installedKey, javaRevision])

  const lookUpPackage = async (name: string): Promise<void> => {
    setLooking(true)
    setPackageMissing(null)
    const doc = await window.stemma.docs.inspect(name).catch(() => null)
    setLooking(false)
    if (doc) setView({ kind: 'package', doc })
    else setPackageMissing(name)
  }

  const showHit = (hit: DocsHit): void => setView({ kind: 'page', id: hit.id, path: hit.path })

  const offerPackage = isPythonName(query) && language !== 'java' && language !== 'c' && language !== 'cpp'
  const sourceTitle = (id: DocsId): string => t(`docs.${id}`)

  return (
    <div className="docs-panel">
      <aside className="docs-side">
        <input
          ref={searchRef}
          type="search"
          className="formula-search docs-search"
          placeholder={t('docs.search')}
          aria-label={t('docs.search')}
          aria-controls="docs-results"
          value={query}
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value)
            setPackageMissing(null)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              const step = event.key === 'ArrowDown' ? 1 : -1
              setSelected((at) => Math.min(Math.max(0, at + step), Math.max(0, hits.length - 1)))
            } else if (event.key === 'Enter') {
              event.preventDefault()
              const hit = hits[selected]
              if (hit) showHit(hit)
              else if (offerPackage) void lookUpPackage(query.trim())
            }
          }}
        />
        <ul id="docs-results" className="docs-results" role="listbox" aria-label={t('docs.results')}>
          {hits.map((hit, index) => (
            <li
              key={`${hit.id}:${hit.path}:${hit.name}`}
              role="option"
              aria-selected={index === selected}
              className="docs-hit"
              onClick={() => {
                setSelected(index)
                showHit(hit)
              }}
            >
              <span className="docs-hit-name">{hit.name}</span>
              <span className="docs-hit-kind">
                {hit.kind} · {hit.id === 'java' ? 'Java' : hit.id === 'python' ? 'Python' : 'cppreference'}
              </span>
            </li>
          ))}
          {offerPackage && (
            <li className="docs-hit docs-package" role="presentation">
              <button type="button" className="formula-source" disabled={looking} onClick={() => void lookUpPackage(query.trim())}>
                {looking ? t('docs.package.looking') : t('docs.package.lookUp', { name: query.trim() })}
              </button>
              {packageMissing !== null && <span className="docs-hit-kind">{t('docs.package.missing', { name: packageMissing })}</span>}
            </li>
          )}
          {query.trim() !== '' && hits.length === 0 && installed.length > 0 && <li className="tree-note">{t('docs.noMatch')}</li>}
        </ul>
        <section className="docs-sources" aria-label={t('docs.sources')}>
          <h4>{t('docs.sources')}</h4>
          {sources.map((source) => (
            <Source
              key={source.id}
              source={source}
              title={sourceTitle(source.id)}
              onOpen={(page) => setView({ kind: 'page', id: source.id, path: page })}
            />
          ))}
        </section>
      </aside>
      <div className="docs-view">
        {shown.kind === 'page' && (
          <iframe
            key={pageUrl(shown.id, shown.path, javaRevision)}
            className="docs-frame"
            title={sourceTitle(shown.id)}
            src={pageUrl(shown.id, shown.path, javaRevision)}
            // Pages are read, not run: no scripts, no pop-ups, no leaving the frame.
            sandbox="allow-same-origin"
          />
        )}
        {shown.kind === 'package' && (
          <div className="docs-package-card formula-details function-card">
            <h3 className="docs-package-name">{shown.doc.name}</h3>
            <p className="docs-hit-kind">
              {shown.doc.kind}
              {shown.doc.module && shown.doc.module !== shown.doc.name ? ` · ${shown.doc.module}` : ''}
            </p>
            {shown.doc.signature && (
              <pre className="function-card-signature">
                {shown.doc.name.split('.').pop()}
                {shown.doc.signature}
              </pre>
            )}
            <DocBody doc={shown.doc.doc} path="" />
          </div>
        )}
        {shown.kind === 'none' && (
          <div className="watermark">
            <p>{t('docs.title')}</p>
            <p className="muted">{installed.length > 0 ? t('docs.hint') : t('docs.hintNone')}</p>
          </div>
        )}
      </div>
    </div>
  )
}

function Source({ source, title, onOpen }: { source: DocsSource; title: string; onOpen(page: string): void }) {
  const { id, installed, progress, error } = source
  // A set in another language than the interface's can be swapped for the interface's.
  const wanted = docsLanguageFor(getLocale())
  return (
    <div className="docs-source" data-source={id}>
      <div className="docs-source-title">{title}</div>
      {source.runtimeVersion && <div className="docs-hit-kind">{t('docs.interpreter', { version: source.runtimeVersion })}</div>}
      {id === 'java' && !installed && !progress && <div className="docs-hit-kind">{t('docs.jdkHint')}</div>}
      {progress ? (
        <>
          <progress
            className="docs-progress"
            aria-label={t('docs.downloading', { title })}
            value={progress.total ? progress.received : undefined}
            max={progress.total ?? undefined}
          />
          <div className="docs-source-actions">
            <span className="docs-hit-kind">
              {id === 'java' ? t('docs.generating') : progress.total
                ? t('docs.progress', { received: megabytes(progress.received), total: megabytes(progress.total) })
                : t('docs.progressUnknown', { received: megabytes(progress.received) })}
            </span>
            <button type="button" className="settings-button" onClick={() => void window.stemma.docs.stop(id)}>
              {t('docs.stop')}
            </button>
          </div>
        </>
      ) : installed ? (
        <div className="docs-source-actions">
          <span className="docs-hit-kind docs-version">
            {t('docs.installed', {
              version: installed.version,
              language: t(installed.language === 'zh' ? 'docs.language.zh' : 'docs.language.en'),
              size: megabytes(installed.size)
            })}
          </span>
          {installed.entrances.length > 0 ? (
            // cppreference holds two references, each opened at its own start.
            installed.entrances.map((entrance) => (
              <button key={entrance.part} type="button" className="settings-button" onClick={() => onOpen(entrance.path)}>
                {t(entrance.part === 'cpp' ? 'docs.openCpp' : 'docs.openC')}
              </button>
            ))
          ) : (
            <button type="button" className="settings-button" onClick={() => onOpen(installed.start)}>
              {t('docs.open')}
            </button>
          )}
          <button type="button" className="settings-button" onClick={() => void window.stemma.docs.remove(id).then(reloadDocs)}>
            {t('docs.remove')}
          </button>
          {id !== 'java' && installed.language !== wanted && (
            <button
              type="button"
              className="settings-button"
              onClick={() => {
                markStarting(id)
                void window.stemma.docs.install(id, wanted)
              }}
            >
              {t('docs.switchLanguage')}
            </button>
          )}
        </div>
      ) : (
        <div className="docs-source-actions">
          <button
            type="button"
            className="settings-button settings-button-primary"
            onClick={() => {
              markStarting(id)
              void window.stemma.docs.install(id)
            }}
          >
            {t(id === 'java' ? 'docs.generate' : 'docs.download')}
          </button>
          <button type="button" className="settings-button" onClick={() => void window.stemma.docs.installFromFile(id)}>
            {t('docs.fromFile')}
          </button>
        </div>
      )}
      {error && (
        <p className="docs-error" role="alert">
          {error}
          {id === 'cpp' && (
            <>
              {' '}
              <a href={CPPREFERENCE_ARCHIVES} target="_blank" rel="noreferrer">
                {t('docs.cppArchives')}
              </a>
            </>
          )}
        </p>
      )}
    </div>
  )
}
