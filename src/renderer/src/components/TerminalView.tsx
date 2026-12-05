import { useEffect, useRef } from 'react'
import { t, useLocale } from '../i18n'
import { attachTerminal, closeTerminal, fitTerminal, newTerminal, selectTerminal, useTerminals } from '../terminal/terminals'

/** The terminals as tabs in the panel's header, with a button for a new one. */
export function TerminalTabs() {
  useLocale()
  const { tabs, active } = useTerminals()
  return (
    <div className="terminal-tabs" role="tablist" aria-label={t('terminal.title')}>
      {tabs.map((tab, index) => (
        <span key={tab.id} className="terminal-tab" data-active={tab.id === active} data-exited={tab.exitCode !== null}>
          <button type="button" role="tab" aria-selected={tab.id === active} onClick={() => selectTerminal(tab.id)}>
            {tabs.length > 1 ? `${tab.title} ${index + 1}` : tab.title}
          </button>
          <button
            type="button"
            className="terminal-tab-close"
            title={t('terminal.kill')}
            aria-label={t('terminal.kill')}
            onClick={() => closeTerminal(tab.id)}
          >
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </span>
      ))}
      <button
        type="button"
        className="icon-button terminal-new"
        title={t('terminal.new')}
        aria-label={t('terminal.new')}
        onClick={() => void newTerminal()}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}

/** Where the shown terminal draws. */
export function TerminalView() {
  useLocale()
  const { tabs, active } = useTerminals()
  const host = useRef<HTMLDivElement>(null)
  const tab = tabs.find((candidate) => candidate.id === active)

  useEffect(() => {
    const node = host.current
    if (!node || !tab) return
    attachTerminal(tab, node)
    tab.terminal.focus()
    // Follows the size of the panel, which the user can drag.
    const observer = new ResizeObserver(() => fitTerminal(tab))
    observer.observe(node)
    return () => {
      observer.disconnect()
      tab.element.remove()
    }
  }, [tab])

  return (
    <div className="terminal-view" ref={host}>
      {!tab && (
        <div className="terminal-empty">
          <button type="button" className="output-button" onClick={() => void newTerminal()}>
            {t('terminal.new')}
          </button>
        </div>
      )}
    </div>
  )
}
