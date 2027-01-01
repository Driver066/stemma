import { Info, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type { ReactNode } from 'react'
import { recordEvent } from '../exercises/facts'
import { t, useLocale } from '../i18n'
import './panel.css'

interface PanelHeaderProps {
  title: string
  help: string
  className?: string
  detail?: ReactNode
  children?: ReactNode
}

/** The title and help stay together. A pinned name can shrink before the actions do. */
export function PanelHeader({ title, help, className = '', detail, children }: PanelHeaderProps) {
  useLocale()
  return (
    <div className={`panel-header ${className}`}>
      <span className="panel-title">{title}</span>
      <PanelHelp title={title} help={help} />
      <div className="panel-detail">{detail}</div>
      {children}
    </div>
  )
}

/** Reuse the panel's accessible popover for explanations within a section. */
export function PanelHelp({ title, help }: Pick<PanelHeaderProps, 'title' | 'help'>) {
  const id = useId()
  const label = t('panels.help', { name: title })
  return (
    <>
      <button
        type="button"
        className="icon-button panel-info"
        title={label}
        aria-label={label}
        aria-haspopup="dialog"
        popoverTarget={id}
      >
        <Info size={14} aria-hidden="true" />
      </button>
      <div
        id={id}
        className="panel-help"
        popover="auto"
        role="dialog"
        aria-label={label}
        onToggle={(event) => {
          if (event.newState !== 'open') return
          recordEvent('panels:help')
          event.currentTarget.querySelector('button')?.focus({ preventScroll: true })
        }}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <div className="panel-help-title">
          <strong>{label}</strong>
          <button type="button" className="icon-button" popoverTarget={id} popoverTargetAction="hide" aria-label={t('panels.closeHelp')}>
            <X size={14} />
          </button>
        </div>
        <p>{help}</p>
      </div>
    </>
  )
}

/** Keep the original to-do check for a clear list. Other states have their own icon. */
export function PanelEmpty({ icon: Icon, children, className = '' }: { icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <div className={`panel-empty ${className}`} role="status">
      {Icon ? <Icon size={38} strokeWidth={1} aria-hidden="true" /> : (
        <svg width="44" height="44" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="24" cy="24" r="17" />
          <path d="M16.5 24.5l5 5 10-11" />
        </svg>
      )}
      <span>{children}</span>
    </div>
  )
}
