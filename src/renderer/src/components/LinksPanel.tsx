import { useEffect, useMemo, useState } from 'react'
import type { Backlink, BacklinkResult, LinkPlace } from '../../../shared/backlinks'
import { outgoingLinks } from '../../../shared/backlinks'
import { isNote } from '../../../shared/links'
import { baseName, splitExtension } from '../../../shared/paths'
import { describeError } from '../errors'
import { documentText, subscribeStatus } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { t, useLocale } from '../i18n'
import { FileIcon } from './FileIcon'

/**
 * Links in the sidebar, for the file being edited: the notes that link to
 * it, the notes that write its name without a link, and the files it links
 * to. Choosing a place opens it.
 */

interface LinksPanelProps {
  /** Whether the panel is showing; links are only looked up while it is. */
  active: boolean
  activePath: string | null
  onOpenFile(path: string, target?: RevealTarget): void
}

type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'done'; result: BacklinkResult } | { kind: 'failed'; reason: string }

/** The backlinks of `path`, looked up again when files change or the note is saved. */
function useBacklinks(path: string | null, active: boolean): State {
  const [state, setState] = useState<State>({ kind: 'idle' })
  useEffect(() => {
    if (!active || path === null) {
      setState({ kind: 'idle' })
      return
    }
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const load = (): void => {
      void window.stemma.links.backlinks(path).then(
        (result) => current && setState({ kind: 'done', result }),
        (error: unknown) => current && setState({ kind: 'failed', reason: describeError(error) })
      )
    }
    setState({ kind: 'loading' })
    load()
    const later = (): void => {
      clearTimeout(timer)
      timer = setTimeout(load, 600)
    }
    const unsubscribe = window.stemma.onFilesChanged(later)
    return () => {
      current = false
      clearTimeout(timer)
      unsubscribe()
    }
  }, [path, active])
  return state
}

/** The files the open note links to, from its text as it is now. */
function useOutgoing(path: string | null, active: boolean): { path: string; places: LinkPlace[] }[] {
  const [files, setFiles] = useState<string[]>([])
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    if (!active) return
    let current = true
    const load = (): void => {
      void window.stemma.fs.files().then((list) => current && setFiles(list), () => undefined)
    }
    load()
    const unsubscribe = window.stemma.onFilesChanged(load)
    return () => {
      current = false
      unsubscribe()
    }
  }, [active])
  useEffect(() => {
    setText(null)
    if (!active || path === null || !isNote(path)) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = (): void => setText(documentText(path))
    read()
    const unsubscribe = subscribeStatus(() => {
      clearTimeout(timer)
      timer = setTimeout(read, 400)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [path, active])
  return useMemo(() => {
    if (path === null || text === null) return []
    return [...outgoingLinks(text, path, files)].map(([target, places]) => ({ path: target, places }))
  }, [path, text, files])
}

function byNote(links: Backlink[]): [string, Backlink[]][] {
  const groups = new Map<string, Backlink[]>()
  for (const link of links) groups.set(link.path, [...(groups.get(link.path) ?? []), link])
  return [...groups]
}

const stem = (path: string): string => splitExtension(baseName(path)).stem

function Section(props: { title: string; count: number; children: React.ReactNode; empty: string }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="links-section" data-open={open}>
      <button type="button" className="links-section-title" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
          <path d={open ? 'M4 6l4 4 4-4' : 'M6 4l4 4-4 4'} fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
        <span>{props.title}</span>
        <span className="links-count">{props.count}</span>
      </button>
      {open && (props.count === 0 ? <p className="links-empty muted">{props.empty}</p> : props.children)}
    </div>
  )
}

function Places(props: { path: string; places: LinkPlace[]; onOpen(line: number): void; onOpenNote(): void }) {
  return (
    <div className="links-note">
      <button type="button" className="links-note-name" title={props.path} onClick={props.onOpenNote}>
        <FileIcon name={baseName(props.path)} />
        <span>{isNote(props.path) ? stem(props.path) : baseName(props.path)}</span>
      </button>
      {props.places.map((place) => (
        <button
          key={place.line}
          type="button"
          className="links-place"
          title={t('links.line', { line: String(place.line) })}
          onClick={() => props.onOpen(place.line)}
        >
          {place.preview || ' '}
        </button>
      ))}
    </div>
  )
}

export function LinksPanel({ active, activePath, onOpenFile }: LinksPanelProps) {
  useLocale()
  const state = useBacklinks(activePath, active)
  const outgoing = useOutgoing(activePath, active)
  const result = state.kind === 'done' ? state.result : null
  return (
    <section className="links-panel" aria-label={t('links.title')}>
      <div className="formula-header">
        <span>{t('links.title')}</span>
      </div>
      {activePath === null ? (
        <p className="links-empty muted">{t('links.noFile')}</p>
      ) : (
        <>
          {state.kind === 'failed' && <p className="formula-notice">{state.reason}</p>}
          <Section title={t('links.backlinks')} count={result?.linked.length ?? 0} empty={state.kind === 'loading' ? t('links.loading') : t('links.noBacklinks')}>
            {byNote(result?.linked ?? []).map(([path, places]) => (
              <Places
                key={path}
                path={path}
                places={places}
                onOpen={(line) => onOpenFile(path, { line })}
                onOpenNote={() => onOpenFile(path)}
              />
            ))}
          </Section>
          {isNote(activePath) && (
            <Section title={t('links.outgoing')} count={outgoing.length} empty={t('links.noOutgoing')}>
              {outgoing.map(({ path, places }) => (
                <Places
                  key={path}
                  path={path}
                  places={places}
                  onOpen={(line) => onOpenFile(activePath, { line })}
                  onOpenNote={() => onOpenFile(path)}
                />
              ))}
            </Section>
          )}
          {isNote(activePath) && (
            <Section title={t('links.unlinked')} count={result?.unlinked.length ?? 0} empty={state.kind === 'loading' ? t('links.loading') : t('links.noUnlinked')}>
              {byNote(result?.unlinked ?? []).map(([path, places]) => (
                <Places
                  key={path}
                  path={path}
                  places={places}
                  onOpen={(line) => onOpenFile(path, { line })}
                  onOpenNote={() => onOpenFile(path)}
                />
              ))}
            </Section>
          )}
        </>
      )}
    </section>
  )
}
