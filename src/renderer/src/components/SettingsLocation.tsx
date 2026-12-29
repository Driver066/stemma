import { createContext, useContext } from 'react'
import { t } from '../i18n'

export interface SettingLocation {
  group: string
  name?: string
}

export const SearchPage = createContext<{ title: string; open(target: SettingLocation): void } | null>(null)
export const SearchGroup = createContext('')

/** Results remain editable. This separate action opens the same control in its page. */
export function SettingsLocation({ name, title }: { name?: string; title?: string }) {
  const page = useContext(SearchPage)
  const groupTitle = useContext(SearchGroup)
  if (!page) return null
  const group = title ?? groupTitle
  const path = [page.title, group].filter(Boolean).join(' › ')
  const action = t('settings.search.locate')
  return (
    <button
      type="button"
      className="settings-link settings-location"
      title={[t('settings.search.open'), path, name].filter(Boolean).join(' › ')}
      aria-label={[action, path, name].filter(Boolean).join(' · ')}
      onClick={() => page.open({ group, name })}
    >
      <span>{path}</span> {action}
    </button>
  )
}
