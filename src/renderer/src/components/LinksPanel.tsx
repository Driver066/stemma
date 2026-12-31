import { showActions } from '../actions'
import { linkActions } from '../fileActions'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState, StateEffect } from '@codemirror/state'
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, FileText, TextQuote } from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { recordLink } from '../exercises/facts'
import type { Backlink, BacklinkResult, LinkPlace, PlaceGroup } from '../../../shared/backlinks'
import { filterGroups, HIT_CLOSE, HIT_MARKERS, HIT_OPEN, markHits, outgoingLinks, previewMarkup } from '../../../shared/backlinks'
import { isNote } from '../../../shared/links'
import { headingParts } from '../../../shared/outline'
import type { HeadingPart } from '../../../shared/outline'
import { macrosVersion } from '../../../shared/mathMacros'
import { baseName, splitExtension } from '../../../shared/paths'
import { fillStructures } from '../chemistry/structurePictures'
import { calloutLook, defaultTitle, subscribeCalloutKinds } from '../editor/callouts'
import { equationField } from '../editor/equationNumbers'
import { languageSupport } from '../editor/languages'
import { attachFilePreview } from '../editor/linkPreview'
import { describeError } from '../errors'
import { createChannel } from '../events'
import { documentText, editorViewAt, subscribeStatus } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { getLocale, t, useLocale } from '../i18n'
import { fileListChanges, fileVersion, workspaceFiles } from '../links/fileIndex'
import type { RenderContext } from '../print/renderNote'
import { renderNote } from '../print/renderNote'
import { useSettings } from '../settings'
import { FileIcon } from './FileIcon'
import { Tex } from './Tex'

/**
 * Links in the sidebar, for the file being edited: the notes that link to
 * it, the notes that write its name without a link, and the files it links
 * to, each place shown with its math typeset and the link highlighted, by
 * the notes they are in, which fold. A search box keeps the places that
 * have its words; choosing a place opens it with the link selected.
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
      // A content-only save leaves the paths and their lookup index valid.
      void window.stemma.fs.files().then((list) => {
        if (current) setFiles((old) => old.length === list.length && old.every((file, i) => file === list[i]) ? old : list)
      }, () => undefined)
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

/** A choice of the panel, kept for next time. */
function useStoredFlag(key: string): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => localStorage.getItem(key) === '1')
  return [
    value,
    (next) => {
      setValue(next)
      localStorage.setItem(key, next ? '1' : '0')
    }
  ]
}

interface Group extends PlaceGroup {
  /** The note to open a place in: `path`, or for outgoing links the open note. */
  placesIn: string
}

function byNote(links: Backlink[]): Group[] {
  const groups = new Map<string, Backlink[]>()
  for (const link of links) groups.set(link.path, [...(groups.get(link.path) ?? []), link])
  return [...groups].map(([path, places]) => ({ path, placesIn: path, places }))
}

/** Keys for a list of pieces, counted from 0. */
function counter(): () => number {
  let next = 0
  return () => next++
}

const stem = (path: string): string => splitExtension(baseName(path)).stem
const shownName = (path: string): string => (isNote(path) ? stem(path) : baseName(path))

/** `text` with each occurrence of `query`, in any case, marked as a search match. */
function withQuery(text: string, query: string, key: () => number): ReactNode {
  const words = query.trim().toLowerCase()
  if (words === '') return text
  const lower = text.toLowerCase()
  const pieces: ReactNode[] = []
  let at = 0
  for (let found = lower.indexOf(words); found !== -1; found = lower.indexOf(words, at)) {
    if (found > at) pieces.push(text.slice(at, found))
    pieces.push(
      <mark className="links-match" key={key()}>
        {text.slice(found, found + words.length)}
      </mark>
    )
    at = found + words.length
  }
  if (pieces.length === 0) return text
  pieces.push(text.slice(at))
  return pieces
}

