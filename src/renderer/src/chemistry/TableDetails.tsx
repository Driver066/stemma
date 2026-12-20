import { ArrowLeftRight, ArrowUpRight, Pin, PinOff, Plus } from 'lucide-react'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { configurationLatex, elementBySymbol, groundLevelLatex, massText, shellCounts, valenceElectrons } from '../../../shared/chemistry/element'
import type { ChemicalElement } from '../../../shared/chemistry/element'
import { composition, hasEstimatedMass, massNumberText, molarMass } from '../../../shared/chemistry/formula'
import type { Species } from '../../../shared/chemistry/formula'
import { baseName } from '../../../shared/paths'
import { Tex } from '../components/Tex'
import { formulaOf, massLine } from '../editor/chemistry'
import { editDocument, focusedEditorAt, subscribeStatus } from '../editor/registry'
import { recordEvent } from '../exercises/facts'
import { openPath } from '../fileOps'
import { insertLatex } from '../formulas/insert'
import { t, useLocale } from '../i18n'
import { notices, toasts } from '../notifications'
import { currentElement } from './periodic'
import { categoryLabel, locationOf, nameOf, useTable } from './tableContext'
import { chemistryTarget } from './target'

interface Insertion {
  name: string
  label: string
  latex: string
}

/** The last active file remains the destination while the table is in front.
 * If its editor closes, fall back to copying and say so before the next click. */
function Insertions({ items, full }: { items: Insertion[]; full: boolean }) {
  const { actions, grid, state } = useTable()
  const path = chemistryTarget()
  const open = useSyncExternalStore(subscribeStatus, () => path !== null && !!focusedEditorAt(path))
  const file = path && open ? baseName(path) : null
  const destination = file && (state.formula
    ? t('chem.destination', { file })
    : t('chem.elementDestination', { symbol: state.selected.symbol, file }))

  function insert(latex: string) {
    if (path && open && editDocument(path, (state) => insertLatex(state, latex, [], /\.(md|markdown)$/i.test(path)))) {
      if (full) toasts.publish(t('chem.inserted', { file: baseName(path) }))
    } else {
      void navigator.clipboard.writeText(latex).then(
        () => toasts.publish(t('chem.copied')), () => notices.publish(t('calc.copyFailed'))
      )
    }
  }

  return (
    <div className="chem-write">
      <div ref={actions} className="chem-actions">
        {items.map(({ name, label, latex }, index) => (
          <button type="button" key={name} aria-label={open ? name : t('chem.copy', { label })}
            onClick={() => insert(latex)}
            onKeyDown={(event) => {
              if (full && index === 0 && event.key === 'Tab' && event.shiftKey) {
                event.preventDefault()
                grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
              }
            }}>
            {index === 0 && open && <Plus size={14} />}{label}
          </button>
        ))}
      </div>
      {path && open ? (
        full ? <button type="button" className="chem-destination" title={path} onClick={() => openPath(path)}>
          <span>{destination}</span><ArrowUpRight size={14} />
        </button> : <span>{destination}</span>
      ) : <span>{t('chem.copyLatex')}</span>}
    </div>
  )
}

function Badge({ element }: { element: ChemicalElement }) {
  return (
    <span className="element-symbol" data-category={element.category}>
      <span>{element.number}</span><strong>{element.symbol}</strong>
    </span>
  )
}

function configuration(e: ChemicalElement) {
  return <Tex latex={configurationLatex(e.configuration)} />
}

function term(e: ChemicalElement) {
  const level = groundLevelLatex(e.groundLevel)
  return level ? <Tex latex={level} /> : '—'
}

function oxidation(e: ChemicalElement) {
  return e.oxidationStates.map((n) => n > 0 ? `+${n}` : String(n).replace('-', '−')).join(', ') || '—'
}

function electronegativity(e: ChemicalElement) {
  return e.electronegativity?.toFixed(2) ?? '—'
}

