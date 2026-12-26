import type { IDockviewPanelProps } from 'dockview-react'
import { ArrowUpRight, Search, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { elementBySymbol } from '../../../shared/chemistry/element'
import { VIEW_PANELS } from '../../../shared/panels'
import { mainKeys, showKeys } from '../../../shared/shortcuts'
import { ColorMode, Legend, PeriodicGrid } from '../chemistry/PeriodicGrid'
import { TableDetails } from '../chemistry/TableDetails'
import { nameOf, useTable, useTableKeys } from '../chemistry/tableContext'
import { PanelHeader } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import '../chemistry/periodic.css'

const common = ['H', 'C', 'N', 'O', 'Na', 'Fe', 'Cu'].map((symbol) => elementBySymbol(symbol)!)
const platform = window.stemma.platform
const chemistryDigit = String(VIEW_PANELS.indexOf('chemistry') + 1)
const searchKey = showKeys(mainKeys('sidebar-panel', platform), platform).replace('1–9', chemistryDigit)

function SearchBox({ full }: { full: boolean }) {
  const { state, dispatch, grid, search, actions } = useTable()
  const { matches, selected, query } = state
  const [expanded, setExpanded] = useState(false)
  const list = useId()
  const show = expanded && matches !== null && matches.length > 1

  useEffect(() => {
    if (full) search.current?.focus()
  }, [full, search])

  useEffect(() => {
    if (show) document.getElementById(`${list}-${selected.symbol}`)?.scrollIntoView({ block: 'nearest' })
  }, [show, list, selected])

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && show) {
      event.preventDefault()
      setExpanded(false)
    } else if (matches && matches.length > 1 && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      setExpanded(true)
      const next = matches.indexOf(selected) + (event.key === 'ArrowDown' ? 1 : -1)
      dispatch({ type: 'candidate', element: matches[(next + matches.length) % matches.length] })
    } else if (event.key === 'Enter' && matches?.length !== 0) {
      event.preventDefault()
      if (show) dispatch({ type: 'select', element: selected })
      setExpanded(false)
      if (full) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
      else actions.current?.querySelector('button')?.focus()
    }
  }

  return (
    <div className="chem-search-box">
      <Search size={16} aria-hidden="true" />
      <input
        ref={search}
        type="search"
        role="combobox"
        className="chem-search"
        placeholder={t('chem.search')}
        aria-label={t('chem.search')}
        aria-controls={show ? list : undefined}
        aria-expanded={show}
        aria-autocomplete="list"
        aria-activedescendant={show ? `${list}-${selected.symbol}` : undefined}
        value={query}
        maxLength={96}
        autoComplete="off"
        spellCheck={false}
        onFocus={() => setExpanded(true)}
        onBlur={() => setExpanded(false)}
        onChange={(event) => {
          setExpanded(true)
          dispatch({ type: 'search', query: event.target.value })
        }}
        onKeyDown={keyDown}
      />
      {query ? (
        <button type="button" tabIndex={-1} aria-label={t('chem.clear')} onClick={() => {
          dispatch({ type: 'search', query: '' })
          search.current?.focus()
        }}><X size={15} /></button>
      ) : <kbd>{searchKey}</kbd>}
      {show && (
        <div className="chem-choices" role="listbox" id={list} aria-label={t('chem.search')}>
          {matches.map((element) =>
            <div key={element.symbol} id={`${list}-${element.symbol}`} role="option" data-category={element.category}
              aria-selected={selected === element}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                dispatch({ type: 'select', element })
                setExpanded(false)
              }}>
              <b>{element.symbol}</b><span>{element.name.zh}</span><span>{element.name.en}</span><span>{element.number}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** The sidebar is the inspector while the full table is in front. */
export function ChemistryPanel({ onOpenTable }: { onOpenTable(): void }) {
  useLocale()
  const { state, dispatch, sideDetails } = useTable()
  const onKeyDown = useTableKeys()
  return (
    <section className="chemistry-panel" aria-label={t('chem.title')} onKeyDown={onKeyDown}>
      <PanelHeader title={t('chem.title')} help={t('chem.help') + '\n' + t('chem.trySearch')}>
        {!sideDetails && (
          <button type="button" className="chem-link" onClick={onOpenTable} title={t('chem.openTable')} aria-label={t('chem.openTable')}>
            <span>{t('chem.openTable')}</span><ArrowUpRight size={14} />
          </button>
        )}
      </PanelHeader>
      {!sideDetails && <>
        <SearchBox full={false} />
        {!state.query.trim() && (
          <div className="chem-common">
            <span>{t('chem.common')}</span>
            {common.map((element) => (
              <button type="button" key={element.symbol} data-category={element.category} aria-pressed={state.selected === element}
                title={nameOf(element)} onClick={() => dispatch({ type: 'select', element })}>{element.symbol}</button>
            ))}
          </div>
        )}
      </>}
      <TableDetails full={sideDetails} />
    </section>
  )
}

export function PeriodicTablePanel({ api }: IDockviewPanelProps) {
  useLocale()
  const { sideDetails, visible, setVisible } = useTable()
  const onKeyDown = useTableKeys()
  // An editor in a split can have focus while the periodic table is still visible.
  useLayoutEffect(() => {
    setVisible(api.isVisible)
    const subscription = api.onDidVisibilityChange(({ isVisible }) => setVisible(isVisible))
    return () => {
      subscription.dispose()
      setVisible(false)
    }
  }, [api, setVisible])
  if (!visible) return null
  return (
    <div className="periodic-page" onKeyDown={onKeyDown}>
      <div className="periodic-layout">
        <div className="periodic-main">
          <ColorMode />
          <Legend />
          <SearchBox full />
          <PeriodicGrid />
          <p className="periodic-help">{t('chem.keyboard', { keys: searchKey })}</p>
        </div>
        {!sideDetails && <aside className="periodic-inspector"><TableDetails full /></aside>}
      </div>
    </div>
  )
}
