import { CornerDownRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'
import { cellOf, ELEMENTS, ELEMENT_CATEGORIES, massText, shellCounts } from '../../../shared/chemistry/element'
import type { ChemicalElement } from '../../../shared/chemistry/element'
import { Tex } from '../components/Tex'
import { formulaOf, massLine } from '../editor/chemistry'
import { recordEvent } from '../exercises/facts'
import { t, useLocale } from '../i18n'
import { useDarkTheme } from '../theme'
import { currentElement, gridEntry, gridNeighbour } from './periodic'
import { categoryLabel, locationOf, nameOf, useTable } from './tableContext'

/** A schematic of the occupancy of each shell, not an orbital or a scale drawing. */
function Shells({ element }: { element: ChemicalElement }) {
  const shells = shellCounts(element)
  return (
    <svg className="periodic-atom" viewBox="0 0 210 210" aria-hidden="true">
      <circle cx="105" cy="105" r="16" fill="var(--accent)" />
      <text x="105" y="110" textAnchor="middle" fill="var(--on-accent)">{element.symbol}</text>
      {shells.map((count, i) => {
        const r = shells.length === 1 ? 66 : 25 + (74 * i) / (shells.length - 1)
        return (
          <g key={i}>
            <circle cx="105" cy="105" r={r} fill="none" stroke="var(--accent)" opacity=".4" strokeWidth="1.4" />
            {Array.from({ length: count }, (_, index) => {
              const a = (index / count + i * 0.076 - 0.25) * 2 * Math.PI
              return <circle key={index} cx={105 + Math.cos(a) * r} cy={105 + Math.sin(a) * r}
                r={shells.length > 5 ? 3.15 : 4.3} fill="var(--accent)" stroke="var(--surface)" />
            })}
          </g>
        )
      })}
    </svg>
  )
}

function Preview({ hover }: { hover: ChemicalElement | null }) {
  const { state } = useTable()
  const locale = useLocale()
  const current = currentElement(state)
  const element = hover ?? current
  if (!element) {
    return state.formula ? (
      <div className="periodic-preview periodic-formula">
        <Tex latex={`\\ce{${formulaOf(state.formula)}}`} />
        <span>{massLine(state.formula, true)} g/mol</span>
      </div>
    ) : <div className="periodic-preview">{t('chem.noMatch')}</div>
  }
  return (
    <div className="periodic-preview">
      <Shells element={element} />
      <div>
        {hover && hover !== current && <small>{t('chem.preview')} · {state.heat ? element.electronegativity ?? '—' : massText(element)}</small>}
        <strong>{nameOf(element)} <span>{locale === 'zh-CN' ? element.name.en : element.name.zh}</span></strong>
        <div>{locationOf(element)}</div>
        <span>{t('chem.shells')}</span> {shellCounts(element).join(' · ')}
      </div>
    </div>
  )
}

const groups = Array.from({ length: 18 }, (_, i) => i + 1)
const periods = groups.slice(0, 7)

function Guides({ element }: { element: ChemicalElement | null }) {
  return (
    <>
      <div className="periodic-corner"><span>{t('chem.group')}</span><span>{t('chem.period')}</span></div>
      {groups.map((group) =>
        <span key={group} className="periodic-axis" data-current={element?.group === group}
          style={{ gridColumn: group + 1, gridRow: 1 }}>{group}</span>
      )}
      {periods.map((period) =>
        <span key={period} className="periodic-axis" data-current={element?.period === period}
          style={{ gridColumn: 1, gridRow: period + 1 }}>{period}</span>
      )}
      <span className="periodic-gap" data-category="lanthanide" style={{ gridRow: 7 }}>57–71<CornerDownRight size={14} /></span>
      <span className="periodic-gap" data-category="actinide" style={{ gridRow: 8 }}>89–103<CornerDownRight size={14} /></span>
      <span className="periodic-series" style={{ gridRow: 10 }}>{categoryLabel('lanthanide')}</span>
      <span className="periodic-series" style={{ gridRow: 11 }}>{categoryLabel('actinide')}</span>
    </>
  )
}

const decimals = [2, 3].map((digits) => new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: digits }))
const weights = ELEMENTS.map((e) => e.standardWeight ? decimals[e.mass < 100 ? 1 : 0].format(e.mass) : massText(e))

/** Position on the Pauling scale. Switch the ink where the ramp crosses equal contrast with black and white. */
function heatColor(value: number, dark: boolean): CSSProperties {
  const fraction = (value - 0.7) / (3.98 - 0.7)
  return {
    '--chem-color': `color-mix(in srgb, var(--heat-end) ${fraction * 100}%, var(--heat-start))`,
    '--heat-ink': (dark ? fraction < 0.445 : fraction > 0.795) ? '#fff' : '#000'
  } as CSSProperties
}

