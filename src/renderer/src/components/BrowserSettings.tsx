import { useEffect, useState } from 'react'
import { SEARCH_ENGINE_NAMES, SEARCH_ENGINES, homePage } from '../../../shared/browser'
import type { AdBlockStatus, BrowserExtension, SearchEngine } from '../../../shared/browser'
import { describeError } from '../errors'
import { t, useLocale } from '../i18n'
import { updateSettings, useSettings } from '../settings'
import { openBrowserTab } from '../browser/tabs'
import { Group, Setting, Switch } from './SettingsPanel'

/** The settings page of the built-in browser: browsing, the ad blocker, and extensions. */
export function BrowserSettings() {
  useLocale()
  const settings = useSettings()
  const [cleared, setCleared] = useState(false)
  return (
    <>
      <Group title={t('settings.browser.browsing')}>
        <Setting label={t('settings.browser.searchEngine')} hint={t('settings.browser.searchEngine.hint')}>
          <select
            aria-label={t('settings.browser.searchEngine')}
            value={settings.browserSearchEngine}
            onChange={(event) => void updateSettings({ browserSearchEngine: event.target.value as SearchEngine })}
          >
            {SEARCH_ENGINES.map((engine) => (
              <option key={engine} value={engine}>
                {SEARCH_ENGINE_NAMES[engine]}
              </option>
            ))}
          </select>
        </Setting>
        <Setting label={t('settings.browser.homePage')} hint={t('settings.browser.homePage.hint')} stacked>
          <input
            type="text"
            className="settings-text"
            aria-label={t('settings.browser.homePage')}
            value={settings.browserHomePage}
            placeholder={homePage('', settings.browserSearchEngine)}
            spellCheck={false}
            onChange={(event) => void updateSettings({ browserHomePage: event.target.value })}
          />
        </Setting>
        <Setting label={t('settings.browser.openLinks')} hint={t('settings.browser.openLinks.hint')}>
          <Switch
            label={t('settings.browser.openLinks')}
            checked={settings.browserOpenLinks}
            onChange={(browserOpenLinks) => void updateSettings({ browserOpenLinks })}
          />
        </Setting>
        <Setting label={t('settings.browser.clearData')} hint={t('settings.browser.clearData.hint')}>
          <button
            type="button"
            className="settings-button"
            disabled={cleared}
            onClick={() => {
              void window.stemma.browser.clearData().then(() => setCleared(true))
            }}
          >
            {cleared ? t('settings.browser.cleared') : t('settings.browser.clear')}
          </button>
        </Setting>
      </Group>

      <Group title={t('settings.browser.clip')}>
        <Setting label={t('settings.browser.clipFolder')} hint={t('settings.browser.clipFolder.hint')} stacked>
          <input
            type="text"
            className="settings-text"
            aria-label={t('settings.browser.clipFolder')}
            value={settings.browserClipFolder}
            placeholder={t('settings.browser.clipFolder.placeholder')}
            spellCheck={false}
            onChange={(event) => void updateSettings({ browserClipFolder: event.target.value })}
          />
        </Setting>
        <Setting label={t('settings.browser.clipImages')} hint={t('settings.browser.clipImages.hint')}>
          <Switch
            label={t('settings.browser.clipImages')}
            checked={settings.browserClipImages}
            onChange={(browserClipImages) => void updateSettings({ browserClipImages })}
          />
        </Setting>
      </Group>

      <Group title={t('settings.browser.adBlock')}>
        <Setting label={t('settings.browser.adBlock.block')} hint={t('settings.browser.adBlock.hint')} stacked>
          <div className="settings-inline">
            <Switch
              label={t('settings.browser.adBlock.block')}
              checked={settings.browserAdBlock}
              onChange={(browserAdBlock) => void updateSettings({ browserAdBlock })}
            />
            <AdBlockState />
          </div>
        </Setting>
      </Group>

      <ExtensionSettings />
    </>
  )
}

function AdBlockState() {
  useLocale()
  const [status, setStatus] = useState<AdBlockStatus | null>(null)
  useEffect(() => {
    // A change that arrives first is newer than the answer to the question.
    let changed = false
    void window.stemma.browser.adBlock().then((status) => {
      if (!changed) setStatus(status)
    })
    return window.stemma.browser.onAdBlockChange((status) => {
      changed = true
      setStatus(status)
    })
  }, [])
  if (!status || status.state === 'off') return null
  const text =
    status.state === 'loading'
      ? t('browser.adBlock.loading')
      : status.state === 'failed'
        ? t('browser.adBlock.failed', { message: status.message })
        : t('settings.browser.adBlock.ready')
  return (
    <span className="settings-tool" data-found={status.state === 'on'}>
      {text}
    </span>
  )
}

