import { useEffect, useRef, useState } from 'react'
import appIcon from '../../../../build/icon.png'
import { t, useLocale } from '../i18n'
import './about.css'

declare const __STEMMA_BUILD__: { version: string; commit: string | null; dirty: boolean }

const repository = 'https://github.com/Driver066/stemma'

export function AboutDialog({ onClose }: { onClose(): void }) {
  useLocale()
  const ref = useRef<HTMLDialogElement>(null)
  const [result, setResult] = useState<'about.copied' | 'about.copyFailed' | null>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  const { version, commit, dirty } = __STEMMA_BUILD__
  const platform = window.stemma.platform === 'darwin' ? 'macOS' : window.stemma.platform === 'win32' ? 'Windows' : 'Linux'
  const changes = dirty ? ' (' + t('about.dirty') + ')' : ''
  const followLink = (event: React.MouseEvent<HTMLAnchorElement>): void => {
    event.preventDefault()
    window.open(event.currentTarget.href, '_blank', 'noopener,noreferrer')
    onClose()
  }
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(`Stemma ${version} · ${platform} · ${commit ?? t('about.unknown')}${changes}`)
      setResult('about.copied')
    } catch {
      setResult('about.copyFailed')
    }
  }

  return (
    <dialog className="about-dialog" ref={ref} aria-label={t('menu.about', { name: 'Stemma' })} onCancel={onClose}>
      <img src={appIcon} width="56" height="56" alt="" />
      <h2>Stemma <span>{version}</span></h2>
      <div>
        {t('about.commit')}{' '}
        {commit ? (
          <a href={`${repository}/commit/${commit}`} onClick={followLink}>
            <code>{commit.slice(0, 8)}</code>
          </a>
        ) : t('about.unknown')}
        {changes}
      </div>
      <p>Copyright © 2026 Xiaocheng Zhu<br />{t('about.license')}<br />
        <a href={repository} onClick={followLink}>GitHub</a>
      </p>
      <footer>
        <span role="status">{result && t(result)}</span>
        <button type="button" className="dialog-button" onClick={onClose}>{t('about.close')}</button>
        <button type="button" className="dialog-button" data-primary="true" onClick={copy}>{t('about.copy')}</button>
      </footer>
    </dialog>
  )
}