/** A line as it reads: math typeset, bold, italic and highlights shown, links as their text, the link to this note highlighted. */
function LinePreview({ place, query }: { place: LinkPlace; query: string }) {
  const parts = useMemo(() => headingParts(previewMarkup(place.preview, place.hits)), [place.preview, place.hits])
  // The parts are shown in order: whether a highlight is open carries from one to the next.
  let lit = false
  const key = counter()
  const hit = (node: ReactNode): ReactNode => (
    <mark className="links-hit" key={key()}>
      {node}
    </mark>
  )
  const leaf = (raw: string, make: (clean: string) => ReactNode): ReactNode => {
    const markers = raw.match(HIT_MARKERS) ?? []
    const shown = lit || markers.length > 0
    for (const marker of markers) lit = marker === HIT_OPEN
    const node = make(raw.replace(HIT_MARKERS, ''))
    return shown ? hit(node) : node
  }
  const text = (value: string): ReactNode[] =>
    value.split(/([\uE010\uE011])/).map((piece) => {
      if (piece === HIT_OPEN || piece === HIT_CLOSE) {
        lit = piece === HIT_OPEN
        return null
      }
      if (piece === '') return null
      const content = withQuery(piece, query, key)
      return lit ? hit(content) : <Fragment key={key()}>{content}</Fragment>
    })
  const show = (part: HeadingPart): ReactNode => {
    switch (part.kind) {
      case 'text':
        return text(part.text)
      case 'math':
        return leaf(part.tex, (tex) => <Tex key={key()} latex={tex} />)
      case 'code':
        return leaf(part.text, (code) => <code key={key()}>{code}</code>)
      case 'strong':
        return <strong key={key()}>{part.parts.map(show)}</strong>
      case 'em':
        return <em key={key()}>{part.parts.map(show)}</em>
      case 'del':
        return <del key={key()}>{part.parts.map(show)}</del>
      case 'mark':
        return <mark key={key()}>{part.parts.map(show)}</mark>
    }
  }
  return <span className="links-line">{parts.length > 0 ? parts.map(show) : ' '}</span>
}

/** Rendered contexts, by note, text and highlights: rendering the same place again is quick. */
const renderedContexts = new Map<string, string>()
/**
 * Contexts render by more than their text: pictures and links by the files
 * there are (and pictures by their versions), callouts by their kinds. When
 * any of these changes, rendered contexts are forgotten and shown again.
 */
const renderInputs = createChannel<void>()
const inputsChanged = (): void => {
  renderedContexts.clear()
  renderInputs.publish()
}
fileListChanges.subscribe(inputsChanged)
subscribeCalloutKinds(inputsChanged)

type Equations = Pick<RenderContext, 'equationLabels' | 'equationDisplay'>
type EquationsFor = (place: LinkPlace) => Equations
type EquationCache = Map<string, Promise<EquationsFor>>

/** Number a source note once, including formulas before and after the excerpt. */
async function noteEquations(path: string): Promise<EquationsFor> {
  let state = editorViewAt(path)?.state
  if (!state?.field(equationField, false)) {
    const text = documentText(path) ?? (await window.stemma.fs.read(path)).content
    state = EditorState.create({ doc: text, extensions: await languageSupport('markdown') })
    // No editor view will finish parsing a long note in the background.
    while (!ensureSyntaxTree(state, state.doc.length, 20)) await new Promise((resolve) => setTimeout(resolve, 0))
    state = state.update({ effects: StateEffect.appendConfig.of(equationField) }).state
  }
  const { index, plan } = state.field(equationField)
  const { doc } = state
  return (place) => {
    if (place.line > doc.lines || !place.contextHits.length) return {}
    // The first hit is the same point in the full document and the excerpt.
    // CodeMirror and the excerpt both use LF, including on Windows.
    const start = doc.line(place.line).from + place.column - place.contextHits[0][0]
    const end = start + place.context.length
    const display: string[] = []
    for (const [at, i] of index) if (start <= at && at < end) display.push(plan.display[i])
    return { equationLabels: plan.labels, equationDisplay: display }
  }
}

