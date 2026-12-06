import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  cellOf,
  configurationLatex,
  ELEMENTS,
  elementBySymbol,
  groundLevelLatex,
  massText,
  valenceElectrons
} from '../../../shared/chemistry/element'
import type { ChemicalElement, ElementCategory } from '../../../shared/chemistry/element'
import { composition, hasEstimatedMass, massNumberText, molarMass, parseSpecies } from '../../../shared/chemistry/formula'
import type { Species } from '../../../shared/chemistry/formula'
import { searchElements } from '../../../shared/chemistry/search'
import type { MessageKey } from '../../../shared/i18n'
import { chemistryTarget } from '../chemistry/target'
import { editDocument } from '../editor/registry'
import { insertLatex } from '../formulas/insert'
import { t, useLocale } from '../i18n'
import { Tex } from './Tex'

/**
 * Chemistry in the sidebar, and the periodic table in a tab of its own:
 * look up an element or the molar mass of a formula, and put either into
 * the note being edited.
 */

function isNote(path: string): boolean {
  return /\.(md|markdown)$/i.test(path)
}

/** Puts math into the note in front, or copies it when there is none. Says which. */
function useInsert(activePath: string | null): { insert(latex: string): void; notice: string | null } {
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (notice === null) return
    const timer = setTimeout(() => setNotice(null), 2500)
    return () => clearTimeout(timer)
  }, [notice])
  return {
    notice,
    insert(latex: string) {
      const path = activePath ?? chemistryTarget()
      const inserted = path !== null && editDocument(path, (state) => insertLatex(state, latex, [], isNote(path)))
      if (!inserted) {
        void navigator.clipboard.writeText(latex)
        setNotice(t('chem.copied'))
      }
    }
  }
}

function categoryLabel(category: ElementCategory): string {
  return t(`chem.category.${category}` as MessageKey)
}

function signedState(state: number): string {
  return state > 0 ? `+${state}` : state < 0 ? `−${-state}` : '0'
}

/** The table of the elements, each a button that selects it. */
export function PeriodicGrid(props: {
  selected: number | null
  /** The elements that match a search; null when nothing is searched for. */
  matches: ReadonlySet<number> | null
  onSelect(element: ChemicalElement): void
}) {
  const locale = useLocale()
  return (
    <div className="periodic-grid-frame">
      <div className="periodic-grid" role="grid" aria-label={t('chem.periodicTable')}>
        {ELEMENTS.map((element) => {
          const { row, column } = cellOf(element)
          const name = locale === 'zh-CN' ? element.name.zh : element.name.en
          return (
            <button
              key={element.number}
              type="button"
              className="periodic-cell"
              data-category={element.category}
              data-symbol={element.symbol}
              aria-pressed={props.selected === element.number}
              data-dim={props.matches !== null && !props.matches.has(element.number) ? true : undefined}
              style={{ gridRow: row, gridColumn: column }}
              title={`${element.number} ${element.symbol} ${name} ${massText(element)}`}
              aria-label={`${element.number} ${element.symbol} ${name}`}
              onClick={() => props.onSelect(element)}
            >
              <span className="periodic-number">{element.number}</span>
              <span className="periodic-symbol">{element.symbol}</span>
              <span className="periodic-mass">{element.standardWeight ? element.mass.toFixed(2) : `[${element.mass}]`}</span>
            </button>
          )
        })}
        <span className="periodic-gap" data-category="lanthanide" style={{ gridRow: 6, gridColumn: 3 }} aria-hidden="true" />
        <span className="periodic-gap" data-category="actinide" style={{ gridRow: 7, gridColumn: 3 }} aria-hidden="true" />
      </div>
    </div>
  )
}

/** All that is known of one element, with ways to put it into the note. */
export function ElementDetails(props: { element: ChemicalElement; onInsert(latex: string): void }) {
  const locale = useLocale()
  const { element } = props
  const primary = locale === 'zh-CN' ? element.name.zh : element.name.en
  const secondary = locale === 'zh-CN' ? element.name.en : element.name.zh
  const level = groundLevelLatex(element.groundLevel)
  const valence = valenceElectrons(element)
  const massLatex = `${element.mass}\\,\\mathrm{g/mol}`
  const rows: [string, ReactNode][] = [
    [t('chem.mass'), `${massText(element)} g/mol${element.standardWeight ? '' : ` (${t('chem.massNumber')})`}`],
    [t('chem.electronegativity'), element.electronegativity ?? '—'],
    [t('chem.configuration'), <Tex key="c" latex={configurationLatex(element.configuration)} />],
    [t('chem.groundLevel'), level ? <Tex key="l" latex={level} /> : '—'],
    [t('chem.oxidationStates'), element.oxidationStates.length ? element.oxidationStates.map(signedState).join(', ') : '—'],
    ...(valence !== null ? [[t('chem.valence'), valence] as [string, ReactNode]] : []),
    [
      t('chem.place'),
      t(element.group === null ? 'chem.placeF' : 'chem.placeGroup', {
        period: String(element.period),
        group: String(element.group ?? ''),
        block: element.block
      })
    ],
    [t('chem.category'), categoryLabel(element.category)]
  ]
  return (
    <div className="element-details" data-category={element.category}>
      <div className="element-head">
        <span className="element-symbol">{element.symbol}</span>
        <span className="element-names">
          <span className="element-number">{element.number}</span>
          <strong>{primary}</strong>
          <span>{secondary}</span>
        </span>
      </div>
      <table className="element-facts">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="chem-actions">
        <button type="button" onClick={() => props.onInsert(`\\ce{${element.symbol}}`)}>
          {t('chem.insertSymbol')}
        </button>
        <button type="button" onClick={() => props.onInsert(massLatex)}>
          {t('chem.insertMass')}
        </button>
        <button type="button" onClick={() => props.onInsert(configurationLatex(element.configuration))}>
          {t('chem.insertConfiguration')}
        </button>
      </div>
    </div>
  )
}