function ElementFacts({ element: e }: { element: ChemicalElement }) {
  const locale = useLocale()
  const valence = valenceElectrons(e)
  return (
    <>
      <div className="element-head">
        <Badge element={e} />
        <div>
          <h3>{nameOf(e)} <small>{locale === 'zh-CN' ? e.name.en : e.name.zh}</small></h3>
          <span>{locationOf(e)}</span>
        </div>
      </div>
      <div className="element-stats">
        <div>{t(e.standardWeight ? 'chem.mass' : 'chem.massNumber')}<strong>{massText(e)}</strong></div>
        <div>{t('chem.electronegativity')}<strong>{electronegativity(e)}</strong></div>
      </div>
      <dl className="element-facts">
        <dt>{t('chem.category')}</dt><dd>{categoryLabel(e.category)}</dd>
        <dt>{t('chem.configuration')}</dt><dd>{configuration(e)}</dd>
        <dt>{t('chem.oxidationStates')}</dt><dd>{oxidation(e)}</dd>
        {valence !== null && <><dt>{t('chem.valence')}</dt><dd>{valence}</dd></>}
        <dt>{t('chem.groundLevel')}</dt><dd>{term(e)}</dd>
        <dt>{t('chem.shells')}</dt><dd>{shellCounts(e).join(' · ')}</dd>
      </dl>
    </>
  )
}

function Comparison({ pinned, selected }: { pinned: ChemicalElement; selected: ChemicalElement }) {
  const rows: [string, (e: ChemicalElement) => ReactNode][] = [
    [t('chem.shells'), (e) => shellCounts(e).join('·')],
    [t('chem.periodGroup'), (e) => `${e.period} / ${e.group ?? '—'}`],
    [t('chem.category'), (e) => categoryLabel(e.category)],
    [t('chem.mass'), massText],
    [t('chem.electronegativity'), electronegativity],
    [t('chem.configuration'), configuration],
    [t('chem.oxidationStates'), oxidation],
    [t('chem.groundLevel'), term]
  ]
  useEffect(() => recordEvent('chem:compare'), [])
  return (
    <table className="chem-comparison">
      <thead><tr>
        <th scope="col">{t('chem.property')}</th>
        <th scope="col"><Badge element={pinned} /><Pin size={12} /> {nameOf(pinned)}</th>
        <th scope="col"><Badge element={selected} />{nameOf(selected)}</th>
      </tr></thead>
      <tbody>
        {rows.map(([label, value]) => <tr key={label}>
          <th scope="row">{label}</th><td>{value(pinned)}</td><td>{value(selected)}</td>
        </tr>)}
      </tbody>
    </table>
  )
}

const suggestions = ['Cu', 'Fe', 'Co', 'Ni'].map((symbol) => elementBySymbol(symbol)!)

function ElementDetails({ element, full }: { element: ChemicalElement; full: boolean }) {
  const { state: { pinned }, dispatch } = useTable()
  const pin = useRef<HTMLButtonElement>(null)
  const compare = pinned && pinned !== element
  const mass = `${element.standardWeight ? '' : '\\approx '}${element.mass}\\,\\mathrm{g/mol}`
  return (
    <div className="element-details">
      <h2>{t(compare ? 'chem.comparison' : 'chem.details')}</h2>
      <div className="chem-properties">
        {pinned && compare ? <Comparison pinned={pinned} selected={element} /> : <ElementFacts element={element} />}
        {(!element.standardWeight || (pinned && !pinned.standardWeight)) && <p className="chem-hint">{t('chem.estimated')}</p>}
      </div>
      <Insertions full={full} items={[
        { label: t('chem.symbol'), name: t('chem.insertSymbol'), latex: `\\ce{${element.symbol}}` },
        { label: t('chem.molarMass'), name: t('chem.insertMolarMass'), latex: mass },
        { label: t('chem.configuration'), name: t('chem.insertConfiguration'), latex: configurationLatex(element.configuration) }
      ]} />
      <button ref={pin} type="button" className="chem-pin" aria-pressed={!!pinned} onClick={() => dispatch({ type: 'pin' })}>
        {pinned ? <PinOff size={14} /> : <Pin size={14} />}{t(pinned ? 'chem.unpin' : 'chem.pin')}
      </button>
      {pinned === element && (
        <div className="chem-suggestions">
          {t('chem.pickSecond', { symbol: pinned.symbol })}
          <div>
            {suggestions.filter((e) => e !== pinned).slice(0, 3).map((e) => (
              <button type="button" key={e.symbol} onClick={() => {
                dispatch({ type: 'select', element: e })
                pin.current?.focus()
              }}>{e.symbol} {nameOf(e)}</button>
            ))}
          </div>
        </div>
      )}
      {compare && <button type="button" className="chem-link" onClick={() => dispatch({ type: 'swap' })}>
        <ArrowLeftRight size={14} />{t('chem.swap', { symbol: element.symbol })}
      </button>}
    </div>
  )
}