function useEquations(cache: EquationCache, path: string, place: LinkPlace): Equations | undefined {
  const [equations, setEquations] = useState<Equations>()
  useEffect(() => {
    setEquations(undefined)
    if (!/\$\$|\\(?:eq)?ref\s*\{/.test(place.context)) return
    let current = true
    const pending = cache.get(path) ?? noteEquations(path)
    cache.set(path, pending)
    // A source can disappear after the search. Keep the excerpt in that case.
    void pending.then((resolve) => {
      if (current) setEquations(resolve(place))
    }, () => {})
    return () => { current = false }
  }, [cache, path, place])
  return equations
}

function contextHtml(path: string, place: LinkPlace, equations?: Equations): string {
  // The interface language (callout titles, chemistry words) and the user's math commands are part of how it renders.
  const key = `${getLocale()}\u0000${macrosVersion()}\u0000${path}\u0000${JSON.stringify(place.contextHits)}\u0000${place.context}`
  // A change outside an excerpt can renumber it without changing its text.
  let html = equations ? undefined : renderedContexts.get(key)
  if (html === undefined) {
    html = renderNote(markHits(place.context, place.contextHits), {
      ...equations,
      notePath: path,
      files: workspaceFiles(),
      calloutLook,
      calloutTitle: defaultTitle,
      translate: t
    })
      .replace(/\uE010/g, '<mark class="links-hit">')
      .replace(/\uE011/g, '</mark>')
    if (renderedContexts.size > 400) renderedContexts.clear()
    if (!equations) renderedContexts.set(key, html)
  }
  return html
}

/** Marks the search's words in the text of `root`, outside math. */
function markQuery(root: HTMLElement, query: string): void {
  const words = query.trim().toLowerCase()
  if (words === '') return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement?.closest('.katex, svg') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
  })
  const nodes: Text[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)
  for (const node of nodes) {
    const value = node.data
    const lower = value.toLowerCase()
    let found = lower.indexOf(words)
    if (found === -1) continue
    const fragment = document.createDocumentFragment()
    let at = 0
    for (; found !== -1; found = lower.indexOf(words, at)) {
      fragment.append(value.slice(at, found))
      const mark = document.createElement('mark')
      mark.className = 'links-match'
      mark.textContent = value.slice(found, found + words.length)
      fragment.append(mark)
      at = found + words.length
    }
    fragment.append(value.slice(at))
    node.replaceWith(fragment)
  }
}

/** The lines around a place, rendered as the note reads. */
function ContextPreview({ path, place, query, cache }: { path: string; place: LinkPlace; query: string; cache: EquationCache }) {
  const equations = useEquations(cache, path, place)
  const ref = useRef<HTMLDivElement>(null)
  // Rendered again when the user's math commands or the interface language change (both are in the cache's key).
  const { mathMacros } = useSettings()
  const locale = useLocale()
  // And when files, pictures or kinds of callout change.
  const [inputs, setInputs] = useState(0)
  useEffect(() => renderInputs.subscribe(() => setInputs((count) => count + 1)), [])
  const html = useMemo(() => contextHtml(path, place, equations), [path, place, equations, mathMacros, locale, inputs])
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    element.innerHTML = html
    markQuery(element, query)
    void fillStructures(element, fileVersion)
    // A picture, structure or drawing changed on disk is drawn again, though the HTML is the same.
  }, [html, query, inputs])
  return <div ref={ref} className="links-context link-preview-body" />
}

