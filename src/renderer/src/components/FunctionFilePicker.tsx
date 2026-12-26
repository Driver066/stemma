import { SearchX, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { rankFiles } from '../../../shared/fileSearch'
import { functionSourceOf } from '../../../shared/functions'
import { baseName, parentDir } from '../../../shared/paths'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { t } from '../i18n'
import { fileListChanges, workspaceFiles } from '../links/fileIndex'
import { FileIcon } from './FileIcon'

/** Pick a code file by name or path without navigating away from the editor. */
export function FunctionFilePicker({ onPick, onCancel }: { onPick(path: string): void; onCancel(): void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const files = useSyncExternalStore(fileListChanges.subscribe, workspaceFiles)
  const code = useMemo(() => files.filter((path) => functionSourceOf(path) !== null), [files])
  const shown = useMemo(() => rankFiles(code, query, 200), [code, query])
  const selected = Math.min(index, shown.length - 1)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, shown])
  return (
    <section className="function-panel" aria-label={t('functions.title')}>
      <PanelHeader title={t('functions.pickFile')} help={t('functions.help')}>
        <button type="button" className="outline-pin" aria-label={t('dialog.cancel')} onClick={onCancel}>
          <X size={14} />
        </button>
      </PanelHeader>
      <div className="formula-controls">
        <input
          className="formula-search"
          role="combobox"
          aria-label={t('functions.pickFile')}
          placeholder={t('functions.pickFile')}
          aria-expanded="true"
          aria-controls="function-files"
          aria-activedescendant={selected >= 0 ? `function-file-${selected}` : undefined}
          autoFocus
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setIndex(0)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Escape') onCancel()
            else if (event.key === 'ArrowDown' && selected >= 0) setIndex(Math.min(selected + 1, shown.length - 1))
            else if (event.key === 'ArrowUp') setIndex(Math.max(selected - 1, 0))
            else if (event.key === 'Enter' && selected >= 0) onPick(shown[selected])
            else return
            event.preventDefault()
          }}
        />
      </div>
      <div id="function-files" role="listbox" ref={list}>
        {shown.map((path, at) => (
          <div
            key={path}
            id={`function-file-${at}`}
            className="quick-open-item"
            role="option"
            aria-selected={selected === at}
            title={path}
            onClick={() => onPick(path)}
            onMouseMove={() => setIndex(at)}
          >
            <FileIcon name={baseName(path)} />
            <span className="quick-open-name">{baseName(path)}</span>
            <span className="quick-open-detail">{parentDir(path)}</span>
          </div>
        ))}
        {shown.length === 0 && <PanelEmpty icon={SearchX}>{t('quickOpen.noResults')}</PanelEmpty>}
      </div>
    </section>
  )
}
