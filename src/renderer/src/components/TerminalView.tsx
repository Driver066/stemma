import { Plus, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { t, useLocale } from '../i18n'
import { attachTerminal, closeTerminal, fitTerminal, newTerminal, selectTerminal, useTerminals } from '../terminal/terminals'
import type { TerminalTab } from '../terminal/terminals'

/** Keep long interpreter paths in the tooltip. For a virtual environment show its folder. */
function tabName(tab: TerminalTab): string {
  if (!tab.repl) return tab.title
  const path = tab.repl.pythonPath
  const label = tab.repl.folder ? 'Python · ' + tab.repl.folder : 'Python'
  if (!path) return label
  const parts = path.split(/[\\/]/)
  const folder = parts.at(-3)
  const name = folder && /^(bin|Scripts)$/i.test(parts.at(-2) ?? '') && !/^(usr|local)$/i.test(folder)
    ? folder
    : parts.at(-1)
  return label + ' · ' + name
}

/** The terminals as tabs in the panel's header, with a button for a new one. */
export function TerminalTabs() {
  useLocale()
  const { tabs, active } = useTerminals()
  return (
    <div className="terminal-tabs" role="tablist" aria-label={t('terminal.title')}>
      {tabs.map((tab, index) => (
        <span key={tab.id} className="terminal-tab" data-active={tab.id === active} data-exited={tab.exitCode !== null}>
          <button
            type="button"
            role="tab"
            title={tab.repl ? [tab.repl.folder, tab.repl.pythonPath || t('langMenu.python.auto')].filter(Boolean).join(' — ') : undefined}
            aria-selected={tab.id === active}
            onClick={() => selectTerminal(tab.id)}
          >
            {tabName(tab)}{tabs.length > 1 ? ` ${index + 1}` : ''}
          </button>
          <button
            type="button"
            className="terminal-tab-close"
            title={t('terminal.kill')}
            aria-label={t('terminal.kill')}
            onClick={() => closeTerminal(tab.id)}
          >
            <X size={12} />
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
        <Plus size={14} />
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
    // Exit updates the tab record. The same xterm is still mounted and
    // must not take focus back from a user already editing the next line.
  }, [tab?.terminal])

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
