import { useEffect, useState } from 'react'
import { countedText, countWords } from '../../../shared/wordCount'
import type { Count } from '../../../shared/wordCount'
import { fileKind } from '../editor/languages'
import { documentText, editDocument, subscribeStatus } from '../editor/registry'
import { countsSignificantFigures, sigfigsChange } from '../../../shared/chemistry/sigfigs'
import { useSettings } from '../settings'
import { menuLanguageOf } from '../languageCommands'
import { useDocumentStatus } from '../hooks'
import { t, useLocale } from '../i18n'
import { HelpIcon } from './EditorTab'

/**
 * The strip at the bottom of the window. It opens the manual, and says, for
 * the document in the active tab, whether it is saved, where the cursor is,
 * and what kind of file it is.
 */
/** The words of the note at `path`, counted again a moment after it changes; null for other files. */
function useWordCount(path: string | null, enabled: boolean): Count | null {
  const [count, setCount] = useState<Count | null>(null)
  useEffect(() => {
    setCount(null)
    if (!enabled || path === null || !['markdown', 'text'].includes(fileKind(path))) return
    let text: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = (): void => {
      const now = documentText(path)
      if (now === null || now === text) return
      text = now
      setCount(countWords(countedText(now)))
    }
    read()
    const unsubscribe = subscribeStatus(() => {
      clearTimeout(timer)
      timer = setTimeout(read, 300)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [path, enabled])
  return count
}

/** Whether the note at `path` counts significant figures, read again when it changes. */
function useSigfigs(path: string | null): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    setOn(false)
    if (path === null || fileKind(path) !== 'markdown') return
    const read = (): void => setOn(countsSignificantFigures(documentText(path) ?? ''))
    read()
    return subscribeStatus(read)
  }, [path])
  return on
}

const number = (value: number): string => value.toLocaleString()

export function StatusBar({ activePath, onOpenManual }: { activePath: string | null; onOpenManual(): void }) {
  useLocale()
  const status = useDocumentStatus(activePath)
  const { wordCount } = useSettings()
  const count = useWordCount(activePath, wordCount)
  const selected = count && status?.selection ? countWords(status.selection).words : 0
  const sigfigs = useSigfigs(activePath)
  return (
    <footer className="status-bar">
      {/* Always there, also before a folder is open. */}
      <button type="button" className="status-manual" title={t('manual.openHint')} onClick={onOpenManual}>
        <HelpIcon size={13} />
        {t('manual.open')}
      </button>
      {activePath !== null && status && (
        <>
          <span className="status-save" data-state={status.saveState} role="status">
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              {status.saveState === 'saved' ? (
                <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <circle cx="8" cy="8" r="3.4" fill="currentColor" />
              )}
            </svg>
            {t(`status.${status.saveState}`)}
          </span>
          <span className="status-spacer" />
          {/\.ipynb$/i.test(activePath) ? (
            // A notebook has cells, not one text with a cursor in it.
            <span>{t('kind.notebook')}</span>
          ) : (
            <>
              {count && (
                <span className="status-words" title={t('status.characters', { count: number(count.characters) })}>
                  {selected > 0
                    ? t('status.selectedWords', { count: number(selected) })
                    : count.words === 1
                      ? t('status.oneWord')
                      : t('status.words', { count: number(count.words) })}
                </span>
              )}
              {sigfigs && activePath !== null && (
                <button
                  type="button"
                  className="status-language status-sigfigs"
                  title={t('status.sigfigsHint')}
                  onClick={() => editDocument(activePath, (state) => ({ changes: sigfigsChange(state.doc.toString(), false) }))}
                >
                  {t('status.sigfigs')}
                </button>
              )}
              <span>
                {t('status.position', { line: String(status.line), column: String(status.column) })}
              </span>
              {menuLanguageOf(activePath) ? (
                // Offers the same menu as the one the menu bar shows for this language.
                <button
                  type="button"
                  className="status-language"
                  title={t('langMenu.statusHint')}
                  onClick={() => window.stemma.menu.popupLanguage()}
                >
                  {t(`kind.${fileKind(activePath)}`)}
                </button>
              ) : (
                <span>{t(`kind.${fileKind(activePath)}`)}</span>
              )}
            </>
          )}
        </>
      )}
    </footer>
  )
}