/** The molar mass of a formula, and each element's share of it. */
export function MolarMassCard(props: { species: Species; onInsert(latex: string): void }) {
  const { species } = props
  const formula = species.text.slice(species.coefficientTo - species.from).trim()
  const mass = massNumberText(molarMass(species.atoms))
  const estimated = hasEstimatedMass(species.atoms)
  return (
    <div className="molar-mass">
      <div className="molar-mass-head">
        <Tex latex={`\\ce{${formula}}`} />
        <span className="molar-mass-value">
          M = {estimated ? '≈ ' : ''}
          {mass} g/mol
        </span>
      </div>
      <table className="element-facts molar-mass-parts">
        <tbody>
          {composition(species.atoms).map((part) => (
            <tr key={part.symbol}>
              <th scope="row">{part.symbol}</th>
              <td>× {part.count}</td>
              <td>{(part.fraction * 100).toFixed(2)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="chem-actions">
        <button type="button" onClick={() => props.onInsert(`M(\\ce{${formula}}) = ${mass}\\,\\mathrm{g/mol}`)}>
          {t('chem.insertMolarMass')}
        </button>
        <button type="button" onClick={() => props.onInsert(`\\ce{${formula}}`)}>
          {t('chem.insertFormula')}
        </button>
      </div>
    </div>
  )
}

/** A formula typed in the search box, when it is one: more than one atom, or a count. */
function formulaOf(query: string): Species | null {
  const text = query.trim()
  if (text === '' || elementBySymbol(text) || /^\d+$/.test(text)) return null
  const species = parseSpecies(text)
  return species && !species.electron && !species.isotope && species.atoms.size > 0 ? species : null
}

function useChemistrySearch(): {
  query: string
  setQuery(query: string): void
  matches: ReadonlySet<number> | null
  found: ChemicalElement[]
  formula: Species | null
} {
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const formula = useMemo(() => formulaOf(deferred), [deferred])
  const found = useMemo(() => (deferred.trim() === '' || formula ? [] : searchElements(deferred)), [deferred, formula])
  const matches = useMemo(() => (deferred.trim() === '' || formula ? null : new Set(found.map((element) => element.number))), [deferred, formula, found])
  return { query, setQuery, matches, found, formula }
}

function SearchBox(props: { query: string; onChange(query: string): void; onEnter(): void }) {
  return (
    <input
      type="search"
      className="formula-search chem-search"
      placeholder={t('chem.search')}
      aria-label={t('chem.search')}
      value={props.query}
      spellCheck={false}
      onChange={(event) => props.onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') props.onEnter()
      }}
    />
  )
}

/** The chemistry view of the sidebar. */
export function ChemistryPanel(props: { activePath: string | null; onOpenTable(): void }) {
  const { query, setQuery, matches, found, formula } = useChemistrySearch()
  const [selected, setSelected] = useState<number>(1)
  const { insert, notice } = useInsert(props.activePath)
  // The best match is shown as soon as something matches.
  useEffect(() => {
    if (found.length > 0) setSelected(found[0].number)
  }, [found])
  const element = ELEMENTS[selected - 1]
  return (
    <section className="chemistry-panel" aria-label={t('chem.title')}>
      <div className="formula-header chem-header">
        <span>{t('chem.title')}</span>
        <button type="button" className="chem-open-table" onClick={props.onOpenTable}>
          {t('chem.openTable')}
        </button>
      </div>
      <div className="formula-controls">
        <SearchBox query={query} onChange={setQuery} onEnter={() => found[0] && setSelected(found[0].number)} />
      </div>
      {notice && <p className="formula-notice">{notice}</p>}
      {formula ? (
        <MolarMassCard species={formula} onInsert={insert} />
      ) : (
        <>
          <PeriodicGrid selected={selected} matches={matches} onSelect={(each) => setSelected(each.number)} />
          {element && <ElementDetails element={element} onInsert={insert} />}
        </>
      )}
      {!formula && query.trim() !== '' && found.length === 0 && <p className="chem-empty">{t('chem.noMatch')}</p>}
    </section>
  )
}

/** The periodic table in a tab of its own. */
export function PeriodicTablePanel() {
  const { query, setQuery, matches, found, formula } = useChemistrySearch()
  const [selected, setSelected] = useState<number>(1)
  const { insert, notice } = useInsert(null)
  useEffect(() => {
    if (found.length > 0) setSelected(found[0].number)
  }, [found])
  const element = ELEMENTS[selected - 1]
  return (
    <div className="periodic-page">
      <div className="periodic-page-main">
        <div className="periodic-page-bar">
          <SearchBox query={query} onChange={setQuery} onEnter={() => found[0] && setSelected(found[0].number)} />
          <ul className="periodic-legend">
            {(['alkali-metal', 'alkaline-earth-metal', 'transition-metal', 'post-transition-metal', 'metalloid', 'nonmetal', 'halogen', 'noble-gas', 'lanthanide', 'actinide'] as const).map((category) => (
              <li key={category} data-category={category}>
                {categoryLabel(category)}
              </li>
            ))}
          </ul>
        </div>
        <PeriodicGrid selected={selected} matches={matches} onSelect={(each) => setSelected(each.number)} />
      </div>
      <aside className="periodic-page-side">
        {notice && <p className="formula-notice">{notice}</p>}
        {formula ? <MolarMassCard species={formula} onInsert={insert} /> : element && <ElementDetails element={element} onInsert={insert} />}
      </aside>
    </div>
  )
}