function ExtensionSettings() {
  useLocale()
  const [extensions, setExtensions] = useState<BrowserExtension[] | null>(null)
  const [storeInput, setStoreInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)

  useEffect(() => {
    void window.stemma.browser.extensions.list().then(setExtensions)
    return window.stemma.browser.extensions.onChange(setExtensions)
  }, [])

  const install = async (run: () => Promise<BrowserExtension | null>): Promise<void> => {
    setBusy(true)
    setMessage(null)
    try {
      const added = await run()
      if (added) {
        setMessage({ error: false, text: t('settings.browser.extensions.added', { name: added.name }) })
        setStoreInput('')
      }
    } catch (error) {
      setMessage({ error: true, text: describeError(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Group title={t('settings.browser.extensions')} hint={t('settings.browser.extensions.hint')}>
      <Setting label={t('settings.browser.extensions.store')} hint={t('settings.browser.extensions.store.hint')} stacked>
        <form
          className="settings-inline"
          onSubmit={(event) => {
            event.preventDefault()
            if (storeInput.trim()) void install(() => window.stemma.browser.extensions.installFromStore(storeInput))
          }}
        >
          <input
            type="text"
            className="settings-text"
            aria-label={t('settings.browser.extensions.store')}
            placeholder="https://chromewebstore.google.com/detail/…"
            value={storeInput}
            spellCheck={false}
            onChange={(event) => setStoreInput(event.target.value)}
          />
          <button type="submit" className="settings-button" disabled={busy || !storeInput.trim()}>
            {t('settings.browser.extensions.install')}
          </button>
          <button
            type="button"
            className="settings-button"
            onClick={() => openBrowserTab('https://chromewebstore.google.com/')}
          >
            {t('settings.browser.extensions.openStore')}
          </button>
        </form>
      </Setting>
      <Setting label={t('settings.browser.extensions.disk')} hint={t('settings.browser.extensions.disk.hint')}>
        <button
          type="button"
          className="settings-button"
          disabled={busy}
          onClick={() => void install(() => window.stemma.browser.extensions.installFromDisk('folder'))}
        >
          {t('settings.browser.extensions.folder')}
        </button>
        <button
          type="button"
          className="settings-button"
          disabled={busy}
          onClick={() => void install(() => window.stemma.browser.extensions.installFromDisk('file'))}
        >
          {t('settings.browser.extensions.file')}
        </button>
      </Setting>
      {message && (
        <p className="settings-message" role={message.error ? 'alert' : 'status'} data-error={message.error}>
          {message.text}
        </p>
      )}
      <div className="settings-extensions" aria-label={t('settings.browser.extensions.installed')}>
        {extensions === null ? null : extensions.length === 0 ? (
          <p className="settings-hint settings-extensions-empty">{t('settings.browser.extensions.none')}</p>
        ) : (
          extensions.map((extension) => (
            <div key={extension.id} className="settings-extension" data-extension={extension.id}>
              <div className="settings-label">
                <span>
                  {extension.name} <span className="settings-hint">{extension.version}</span>
                </span>
                <span className="settings-hint">
                  {extension.source === 'store'
                    ? t('settings.browser.extensions.fromStore')
                    : t('settings.browser.extensions.fromDisk')}
                  {extension.description ? ` · ${extension.description}` : ''}
                </span>
              </div>
              <div className="settings-control">
                {extension.optionsUrl && (
                  <button
                    type="button"
                    className="settings-button"
                    onClick={() => openBrowserTab(extension.optionsUrl ?? undefined)}
                  >
                    {t('settings.browser.extensions.options')}
                  </button>
                )}
                <button
                  type="button"
                  className="settings-button"
                  aria-label={t('settings.browser.extensions.removeNamed', { name: extension.name })}
                  onClick={() => {
                    void window.stemma.browser.extensions
                      .remove(extension.id)
                      .then(() => window.stemma.browser.extensions.list())
                      .then(setExtensions)
                  }}
                >
                  {t('settings.browser.extensions.remove')}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </Group>
  )
}