export function PeriodicGrid() {
  const { state, dispatch, grid, actions } = useTable()
  const [hover, setHover] = useState<ChemicalElement | null>(null)
  const dark = useDarkTheme()
  const selected = currentElement(state)
  const entry = gridEntry(state)
  const { category, heat, formula, pinned, matches } = state

  // A keyboard search can change the selection under a stationary pointer.
  useEffect(() => setHover(null), [state])

  useEffect(() => {
    // Only pan the grid itself when a split is too narrow for all 18 groups.
    const frame = grid.current
    const button = frame?.querySelector<HTMLElement>('[tabindex="0"]')
    if (!frame || !button || frame.scrollWidth <= frame.clientWidth) return
    const left = button.offsetLeft
    if (left < frame.scrollLeft || left + button.offsetWidth > frame.scrollLeft + frame.clientWidth) {
      frame.scrollLeft = left - frame.clientWidth / 2
    }
  }, [entry, grid])

  function move(event: KeyboardEvent<HTMLButtonElement>, element: ChemicalElement) {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    if (event.key === 'Tab' && !event.shiftKey && actions.current) {
      // When the inspector lives in the sidebar its buttons are not next in DOM order.
      event.preventDefault()
      actions.current.querySelector('button')?.focus()
      return
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    setHover(null)
    const next = gridNeighbour(element, event.key)
    if (!next) return
    dispatch({ type: 'select', element: next })
    grid.current?.querySelector<HTMLButtonElement>(`[data-symbol="${next.symbol}"]`)?.focus()
  }

  return (
    <div className="periodic-grid-frame" ref={grid}>
      <div className="periodic-grid" role="group" data-heat={heat || undefined} aria-label={t('chem.periodicTable')}>
        <Guides element={hover ?? selected} />
        <Preview hover={hover} />
        {ELEMENTS.map((element) => {
          const { row, column } = cellOf(element)
          const { symbol, number, electronegativity: value } = element
          const member = formula?.atoms.has(symbol)
          const lit = formula ? member : category ? category === element.category : !matches?.length || matches.includes(element)
          const metric = heat ? value?.toFixed(2) ?? '—' : weights[number - 1]
          const label = heat ? t('chem.electronegativity') : t(element.standardWeight ? 'chem.mass' : 'chem.massNumber')
          return (
            <button
              key={symbol}
              type="button"
              className="periodic-cell"
              data-category={element.category}
              data-symbol={symbol}
              data-dim={(!lit && element !== pinned) || undefined}
              data-pinned={(element === pinned && element !== selected) || undefined}
              data-member={member || undefined}
              data-unknown={(heat && value === null) || undefined}
              tabIndex={entry === element ? 0 : -1}
              style={{ gridRow: row + 1, gridColumn: column + 1, ...(heat && value !== null && heatColor(value, dark)) }}
              aria-pressed={selected === element}
              aria-label={`${number} ${symbol} ${nameOf(element)}, ${categoryLabel(element.category)}, ${locationOf(element)}, ${label} ${heat ? metric : massText(element)}`}
              onPointerMove={(event) => {
                if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) setHover(element)
              }}
              onPointerLeave={() => setHover(null)}
              onClick={() => dispatch({ type: 'select', element })}
              onKeyDown={(event) => move(event, element)}
            >
              <span className="periodic-number">{number}<span>{element.name.zh}</span></span>
              <span className="periodic-symbol">{symbol}</span>
              <span className="periodic-mass">{metric}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function ColorMode() {
  const { state, dispatch } = useTable()
  return (
    <div className="periodic-mode">
      <button type="button" aria-pressed={!state.heat} onClick={() => dispatch({ type: 'heat', on: false })}>{t('chem.categories')}</button>
      <button type="button" aria-pressed={state.heat} onClick={() => {
        dispatch({ type: 'heat', on: true })
        recordEvent('chem:electronegativity')
      }}>{t('chem.electronegativity')}</button>
    </div>
  )
}

export function Legend() {
  const { state, dispatch } = useTable()
  if (state.heat) {
    return (
      <div className="periodic-legend">
        {t('chem.pauling')} 0.70 <span className="periodic-ramp" /> 3.98
        <span className="periodic-unknown" />{t('chem.unknown')}
      </div>
    )
  }
  return (
    <div className="periodic-legend">
      {ELEMENT_CATEGORIES.map((category) =>
        <button type="button" key={category} data-category={category}
          aria-pressed={state.category === category} onClick={() => dispatch({ type: 'category', category })}>
          {categoryLabel(category)}
        </button>
      )}
    </div>
  )
}
