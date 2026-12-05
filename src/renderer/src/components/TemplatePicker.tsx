import { useEffect, useMemo, useRef, useState } from 'react'
import { describeError } from '../errors'
import { notices } from '../fileOps'
import { t, useLocale } from '../i18n'
import { applyTemplate, currentTemplateSettings, templateChoices } from '../templates'
import type { TemplateChoice } from '../templates'
import { FileIcon } from './FileIcon'

interface TemplatePickerProps {
  /** The note the template goes into. */
  path: string
  onClose(): void
}

/**
 * The box that lists templates, as Obsidian's "Insert template" does: the
 * notes in the templates folder, then the ones that come with the app.
 */
export function TemplatePicker({ path, onClose }: TemplatePickerProps) {
  useLocale()
  const [choices, setChoices] = useState<TemplateChoice[] | null>(null)
  const [folder, setFolder] = useState('')
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let current = true
    void Promise.all([currentTemplateSettings(), window.stemma.fs.files().catch(() => [] as string[])]).then(
      ([settings, files]) => {
        if (!current) return
        setFolder(settings.folder)
        setChoices(templateChoices(files, settings.folder))
      }
    )
    return () => {
      current = false
    }
  }, [])

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (choices ?? []).filter((choice) => needle === '' || choice.name.toLowerCase().includes(needle))
  }, [choices, query])

  useEffect(() => setActive(0), [query])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, shown])

  const choose = (choice: TemplateChoice | undefined): void => {
    if (!choice) return
    onClose()
    void applyTemplate(path, choice).catch((error: unknown) => notices.publish(describeError(error)))
  }

  const firstBuiltIn = shown.findIndex((choice) => choice.path === null)
  const ownCount = (choices ?? []).filter((choice) => choice.path !== null).length

  return (
    <div className="quick-open-layer" onMouseDown={onClose}>
      <div
        className="quick-open template-picker"
        role="dialog"
        aria-label={t('templates.title')}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <input
          className="quick-open-input"
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="template-results"
          aria-activedescendant={shown.length > 0 ? `template-${active}` : undefined}
          aria-label={t('templates.title')}
          placeholder={t('templates.placeholder')}
          spellCheck={false}
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Escape') {
              event.preventDefault()
              onClose()
            } else if (event.key === 'ArrowDown') {
              event.preventDefault()
              setActive((index) => Math.min(index + 1, shown.length - 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActive((index) => Math.max(index - 1, 0))
            } else if (event.key === 'Enter') {
              event.preventDefault()
              choose(shown[active])
            }
          }}
        />
        <div className="quick-open-results" id="template-results" role="listbox" ref={listRef}>
          {shown.map((choice, index) => (
            <div key={choice.path ?? `built-in:${choice.name}`}>
              {index === 0 && choice.path !== null && (
                <div className="quick-open-heading">{t('templates.folder', { folder })}</div>
              )}
              {index === firstBuiltIn && <div className="quick-open-heading">{t('templates.builtIn')}</div>}
              <div
                id={`template-${index}`}
                className="quick-open-item"
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => {
                  event.preventDefault()
                  choose(choice)
                }}
                onMouseMove={() => setActive(index)}
              >
                <FileIcon name={`${choice.name}.md`} />
                <span className="quick-open-name">{choice.name}</span>
                {choice.path !== null && <span className="quick-open-detail">{choice.path}</span>}
              </div>
            </div>
          ))}
          {choices !== null && shown.length === 0 && <div className="quick-open-empty">{t('quickOpen.noResults')}</div>}
          {choices !== null && ownCount === 0 && query.trim() === '' && (
            <div className="quick-open-empty">{folder ? t('templates.none', { folder }) : t('templates.noFolder')}</div>
          )}
        </div>
      </div>
    </div>
  )
}
