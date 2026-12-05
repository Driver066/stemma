import { memo } from 'react'
import { describeEntry, formatEntry, labelIn, LATEX_BAR, MARKDOWN_BAR } from '../../../shared/formatting'
import type { BarIcon, BarItem } from '../../../shared/formatting'
import type { ContextMenuItem } from '../../../shared/api'
import { t, useLocale } from '../i18n'
import { Tex } from './Tex'

interface FormatBarProps {
  kind: 'markdown' | 'latex'
  /** Applies the aid with this id to the editor. */
  onApply(id: string): void
}

function Icon({ icon }: { icon: BarIcon }) {
  if ('math' in icon) return <Tex latex={icon.math} />
  if ('svg' in icon) {
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
        <path d={icon.svg} />
      </svg>
    )
  }
  return (
    <span className="format-glyph" data-style={icon.style}>
      {icon.text}
    </span>
  )
}

/** Shows a list of aids under the pointer and applies the one chosen. */
async function choose(entries: (string | null)[], locale: string, onApply: (id: string) => void): Promise<void> {
  const items: ContextMenuItem[] = entries.map((id) => {
    if (id === null) return { type: 'separator' }
    const entry = formatEntry(id)
    return { id, label: entry ? describeEntry(entry, locale) : id }
  })
  const chosen = await window.stemma.showContextMenu(items)
  if (chosen) onApply(chosen)
}

/**
 * The narrow strip beside a note or a LaTeX file with buttons for the
 * syntax that is often needed: text styles, lists, links, math and
 * symbols. A button with a corner mark offers a list to choose from.
 */
export const FormatBar = memo(function FormatBar({ kind, onApply }: FormatBarProps) {
  const locale = useLocale()
  const items: BarItem[] = kind === 'markdown' ? MARKDOWN_BAR : LATEX_BAR
  return (
    <div className="format-bar" role="toolbar" aria-orientation="vertical" aria-label={t('formatBar.label')} data-kind={kind}>
      {items.map((item, index) => {
        if (item.kind === 'separator') return <div key={index} className="format-separator" role="separator" />
        if (item.kind === 'button') {
          const entry = formatEntry(item.entry)
          if (!entry) return null
          const name = labelIn(entry.label, locale)
          return (
            <button
              key={index}
              type="button"
              className="format-button"
              data-entry={entry.id}
              aria-label={name}
              title={entry.syntax ? `${name}  ${entry.syntax}` : name}
              // Keeps the focus, and with it the selection, in the editor.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onApply(entry.id)}
            >
              <Icon icon={item.icon} />
            </button>
          )
        }
        const name = labelIn(item.label, locale)
        return (
          <button
            key={index}
            type="button"
            className="format-button format-choose"
            aria-label={name}
            aria-haspopup="menu"
            title={name}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void choose(item.entries, locale, onApply)}
          >
            <Icon icon={item.icon} />
          </button>
        )
      })}
    </div>
  )
})
