import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Plus, X } from 'lucide-react'
import { formatEntry, labelIn } from '../../../shared/formatting'
import {
  BAR_KINDS,
  barChoice,
  barChoices,
  currentLayout,
  isDefaultLayout,
  movedItem,
  SEPARATOR_ID,
  withoutItem
} from '../../../shared/formatBarLayout'
import type { BarKind } from '../../../shared/formatBarLayout'
import { subscribeCalloutKinds } from '../editor/callouts'
import { vaultCallouts } from '../editor/calloutSources'
import { LayoutPractice } from './LayoutPractice'
import { recordEvent } from '../exercises/facts'
import { t, useLocale } from '../i18n'
import { updateSettings, useSettings } from '../settings'
import { BarIconView, barItemName, onSettingsBarKind, settingsBarKind, showBarInSettings } from './FormatBar'
import { Group, Setting, Switch } from './SettingsPanel'

const KIND_LABELS = { markdown: 'formatBar.kind.markdown', latex: 'formatBar.kind.latex' } as const

/**
 * The format bar on the settings' Editor page: whether it shows, and for
 * notes and for LaTeX files, which buttons there are and in which order.
 * Rows are dragged, or moved with their arrows, and taken off with ×; any
 * aid of a button's list can get a button of its own.
 */
export function FormatBarSettings() {
  const locale = useLocale()
  const { formatBar, formatBarLayout, calloutTypes, calloutManager } = useSettings()
  const imported = useSyncExternalStore(subscribeCalloutKinds, vaultCallouts)
  const [kind, setKindState] = useState<BarKind>(settingsBarKind)
  // A right-click on a bar asks for that bar's buttons, also while the settings are open.
  useEffect(() => onSettingsBarKind(setKindState), [])
  const setKind = (next: BarKind): void => showBarInSettings(next)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const rows = useRef<HTMLOListElement>(null)
  useEffect(() => {
    setQuery('')
    setCategory('')
    rows.current?.scrollTo(0, 0)
  }, [kind])
  const [dragged, setDragged] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const layout = currentLayout(kind, formatBarLayout[kind])
  const save = (next: string[] | null): void => void updateSettings({ formatBarLayout: { ...formatBarLayout, [kind]: next } })
  const reset = async (): Promise<void> => {
    await updateSettings({ formatBarLayout: { ...formatBarLayout, [kind]: null } })
    if (kind === 'markdown') recordEvent('format-bar:reset')
  }
  const shown = new Set(layout)
  const add = (id: string): void => {
    save([...layout, id])
    requestAnimationFrame(() => rows.current?.scrollTo(0, rows.current.scrollHeight))
  }
  const choices = barChoices(kind, calloutManager ? [...calloutTypes, ...imported] : calloutTypes)
  const groups = new Map(choices.map(({ from }) => [from.en, labelIn(from, locale)]))
  const search = query.trim().toLowerCase()
  const available = choices.filter(({ id, from, item }) => {
    if (shown.has(id) || (category && category !== from.en)) return false
    if (!search) return true
    const entry = formatEntry(id)
    const label = item.kind === 'choose' ? item.label : entry?.label
    return [label?.en, label?.zh, entry?.syntax, id].some((value) => value?.toLowerCase().includes(search))
  })

  return (
    <Group title={t('settings.group.formatBar')}>
      <LayoutPractice kind="format" />
      <Setting label={t('settings.formatBar')} hint={t('settings.formatBar.hint')}>
        <Switch label={t('settings.formatBar')} checked={formatBar} onChange={(on) => void updateSettings({ formatBar: on })} />
      </Setting>
      {formatBar && (
        <Setting label={t('formatBar.settings')} hint={t('formatBar.settings.hint')} stacked>
          <div className="format-bar-settings" data-kind={kind}>
            <div className="format-bar-settings-top">
              <div className="settings-segmented" role="radiogroup" aria-label={t('formatBar.settings')}>
                {BAR_KINDS.map((name) => (
                  <label key={name} data-checked={kind === name}>
                    <input type="radio" name="format-bar-kind" checked={kind === name} onChange={() => setKind(name)} />
                    {t(KIND_LABELS[name])}
                  </label>
                ))}
              </div>
              <button type="button" className="settings-button" disabled={isDefaultLayout(kind, formatBarLayout[kind])} onClick={() => void reset()}>
                {t('formatBar.reset')}
              </button>
            </div>
            <div className="format-bar-columns">
              <section>
                <div className="format-bar-head">
                  <strong>{t('formatBar.current')} · {layout.filter((id) => id !== SEPARATOR_ID).length}</strong>
                  <button type="button" className="settings-button" onClick={() => add(SEPARATOR_ID)}>
                    {t('formatBar.addSeparator')}
                  </button>
                </div>
                <ol ref={rows} className="format-bar-rows" aria-label={t('formatBar.buttons', { kind: t(KIND_LABELS[kind]) })}>
                  {layout.map((id, index) => {
                    const separator = id === SEPARATOR_ID
                    const choice = separator ? undefined : barChoice(kind, id)
                    if (!separator && !choice) return null
                    const name = choice ? barItemName(choice.item, locale) : t('formatBar.separator')
                    return (
                      <li
                        key={`${id}:${index}`}
                        className="format-bar-row"
                        data-id={id}
                        data-separator={separator || undefined}
                        data-over={over === index && dragged !== null && dragged !== index ? (dragged < index ? 'after' : 'before') : undefined}
                        draggable
                        onDragStart={(event) => {
                          setDragged(index)
                          event.dataTransfer.effectAllowed = 'move'
                          event.dataTransfer.setData('text/plain', id)
                        }}
                        onDragOver={(event) => {
                          if (dragged === null) return
                          event.preventDefault()
                          setOver(index)
                        }}
                        onDrop={(event) => {
                          event.preventDefault()
                          if (dragged !== null) save(movedItem(layout, dragged, index))
                          setDragged(null)
                          setOver(null)
                        }}
                        onDragEnd={() => {
                          setDragged(null)
                          setOver(null)
                        }}
                      >
                        <GripVertical size={14} className="format-bar-grip" aria-hidden />
                        <span className="format-bar-row-icon" aria-hidden>
                          {choice ? <BarIconView icon={choice.item.icon} name={name} /> : <span className="format-bar-row-line" />}
                        </span>
                        <span className="format-bar-row-name" title={name}>
                          {name}
                          {choice?.item.kind === 'choose' && <span className="format-bar-row-note" title={t('formatBar.list')}>▾</span>}
                        </span>
                        <span className="format-bar-row-actions">
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={t('formatBar.moveUp', { name })}
                            title={t('formatBar.moveUp', { name })}
                            disabled={index === 0}
                            onClick={() => save(movedItem(layout, index, index - 1))}
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={t('formatBar.moveDown', { name })}
                            title={t('formatBar.moveDown', { name })}
                            disabled={index === layout.length - 1}
                            onClick={() => save(movedItem(layout, index, index + 1))}
                          >
                            <ArrowDown size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={t('formatBar.removeRow', { name })}
                            title={t('formatBar.removeRow', { name })}
                            onClick={() => save(withoutItem(layout, index))}
                          >
                            <X size={14} />
                          </button>
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </section>
              <section>
                <div className="format-bar-head">
                  <strong>{t('formatBar.add')}</strong>
                  <select aria-label={t('formatBar.all')} value={category} onChange={(event) => setCategory(event.target.value)}>
                    <option value="">{t('formatBar.all')}</option>
                    {[...groups].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </div>
                <div className="format-catalog">
                  <input
                    type="search"
                    className="settings-text"
                    aria-label={t('formatBar.search')}
                    placeholder={t('formatBar.search')}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  <div className="format-options" key={category + ':' + query}>
                    {!available.length && <div className="format-empty">{t('formatBar.noMatches')}</div>}
                    {[...groups].map(([group, label]) => {
                      const matches = available.filter(({ from }) => from.en === group)
                      if (!matches.length) return null
                      return (
                        <div key={group} role="group" aria-label={label}>
                          {!category && <div className="format-category">{label}</div>}
                          {matches.map(({ id, item }) => {
                            const name = barItemName(item, locale)
                            const syntax = formatEntry(id)?.syntax
                            return (
                              <button
                                key={id}
                                type="button"
                                className="format-option"
                                data-id={id}
                                title={syntax ? `${name}  ${syntax}` : name}
                                aria-label={t('formatBar.pin', { name })}
                                onClick={() => add(id)}
                              >
                                <span className="format-bar-row-icon" aria-hidden><BarIconView icon={item.icon} name={name} /></span>
                                <span className="format-bar-row-name">{name}</span>
                                {syntax && <code>{syntax}</code>}
                                <Plus size={14} aria-hidden />
                              </button>
                            )
                          })}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </section>
            </div>
          </div>
        </Setting>
      )}
    </Group>
  )
}
