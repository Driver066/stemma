import { fileKind } from '../editor/languages'
import { menuLanguageOf } from '../languageCommands'
import { useDocumentStatus } from '../hooks'
import { t, useLocale } from '../i18n'

/**
 * The strip at the bottom of the window. It says, for the document in the
 * active tab, whether it is saved, where the cursor is, and what kind of file it is.
 */
export function StatusBar({ activePath }: { activePath: string | null }) {
  useLocale()
  const status = useDocumentStatus(activePath)
  return (
    <footer className="status-bar">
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
