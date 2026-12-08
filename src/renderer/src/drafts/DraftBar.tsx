import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { baseName } from '../../../shared/paths'
import type { DraftId } from '../../../shared/drafts'
import { describeError } from '../errors'
import { notices, openPath, toasts } from '../fileOps'
import { t, useLocale } from '../i18n'
import { DRAFT_TABS } from './tabs'
import type { Draft, DraftPageHandle, DraftTab } from './types'

/** How soon the second click must come for the clear button to clear. */
export const CLEAR_WINDOW_MS = 1200

function useEmpty(draft: Draft): boolean {
  return useSyncExternalStore(draft.subscribe, draft.isEmpty)
}

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round">
      <path d={path} />
    </svg>
  )
}

function TabButton(props: { tab: DraftTab; selected: boolean; onSelect(): void }) {
  const { tab, selected } = props
  const empty = useEmpty(tab.draft)
  return (
    <button
      type="button"
      role="tab"
      className="icon-button draft-tab"
      data-draft={tab.id}
      data-filled={!empty || undefined}
      aria-selected={selected}
      title={t(tab.label)}
      aria-label={t(tab.label)}
      onClick={props.onSelect}
    >
      <Icon path={tab.icon} />
    </button>
  )
}

/** The button that clears a draft: red while the draft holds something, and only on a second click soon after the first. */
function ClearButton({ draft }: { draft: Draft }) {
  const empty = useEmpty(draft)
  const [armed, setArmed] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const disarm = (): void => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    setArmed(false)
  }
  useEffect(() => disarm, [])
  // Another draft, or one emptied otherwise, starts over.
  useEffect(disarm, [draft, empty])
  const label = empty ? t('drafts.clearEmpty') : armed ? t('drafts.clearAgain') : t('drafts.clear')
  return (
    <button
      type="button"
      className="icon-button draft-clear"
      data-filled={!empty || undefined}
      data-armed={armed || undefined}
      disabled={empty}
      title={label}
      aria-label={label}
      onClick={() => {
        if (empty) return
        if (armed) {
          disarm()
          draft.reset()
          toasts.publish(t('drafts.cleared'))
          return
        }
        setArmed(true)
        timer.current = setTimeout(disarm, CLEAR_WINDOW_MS)
      }}
    >
      <Icon path="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v4M9 7v4" />
      {armed && <span className="draft-clear-hint">{t('drafts.clearAgain')}</span>}
    </button>
  )
}

/** Saves a draft as a document of its own, and opens it when it went into the open folder. */
async function saveAs(draft: Draft): Promise<void> {
  try {
    const file = await draft.toFile()
    const saved = await window.stemma.drafts.saveAs(file.name, file.content)
    if (!saved) return
    // Links that led from the draft lead from where the file went.
    if (saved.inWorkspace && file.retarget && typeof file.content === 'string') {
      const text = file.retarget(saved.inWorkspace)
      if (text !== file.content) await window.stemma.fs.write(saved.inWorkspace, text)
    }
    toasts.publish(t('drafts.saved', { file: baseName(saved.path.replace(/\\/g, '/')) }))
    if (saved.inWorkspace) openPath(saved.inWorkspace)
  } catch (error) {
    notices.publish(t('drafts.saveFailed', { error: describeError(error) }))
  }
}

function SaveButton({ draft }: { draft: Draft }) {
  const empty = useEmpty(draft)
  return (
    <button
      type="button"
      className="icon-button draft-save"
      disabled={empty}
      title={t('drafts.saveAs')}
      aria-label={t('drafts.saveAs')}
      onClick={() => void saveAs(draft)}
    >
      <Icon path="M3 2.5h8l2 2v9H3zM5.5 2.5v3.5h5V2.5M5 13.5V9.5h6v4" />
    </button>
  )
}

interface Props {
  /** Hidden, but kept with all its pages. */
  hidden: boolean
  root: string
  width: number
  tab: DraftId
  onSelect(tab: DraftId): void
  onClose(): void
  activePath: string | null
  /** Changes when a page is asked for from the menu, to take the focus. */
  focusRequest: number
}

/**
 * The scratchpad: the bar on the right with a tab for each draft. A page
 * is made the first time its tab shows and kept while others show, so that
 * nothing in it, such as a running kernel, is lost.
 */
export function DraftBar({ hidden, root, width, tab, onSelect, onClose, activePath, focusRequest }: Props) {
  useLocale()
  const current = DRAFT_TABS.find(({ id }) => id === tab) ?? DRAFT_TABS[0]
  const [made, setMade] = useState<ReadonlySet<DraftId>>(() => new Set([current.id]))
  const handles = useRef(new Map<DraftId, DraftPageHandle>()).current

  useEffect(() => {
    if (!made.has(current.id)) setMade((before) => new Set([...before, current.id]))
  }, [current.id, made])

  // The page asked for takes the focus, once it is there: a lazy one may take a moment.
  useEffect(() => {
    if (focusRequest === 0) return
    let tries = 0
    const timer = setInterval(() => {
      const handle = handles.get(current.id)
      if (handle || ++tries > 50) clearInterval(timer)
      handle?.focus()
    }, 40)
    return () => clearInterval(timer)
  }, [focusRequest])

  return (
    <aside className="drafts" style={{ width }} hidden={hidden} aria-label={t('drafts.title')}>
      <div className="drafts-header">
        <div className="sidebar-tabs drafts-tabs" role="tablist" aria-label={t('drafts.tabs')}>
          {DRAFT_TABS.map((each) => (
            <TabButton key={each.id} tab={each} selected={each.id === current.id} onSelect={() => onSelect(each.id)} />
          ))}
        </div>
        <span className="drafts-name">{t(current.label)}</span>
        <div className="drafts-actions">
          <SaveButton draft={current.draft} />
          <ClearButton draft={current.draft} />
          <button type="button" className="icon-button" title={t('drafts.close')} aria-label={t('drafts.close')} onClick={onClose}>
            <Icon path="M4.5 4.5l7 7M11.5 4.5l-7 7" />
          </button>
        </div>
      </div>
      {DRAFT_TABS.filter(({ id }) => made.has(id)).map(({ id, Page }) => (
        <div key={id} className="drafts-page" data-draft={id} hidden={id !== current.id}>
          <Suspense fallback={<p className="muted drafts-loading">{t('drafts.loading')}</p>}>
            <Page
              ref={(handle: DraftPageHandle | null) => {
                if (handle) handles.set(id, handle)
                else handles.delete(id)
              }}
              active={!hidden && id === current.id}
              activePath={activePath}
              root={root}
            />
          </Suspense>
        </div>
      ))}
    </aside>
  )
}
