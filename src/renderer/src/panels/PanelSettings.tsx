import { LayoutPractice } from '../components/LayoutPractice'
import { recordEvent } from '../exercises/facts'
import { DEFAULT_PANEL_LAYOUT, isHidden, movePanel, sameLayout, setPanelHidden } from '../../../shared/panels'
import type { PanelId, Side } from '../../../shared/panels'
import { t } from '../i18n'
import { updateSettings, useSettings } from '../settings'
import { Group, Setting, Switch } from '../components/SettingsPanel'
import { SettingsLocation } from '../components/SettingsLocation'
import { hasPanel, panelInfo } from './panels'

/**
 * The side bars' tabs on the settings' Appearance page: which bar each
 * panel is in and whether it shows. Their order is set by dragging the
 * tabs in the bars.
 */
export function PanelSettings() {
  const { panelLayout: layout } = useSettings()
  const save = (next: typeof layout): void => void updateSettings({ panelLayout: next })
  const reset = async (): Promise<void> => {
    await updateSettings({ panelLayout: DEFAULT_PANEL_LAYOUT })
    recordEvent('panels:reset')
  }
  const rows: [PanelId, Side][] = [
    ...layout.left.filter(hasPanel).map((panel): [PanelId, Side] => [panel, 'left']),
    ...layout.right.filter(hasPanel).map((panel): [PanelId, Side] => [panel, 'right'])
  ]
  return (
    <Group title={t('settings.group.panels')} hint={t('settings.panels.hint')}>
      <LayoutPractice kind="panels" />
      {rows.map(([panel, side]) => {
        const info = panelInfo(panel)!
        const name = t(info.label)
        return (
          <Setting key={panel} label={name} hint="">
            <div className="settings-panel-row" data-panel={panel}>
              <info.Icon size={15} className="settings-panel-icon" />
              <select
                aria-label={t('settings.panels.side', { name })}
                value={side}
                onChange={(event) => save(movePanel(layout, panel, event.target.value as Side))}
              >
                <option value="left">{t('panels.leftBar')}</option>
                <option value="right">{t('panels.rightBar')}</option>
              </select>
              <Switch
                label={t('settings.panels.shown', { name })}
                checked={!isHidden(layout, panel)}
                onChange={(shown) => save(setPanelHidden(layout, panel, !shown))}
              />
            </div>
          </Setting>
        )
      })}
      <div className="settings-row">
        <div className="settings-label">
          <span className="settings-hint">{t('settings.panels.dragHint')}</span>
          <SettingsLocation name={t('settings.panels.dragHint')} />
        </div>
        <div className="settings-control">
          <button type="button" className="settings-button" disabled={sameLayout(layout, DEFAULT_PANEL_LAYOUT)} onClick={() => void reset()}>
            {t('panels.reset')}
          </button>
        </div>
      </div>
    </Group>
  )
}