function MolarMassCard({ species, full }: { species: Species; full: boolean }) {
  const { state: { part }, dispatch } = useTable()
  const formula = `\\ce{${formulaOf(species)}}`
  const estimated = hasEstimatedMass(species.atoms)
  const mass = massNumberText(molarMass(species.atoms))
  const latex = `M(${formula}) ${estimated ? '\\approx' : '='} ${mass}\\,\\mathrm{g/mol}`
  return (
    <div className="molar-mass">
      <h2>{t('chem.composition')}</h2>
      <div className="molar-mass-head">
        <Tex latex={formula} />
        <strong>{massLine(species, true)} g/mol</strong>
      </div>
      <table className="molar-mass-parts">
        <thead><tr>
          <th scope="col">{t('chem.element')}</th>
          <th scope="col">{t('chem.atomsCount')}</th>
          <th scope="col">{t('chem.fraction')}</th>
        </tr></thead>
        <tbody>
          {composition(species.atoms).map(({ symbol, count, fraction }) => {
            const element = elementBySymbol(symbol)!
            const percent = `${(fraction * 100).toFixed(2)}%`
            return (
              <tr key={symbol} data-current={part === element}>
                <th scope="row">
                  <button type="button" data-category={element.category} aria-pressed={part === element}
                    onClick={() => dispatch({ type: 'select', element })}>
                    <b>{symbol}</b>{nameOf(element)}
                  </button>
                </th>
                <td>{count}</td>
                <td>{percent}<span className="chem-share"><span style={{ width: percent }} /></span></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {estimated && <p className="chem-hint">{t('chem.estimated')}</p>}
      <Insertions full={full} items={[
        { label: t('chem.formula'), name: t('chem.insertFormula'), latex: formula },
        { label: t('chem.molarMass'), name: t('chem.insertMolarMass'), latex }
      ]} />
      {part ? (
        <div className="chem-part">
          <ElementFacts element={part} />
          <button type="button" className="chem-link" onClick={() => dispatch({ type: 'select', element: part, standalone: true })}>
            {t('chem.only', { name: nameOf(part) })}<ArrowUpRight size={14} />
          </button>
        </div>
      ) : <p className="chem-hint">{t('chem.inspectPart')}</p>}
    </div>
  )
}

export function TableDetails({ full }: { full: boolean }) {
  const { state, dispatch, search } = useTable()
  const element = currentElement(state)
  return (
    <div className="chem-details">
      <span className="chem-announcement" aria-live="polite" aria-atomic="true">
        {state.formula && `${formulaOf(state.formula)} ${massLine(state.formula, true)} g/mol `}
        {element && `${nameOf(element)} ${element.symbol}, ${locationOf(element)}`}
      </span>
      {state.formula ? <MolarMassCard species={state.formula} full={full} />
        : element ? <ElementDetails element={element} full={full} />
        : <div className="chem-empty" role="status">
            <strong>{t('chem.noMatch')}</strong>
            <p>{t('chem.trySearch')}</p>
            <button type="button" className="chem-link" onClick={() => {
              dispatch({ type: 'search', query: '' })
              search.current?.focus()
            }}>{t('chem.clear')}</button>
          </div>}
    </div>
  )
}
