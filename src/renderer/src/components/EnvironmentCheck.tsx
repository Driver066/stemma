import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { installGuide } from '../../../shared/environment'
import type { EnvironmentReport, EnvironmentStatus, GuideStep } from '../../../shared/environment'
import type { MessageKey } from '../../../shared/i18n'
import { t, useLocale } from '../i18n'

/** The id of the group, which Help > Check Environment… scrolls to. */
export const ENVIRONMENT_CHECK_ID = 'environment-check'

/**
 * Settings > General > Environment: whether the programs that features use
 * are on this computer, with how to install each one that is missing. The
 * check runs when the page opens and again on Check Again.
 */
export function EnvironmentCheck({ inGuide = false }: { inGuide?: boolean }) {
  useLocale()
  const [report, setReport] = useState<EnvironmentReport | null>(null)
  const [checking, setChecking] = useState(true)

  const check = useCallback(() => {
    setChecking(true)
    let current = true
    void window.stemma.checkEnvironment().then(
      (found) => {
        if (!current) return
        setReport(found)
        setChecking(false)
      },
      () => current && setChecking(false)
    )
    return () => {
      current = false
    }
  }, [])
  useEffect(() => check(), [check])

  const missing = report?.items.filter((item) => !item.found).length ?? 0
  const card = (
    <div className="settings-card env-check" aria-busy={checking}>
      <div className="env-check-summary">
        <span role="status">
          {checking
            ? t('envCheck.checking')
            : !report
              ? t('envCheck.failed')
              : missing === 0
                ? t('envCheck.allFound')
                : t('envCheck.someMissing', { count: String(missing) })}
        </span>
        <button type="button" className="settings-button" onClick={() => check()} disabled={checking}>
          <RefreshCw size={14} aria-hidden="true" />
          {t('envCheck.again')}
        </button>
      </div>
      {inGuide ? (
        // On the welcome page the list waits behind a click, so that the page stays short.
        report && (
          <details className="env-check-more">
            <summary>{t('envCheck.showItems')}</summary>
            {report.items.map((item) => (
              <EnvironmentRow key={item.id} item={item} report={report} />
            ))}
          </details>
        )
      ) : (
        report?.items.map((item) => <EnvironmentRow key={item.id} item={item} report={report} />)
      )}
    </div>
  )
  if (inGuide) return card
  return (
    <section className="settings-group" id={ENVIRONMENT_CHECK_ID}>
      <h3>{t('envCheck.title')}</h3>
      <p className="settings-hint settings-group-hint">{t('envCheck.hint')}</p>
      {card}
    </section>
  )
}

function EnvironmentRow({ item, report }: { item: EnvironmentStatus; report: EnvironmentReport }) {
  const name = t(`envCheck.item.${item.id}` as MessageKey)
  return (
    <div className="env-check-row" data-item={item.id} data-found={item.found}>
      <div className="env-check-head">
        <div className="settings-label">
          <span>{name}</span>
          <span className="settings-hint">{t(`envCheck.uses.${item.id}` as MessageKey)}</span>
        </div>
        <div className={item.installedPackages ? 'settings-control env-check-packages' : 'settings-control'}>
          {item.installedPackages?.map(({ name, version }) => (
            <span key={name} className="settings-tool" data-found="true" title={item.path ?? undefined}>
              {t('envCheck.foundVersion', { version: `${name} ${version}` })}
            </span>
          ))}
          {(!item.installedPackages || !item.found) && (
            <span className="settings-tool" data-found={item.found} title={item.path ?? undefined}>
              {item.versionError === undefined
                ? foundText(item)
                : t('settings.tool.versionFailed', { tool: t(`settings.texTool.${report.texTool}`) })}
            </span>
          )}
        </div>
      </div>
      {item.versionError !== undefined && (
        <>
          {item.missing.length > 0 && <span className="settings-tool" data-found="false">{foundText(item)}</span>}
          <VersionDetails output={item.versionError} />
        </>
      )}
      {!item.found && <InstallGuide item={item} report={report} />}
    </div>
  )
}

export function VersionDetails({ output }: { output: string }) {
  return (
    <details className="env-check-guide version-details">
      <summary>{t('settings.tool.versionDetails')}</summary>
      <pre>{output || t('settings.tool.noOutput')}</pre>
    </details>
  )
}

function foundText(item: EnvironmentStatus): string {
  if (item.found) {
    if (item.id === 'clangd') return t('envCheck.foundAt', { path: item.path ?? '' })
    if (!item.version) return t('envCheck.foundAt', { path: item.path ?? '' })
    return t('envCheck.foundVersion', { version: item.version })
  }
  return item.missing.length > 0 ? t('envCheck.missingParts', { parts: item.missing.join(', ') }) : t('envCheck.missing')
}

function InstallGuide({ item, report }: { item: EnvironmentStatus; report: EnvironmentReport }) {
  const steps = installGuide(item.id, report)
  if (steps.length === 0) return null
  return (
    <details className="env-check-guide">
      <summary>{t('envCheck.howToInstall')}</summary>
      <ol>
        {steps.map((step, index) => (
          <GuideItem key={index} step={step} python={report.python} />
        ))}
      </ol>
    </details>
  )
}

function GuideItem({ step, python }: { step: GuideStep; python: string | null }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <li>
      <span>{t(`envCheck.step.${step.text}` as MessageKey, { python: python ?? '' })}</span>
      {step.command !== undefined && (
        <span className="env-check-command">
          <code>{step.command}</code>
          <button
            type="button"
            className="env-check-copy"
            aria-label={t('envCheck.copy')}
            title={t('envCheck.copy')}
            onClick={() => {
              void navigator.clipboard.writeText(step.command ?? '')
              setCopied(true)
            }}
          >
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          </button>
        </span>
      )}
      {step.url !== undefined && (
        <button type="button" className="env-check-link" onClick={() => void window.stemma.browser.openExternal(step.url ?? '')}>
          {step.url}
          <ExternalLink size={12} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}
