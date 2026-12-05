import { useEffect, useState } from 'react'
import {
  CALLOUT_ICON_NAMES,
  CALLOUT_ICONS,
  calloutCssColor,
  isCalloutId,
  normalizeCustomCallouts
} from '../../../shared/calloutTypes'
import type { CalloutIcon, CustomCallout } from '../../../shared/calloutTypes'
import { calloutKind } from '../editor/callouts'
import { loadCalloutKinds, vaultCallouts } from '../editor/calloutSources'
import { t, useLocale } from '../i18n'
import { updateSettings, useSettings } from '../settings'
import { Group, Setting, Switch } from './SettingsPanel'

/** A named color as `#rrggbb`, for the color picker. */
const PICKER_COLORS: Record<string, string> = {
  blue: '#2f6fd0',
  teal: '#17808c',
  green: '#2e8b57',
  orange: '#c2601c',
  red: '#c8442f',
  purple: '#8a4fc7',
  gray: '#6f6c64'
}

function Icon({ icon, color }: { icon: CalloutIcon; color: string }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="callout-settings-icon" style={{ color }}>
      <path d={CALLOUT_ICONS[icon]} />
    </svg>
  )
}

/**
 * Kinds of callout of the user's own: a name, a color and an icon each,
 * besides those read from the vault's Callout Manager plugin.
 */
export function CalloutSettings() {
  useLocale()
  const settings = useSettings()
  const [vault, setVault] = useState<CustomCallout[]>(vaultCallouts())
  useEffect(() => {
    void loadCalloutKinds().then(() => setVault(vaultCallouts()))
  }, [])
  const kinds = settings.calloutTypes
  const change = (next: CustomCallout[]): void => void updateSettings({ calloutTypes: normalizeCustomCallouts(next) })
  const [draft, setDraft] = useState('')
  const draftId = draft.trim().toLowerCase()
  const canAdd = isCalloutId(draftId) && !kinds.some((kind) => kind.id === draftId)

  return (
    <Group title={t('settings.callouts')} hint={t('settings.callouts.hint')}>
      <Setting
        label={t('settings.calloutManager')}
        hint={
          vault.length > 0
            ? t('settings.calloutManager.found', { names: vault.map((kind) => kind.id).join(', ') })
            : t('settings.calloutManager.hint')
        }
      >
        <Switch
          label={t('settings.calloutManager')}
          checked={settings.calloutManager}
          onChange={(calloutManager) => void updateSettings({ calloutManager })}
        />
      </Setting>
      <Setting label={t('settings.calloutTypes')} hint={t('settings.calloutTypes.hint')} stacked>
        <div className="callout-settings">
          {kinds.map((kind, index) => (
            <div key={kind.id} className="callout-settings-row">
              <Icon icon={kind.icon} color={calloutCssColor(kind.color)} />
              <code className="callout-settings-name">{kind.id}</code>
              <input
                type="color"
                aria-label={t('settings.calloutTypes.color', { name: kind.id })}
                value={kind.color.startsWith('#') ? kind.color : PICKER_COLORS[kind.color]}
                onChange={(event) =>
                  change(kinds.map((other, at) => (at === index ? { ...other, color: event.target.value as `#${string}` } : other)))
                }
              />
              <select
                aria-label={t('settings.calloutTypes.icon', { name: kind.id })}
                value={kind.icon}
                onChange={(event) =>
                  change(kinds.map((other, at) => (at === index ? { ...other, icon: event.target.value as CalloutIcon } : other)))
                }
              >
                {CALLOUT_ICON_NAMES.map((name) => (
                  <option key={name} value={name}>
                    {t(`calloutIcon.${name}`)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="settings-button"
                aria-label={t('settings.calloutTypes.remove', { name: kind.id })}
                onClick={() => change(kinds.filter((_, at) => at !== index))}
              >
                {t('settings.calloutTypes.removeShort')}
              </button>
            </div>
          ))}
          <form
            className="callout-settings-row"
            onSubmit={(event) => {
              event.preventDefault()
              if (!canAdd) return
              // A kind that exists already starts from its look, to be changed.
              const base = calloutKind(draftId)
              change([...kinds, { id: draftId, color: base.color, icon: base.icon }])
              setDraft('')
            }}
          >
            <input
              type="text"
              className="settings-text"
              aria-label={t('settings.calloutTypes.new')}
              placeholder={t('settings.calloutTypes.new')}
              value={draft}
              spellCheck={false}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button type="submit" className="settings-button" disabled={!canAdd}>
              {t('settings.calloutTypes.add')}
            </button>
          </form>
        </div>
      </Setting>
    </Group>
  )
}