function Section(props: { title: string; count: number; children: React.ReactNode; empty: string }) {
  const [open, setOpen] = useState(true)
  return (
    <div className="links-section" data-open={open}>
      <button type="button" className="links-section-title" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={12} strokeWidth={2.25} /> : <ChevronRight size={12} strokeWidth={2.25} />}
        <span>{props.title}</span>
        <span className="links-count">{props.count}</span>
      </button>
      {open && (props.count === 0 ? <p className="links-empty muted">{props.empty}</p> : props.children)}
    </div>
  )
}

interface PlacesProps {
  cache: EquationCache
  group: Group
  collapsed: boolean
  context: boolean
  query: string
  onToggle(): void
  onOpen(place: LinkPlace): void
  onOpenNote(path: string): void
}

function Places({ cache, group, collapsed, context, query, onToggle, onOpen, onOpenNote }: PlacesProps) {
  const name = useRef<HTMLButtonElement>(null)
  const path = group.path
  // The pointer can enter a newly listed file as soon as the panel paints.
  useLayoutEffect(() => {
    if (name.current) return attachFilePreview(name.current, path, () => onOpenNote(path), 'links-panel')
  }, [path, onOpenNote])

  const keyOpen = (place: LinkPlace) => (event: ReactKeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onOpen(place)
    }
  }
  const clickOpen = (place: LinkPlace) => (event: ReactMouseEvent) => {
    // A web link in the context is not followed from here: the place opens.
    if ((event.target as HTMLElement).closest('a')) event.preventDefault()
    onOpen(place)
  }
  return (
    <div className="links-note" data-collapsed={collapsed}>
      <div className="links-note-row">
        <button
          type="button"
          className="links-fold"
          aria-expanded={!collapsed}
          aria-label={collapsed ? t('links.expand', { name: shownName(group.path) }) : t('links.collapse', { name: shownName(group.path) })}
          onClick={onToggle}
        >
          {collapsed ? <ChevronRight size={12} strokeWidth={2.25} /> : <ChevronDown size={12} strokeWidth={2.25} />}
        </button>
        <button
          ref={name}
          type="button"
          className="links-note-name"
          title={path}
          onClick={() => onOpenNote(path)}
          onContextMenu={(event) => void showActions(event, linkActions(path))}
        >
          <FileIcon name={baseName(group.path)} />
          <span>{withQuery(shownName(group.path), query, counter())}</span>
        </button>
        <span className="links-note-count">{group.places.length}</span>
      </div>
      {!collapsed &&
        group.places.map((place) => (
          <div
            key={place.line}
            role="button"
            tabIndex={0}
            className="links-place"
            data-context={context}
            title={t('links.line', { line: String(place.line) })}
            onContextMenu={(event) => void showActions(event, linkActions(group.placesIn, { line: place.line, column: place.column, length: place.length }))}
            onClick={clickOpen(place)}
            onKeyDown={keyOpen(place)}
          >
            {context ? <ContextPreview cache={cache} path={group.placesIn} place={place} query={query} /> : <LinePreview place={place} query={query} />}
          </div>
        ))}
    </div>
  )
}

type SectionId = 'linked' | 'outgoing' | 'unlinked'

