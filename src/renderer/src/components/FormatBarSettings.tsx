import { recordEvent } from '../exercises/facts'
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical, X } from 'lucide-react'
import { labelIn } from '../../../shared/formatting'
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
  const { formatBar, formatBarLayout } = useSettings()
  const [kind, setKindState] = useState<BarKind>(settingsBarKind)
  // A right-click on a bar asks for that bar's buttons, also while the settings are open.
  useEffect(() => onSettingsBarKind(setKindState), [])
  const setKind = (next: BarKind): void => showBarInSettings(next)
  const [dragged, setDragged] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const layout = currentLayout(kind, formatBarLayout[kind])
  const save = (next: string[] | null): void => void updateSettings({ formatBarLayout: { ...formatBarLayout, [kind]: next } })
  const reset = async (): Promise<void> => {
    await updateSettings({ formatBarLayout: { ...formatBarLayout, [kind]: null } })
    if (kind === 'markdown') recordEvent('format-bar:reset')
  }
  const shown = new Set(layout)
  const available = barChoices(kind).filter((choice) => !shown.has(choice.id))
  // The buttons the bar comes with first, then the aids of each list, under its name.
  const groups: { label: string; choices: typeof available }[] = []
  for (const choice of available) {
    const label = choice.from ? labelIn(choice.from, locale) : t('formatBar.fromBar')
    const group = groups.find((existing) => existing.label === label)
    if (group) group.choices.push(choice)
    else groups.push({ label, choices: [choice] })
  }

  return (
    <Group title={t('settings.group.formatBar')}>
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
            <ol className="format-bar-rows" aria-label={t('formatBar.buttons', { kind: t(KIND_LABELS[kind]) })}>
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
                      {choice ? choice.item.kind !== 'separator' && <BarIconView icon={choice.item.icon} name={name} /> : <span className="format-bar-row-line" />}
                    </span>
                    <span className="format-bar-row-name">
                      {name}
                      {choice?.item.kind === 'choose' && <span className="format-bar-row-note">{t('formatBar.list')}</span>}
                      {choice?.from && <span className="format-bar-row-note">{labelIn(choice.from, locale)}</span>}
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
            <div className="format-bar-add">
              <select
                aria-label={t('formatBar.add')}
                value=""
                onChange={(event) => {
                  if (event.target.value) save([...layout, event.target.value])
                }}
              >
                <option value="">{t('formatBar.add')}</option>
                {groups.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.choices.map((choice) => (
                      <option key={choice.id} value={choice.id}>
                        {barItemName(choice.item, locale)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button type="button" className="settings-button" onClick={() => save([...layout, SEPARATOR_ID])}>
                {t('formatBar.addSeparator')}
              </button>
            </div>
          </div>
        </Setting>
      )}
    </Group>
  )
}
