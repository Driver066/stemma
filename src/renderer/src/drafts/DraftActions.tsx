import { alerts } from '../notifications'
import { Save, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { baseName } from '../../../shared/paths'
import { describeError } from '../errors'
import { openPath, toasts } from '../fileOps'
import { t } from '../i18n'
import type { Draft } from './types'

/**
 * The actions of a draft, shown above it in the side bar that holds it
 * (panels/SideBar.tsx): save it as a document, and clear it.
 */

/** How soon the second click must come for the clear button to clear. */
export const CLEAR_WINDOW_MS = 1200

export function useEmpty(draft: Draft): boolean {
  return useSyncExternalStore(draft.subscribe, draft.isEmpty)
}

/** The button that clears a draft: red while the draft holds something, and only on a second click soon after the first. */
export function ClearButton({ draft }: { draft: Draft }) {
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
      <Trash2 size={16} />
      {armed && <span className="draft-clear-hint">{t('drafts.clearAgain')}</span>}
    </button>
  )
}

/** Saves a draft as a document of its own, and opens it when it went into the open folder. */
export async function saveAs(draft: Draft): Promise<void> {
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
    alerts.publish(t('drafts.saveFailed', { error: describeError(error) }))
  }
}

export function SaveButton({ draft }: { draft: Draft }) {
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
      <Save size={16} />
    </button>
  )
}