export function LinksPanel({ active, activePath, onOpenFile }: LinksPanelProps) {
  useLocale()
  const state = useBacklinks(activePath, active)
  const outgoing = useOutgoing(activePath, active)
  const result = state.kind === 'done' ? state.result : null
  const { equationNumbers } = useSettings()
  const cache: EquationCache = useMemo(() => new Map(), [result, outgoing, equationNumbers])
  const [query, setQuery] = useState('')
  const [context, setContext] = useStoredFlag('stemma.links.context')
  const [allCollapsed, setAllCollapsed] = useStoredFlag('stemma.links.collapsed')
  // Notes folded or unfolded one by one, against how all of them are; forgotten when another file opens.
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => setToggled(new Set()), [activePath])
  // What a search finds is shown unfolded, until the button folds it all.
  const [unfoldFound, setUnfoldFound] = useState(true)
  const searching = query.trim() !== ''
  useEffect(() => {
    setToggled(new Set())
    setUnfoldFound(true)
  }, [searching])

  const groups: Record<SectionId, Group[]> = useMemo(
    () => ({
      linked: byNote(result?.linked ?? []),
      outgoing: activePath === null ? [] : outgoing.map(({ path, places }) => ({ path, placesIn: activePath, places })),
      unlinked: byNote(result?.unlinked ?? [])
    }),
    [result, outgoing, activePath]
  )
  const shown = useMemo(
    () => ({
      linked: filterGroups(groups.linked, query),
      outgoing: filterGroups(groups.outgoing, query),
      unlinked: filterGroups(groups.unlinked, query)
    }),
    [groups, query]
  )
  // How all notes are folded now, which the button turns over.
  const foldedAll = searching && unfoldFound ? false : allCollapsed
  const isCollapsed = (key: string): boolean => foldedAll !== toggled.has(key)
  const toggle = (key: string): void => {
    const next = new Set(toggled)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setToggled(next)
  }
  const count = (section: SectionId): number => shown[section].reduce((total, group) => total + group.places.length, 0)

  const list = (section: SectionId) =>
    shown[section].map((group) => {
      const key = `${section}\u0000${group.path}`
      return (
        <Places
          key={group.path}
          cache={cache}
          group={group}
          collapsed={isCollapsed(key)}
          context={context}
          query={query}
          onToggle={() => toggle(key)}
          onOpen={(place) => {
            onOpenFile(group.placesIn, { line: place.line, column: place.column, length: place.length })
            if (section === 'linked') recordLink('link:backlink', group.placesIn)
          }}
          onOpenNote={onOpenFile}
        />
      )
    })
  const empty = (none: string): string => (state.kind === 'loading' ? t('links.loading') : searching ? t('links.noMatch') : none)

  return (
    <section className="links-panel" aria-label={t('links.title')}>
      <PanelHeader title={t('links.title')} help={t('links.help')}>
        <span className="links-tools">
          <button
            type="button"
            className="outline-pin"
            aria-pressed={context}
            aria-label={t('links.context')}
            title={t('links.context')}
            onClick={() => setContext(!context)}
          >
            <TextQuote size={14} />
          </button>
          <button
            type="button"
            className="outline-pin"
            aria-label={foldedAll ? t('links.expandAll') : t('links.collapseAll')}
            title={foldedAll ? t('links.expandAll') : t('links.collapseAll')}
            onClick={() => {
              setAllCollapsed(!foldedAll)
              setUnfoldFound(false)
              setToggled(new Set())
            }}
          >
            {foldedAll ? <ChevronsUpDown size={14} /> : <ChevronsDownUp size={14} />}
          </button>
        </span>
      </PanelHeader>
      {activePath === null ? (
        <PanelEmpty icon={FileText}>{t('links.noFile')}</PanelEmpty>
      ) : (
        <>
          <div className="formula-controls">
            <input
              type="search"
              className="formula-search"
              placeholder={t('links.search')}
              aria-label={t('links.search')}
              value={query}
              spellCheck={false}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && query !== '') {
                  event.preventDefault()
                  event.stopPropagation()
                  setQuery('')
                }
              }}
            />
          </div>
          {state.kind === 'failed' && <p className="formula-notice">{state.reason}</p>}
          <Section title={t('links.backlinks')} count={count('linked')} empty={empty(t('links.noBacklinks'))}>
            {list('linked')}
          </Section>
          {isNote(activePath) && (
            <Section title={t('links.outgoing')} count={count('outgoing')} empty={searching ? t('links.noMatch') : t('links.noOutgoing')}>
              {list('outgoing')}
            </Section>
          )}
          {isNote(activePath) && (
            <Section title={t('links.unlinked')} count={count('unlinked')} empty={empty(t('links.noUnlinked'))}>
              {list('unlinked')}
            </Section>
          )}
        </>
      )}
    </section>
  )
}
