import { memo, useSyncExternalStore } from 'react'
import type { MouseEvent } from 'react'
import { calloutEntries, describeEntry, formatEntry, labelIn } from '../../../shared/formatting'
import type { BarIcon, BarItem } from '../../../shared/formatting'
import { barItems, currentLayout, itemId, shortName, withoutItem } from '../../../shared/formatBarLayout'
import type { BarKind } from '../../../shared/formatBarLayout'
import type { ContextMenuItem } from '../../../shared/api'
import { CALLOUT_ICONS, calloutCssColor } from '../../../shared/calloutTypes'
import { calloutKind, subscribeCalloutKinds } from '../editor/callouts'
import { textColorValue } from '../../../shared/textColors'
import { openSettingsPage } from '../browser/tabs'
import { createChannel } from '../events'
import { t, useLocale } from '../i18n'
import { updateSettings, useSettings } from '../settings'
import { Tex } from './Tex'
import { BAR_ICONS } from '../icons'

interface FormatBarProps {
  kind: BarKind
  /** Applies the aid with this id to the editor. */
  onApply(id: string): void
}

function CalloutGlyph({ type }: { type: string }) {
  const kind = useSyncExternalStore(subscribeCalloutKinds, () => calloutKind(type))
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className="callout-settings-icon" style={{ color: calloutCssColor(kind.color) }}>
      <path d={CALLOUT_ICONS[kind.icon]} />
    </svg>
  )
}

/** How a button looks. `name` is its name, for a button that shows the start of it. */
export function BarIconView({ icon, name }: { icon: BarIcon; name: string }) {
  if ('callout' in icon) return <CalloutGlyph type={icon.callout} />
  if ('math' in icon) return <Tex latex={icon.math} />
  if ('icon' in icon) {
    const Drawn = BAR_ICONS[icon.icon]
    return <Drawn size={16} />
  }
  if ('swatch' in icon) return <span className="format-swatch" style={{ background: textColorValue(icon.swatch, icon.background) }} />
  if ('short' in icon) return <span className="format-glyph format-short">{shortName(name)}</span>
  return (
    <span className="format-glyph" data-style={icon.style}>
      {icon.text}
    </span>
  )
}

/** The name of a button of the bar in the interface language. */
export function barItemName(item: BarItem, locale: string): string {
  if (item.kind === 'separator') return ''
  if (item.kind === 'choose') return labelIn(item.label, locale)
  const entry = formatEntry(item.entry)
  return entry ? labelIn(entry.label, locale) : item.entry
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

/** The bar whose buttons the settings show, kept while the app runs. */
let shownKind: BarKind = 'markdown'
const shownKindChanges = createChannel<BarKind>()

/** The bar the settings show its buttons of. */
export function settingsBarKind(): BarKind {
  return shownKind
}

/** Makes the settings show the buttons of a bar. */
export function showBarInSettings(kind: BarKind): void {
  shownKind = kind
  shownKindChanges.publish(kind)
}

/** Calls `listener` when the settings are to show another bar. */
export function onSettingsBarKind(listener: (kind: BarKind) => void): () => void {
  return shownKindChanges.subscribe(listener)
}

/** Opens the settings at the page where the bar is arranged, with that bar's buttons, and shows that part of it. */
export function openBarSettings(kind: BarKind): void {
  showBarInSettings(kind)
  openSettingsPage('editor')
  // The page is drawn after the tab opens.
  let tries = 0
  const reveal = (): void => {
    const target = document.querySelector<HTMLElement>(`.format-bar-settings[data-kind="${kind}"]`)
    if (target) target.scrollIntoView({ block: 'start' })
    else if (tries++ < 20) requestAnimationFrame(reveal)
  }
  requestAnimationFrame(reveal)
}

/**
 * The narrow strip beside a note or a LaTeX file with buttons for the
 * syntax that is often needed: text styles, lists, links, math and
 * symbols. A button with a corner mark offers a list to choose from. Which
 * buttons it has, and in which order, is set in the settings, or by a
 * right-click on it.
 */
export const FormatBar = memo(function FormatBar({ kind, onApply }: FormatBarProps) {
  const locale = useLocale()
  const { formatBarLayout, calloutTypes } = useSettings()
  const layout = formatBarLayout[kind]
  const items = barItems(kind, layout)

  const showMenu = async (event: MouseEvent, item: BarItem | null): Promise<void> => {
    event.preventDefault()
    const menu: ContextMenuItem[] = []
    if (item) menu.push({ id: 'remove', label: t('formatBar.remove', { name: barItemName(item, locale) }) }, { type: 'separator' })
    menu.push({ id: 'customize', label: t('formatBar.customize') })
    const chosen = await window.stemma.showContextMenu(menu)
    if (chosen === 'customize') openBarSettings(kind)
    else if (chosen === 'remove' && item) {
      const ids = currentLayout(kind, layout)
      const at = ids.indexOf(itemId(item))
      if (at !== -1) void updateSettings({ formatBarLayout: { ...formatBarLayout, [kind]: withoutItem(ids, at) } })
    }
  }

  return (
    <div
      className="format-bar"
      role="toolbar"
      aria-orientation="vertical"
      aria-label={t('formatBar.label')}
      data-kind={kind}
      onContextMenu={(event) => void showMenu(event, null)}
    >
      {items.map((item, index) => {
        if (item.kind === 'separator') return <div key={index} className="format-separator" role="separator" />
        const name = barItemName(item, locale)
        if (item.kind === 'button') {
          const entry = formatEntry(item.entry)
          if (!entry) return null
          return (
            <button
              key={item.entry}
              type="button"
              className="format-button"
              data-entry={entry.id}
              aria-label={name}
              title={entry.syntax ? `${name}  ${entry.syntax}` : name}
              // Keeps the focus, and with it the selection, in the editor.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onApply(entry.id)}
              onContextMenu={(event) => {
                event.stopPropagation()
                void showMenu(event, item)
              }}
            >
              <BarIconView icon={item.icon} name={name} />
            </button>
          )
        }
        return (
          <button
            key={item.id}
            type="button"
            className="format-button format-choose"
            data-group={item.id}
            aria-label={name}
            aria-haspopup="menu"
            title={name}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void choose(item.id === 'group.callout' ? calloutEntries(calloutTypes) : item.entries, locale, onApply)}
            onContextMenu={(event) => {
              event.stopPropagation()
              void showMenu(event, item)
            }}
          >
            <BarIconView icon={item.icon} name={name} />
          </button>
        )
      })}
    </div>
  )
})
