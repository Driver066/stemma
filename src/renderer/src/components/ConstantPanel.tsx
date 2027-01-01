import { showActions } from '../actions'
import { CornerDownLeft, SearchX } from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { pick } from '../../../shared/formulas/model'
import { CONSTANT_GROUPS, definitionLatex, plainNumber, valueLatex } from '../../../shared/constants/model'
import type { ConstantGroup, ConstantValue, PhysicalConstant } from '../../../shared/constants/model'
import { PHYSICAL_CONSTANTS } from '../../../shared/constants/table'
import { indexConstants, searchConstants } from '../../../shared/constants/search'
import { editDocument } from '../editor/registry'
import { contextAt } from '../editor/snippets/context'
import { Tex } from './Tex'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import type { MessageKey } from '../../../shared/i18n'

/**
 * The physical constants in the sidebar: find one by its name, the pinyin
 * initials of its Chinese name or its symbol, see its value, uncertainty
 * and unit, and put it into the file being edited.
 */

interface ConstantPanelProps {
  /** The file being edited, where constants go. */
  activePath: string | null
}

const INDEX = indexConstants(PHYSICAL_CONSTANTS)

/** How many significant figures go in, as chosen: all of them, or a number. */
const FIGURES_KEY = 'stemma.constants.figures'
const FIGURE_CHOICES = [3, 4, 5, 6] as const

function savedFigures(): number | null {
  const saved = Number(localStorage.getItem(FIGURES_KEY))
  return (FIGURE_CHOICES as readonly number[]).includes(saved) ? saved : null
}

const GROUP_LABELS: Record<ConstantGroup, MessageKey> = {
  universal: 'constants.group.universal',
  electromagnetic: 'constants.group.electromagnetic',
  atomic: 'constants.group.atomic',
  chemical: 'constants.group.chemical',
  conventional: 'constants.group.conventional',
  astronomy: 'constants.group.astronomy'
}

const SOURCE_LABELS: Record<PhysicalConstant['source'], MessageKey> = {
  codata: 'constants.source.codata',
  derived: 'constants.source.derived',
  conventional: 'constants.source.conventional',
  astronomy: 'constants.source.astronomy'
}

function isNote(path: string): boolean {
  return /\.(md|markdown)$/i.test(path)
}

function isTex(path: string): boolean {
  return /\.(tex|ltx|latex|sty|cls)$/i.test(path)
}

/** The value as it is shown: digits grouped as the source prints them, the uncertainty, the unit. */
function shownLatex(value: ConstantValue): string {
  const digits = value.digits.replace(/ /g, '\\,').replace('…', '\\ldots')
  const uncertainty = value.uncertainty ? `(${value.uncertainty})` : ''
  const number =
    value.exponent === 0 ? `${digits}${uncertainty}` : `${digits}${uncertainty} \\times 10^{${value.exponent}}`
  return value.unitLatex ? `${number}\\;${value.unitLatex}` : number
}

export function ConstantPanel({ activePath }: ConstantPanelProps) {
  const locale = useLocale()
  const [query, setQuery] = useState('')
  const [figures, setFigures] = useState<number | null>(savedFigures)
  const [selected, setSelected] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const deferredQuery = useDeferredValue(query)

  const results = useMemo(() => searchConstants(INDEX, deferredQuery), [deferredQuery])
  const current = (): PhysicalConstant[] => (deferredQuery === query ? results : searchConstants(INDEX, query))
  const searching = deferredQuery.trim() !== ''

  useEffect(() => {
    if (notice === null) return
    const timer = setTimeout(() => setNotice(null), 2500)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const chooseFigures = (value: number | null): void => {
    setFigures(value)
    if (value === null) localStorage.removeItem(FIGURES_KEY)
    else localStorage.setItem(FIGURES_KEY, String(value))
  }

  const copy = (text: string): void => {
    void navigator.clipboard.writeText(text)
    setNotice(t('constants.copied', { text }))
  }

  /**
   * Puts a constant into the file being edited. In the text of a note it
   * goes in as `$h = 6.626… \times 10^{-34}\,\mathrm{J\,s}$`, which "Work Out
   * Result" then takes as the value of h; in math, only the value and its
   * unit; in LaTeX, the value; in code, the number. With no file, the number
   * is copied.
   */
  const insert = (value: ConstantValue, how: 'auto' | 'value' = 'auto'): void => {
    if (activePath === null) {
      copy(plainNumber(value, figures))
      return
    }
    let inserted = false
    if (isNote(activePath) || isTex(activePath)) {
      inserted = editDocument(activePath, (state) => {
        const mode = contextAt(state, state.selection.main.from).mode
        const inMath = mode !== 'text'
        const latex =
          how === 'value' || inMath || isTex(activePath) ? valueLatex(value, figures) : definitionLatex(value, figures)
        const { from, to } = state.selection.main
        let text = latex
        // In a code block or inline code of a note, the number a program reads.
        if (isNote(activePath) && mode === 'code') text = plainNumber(value, figures)
        else if (isNote(activePath) && !inMath) {
          // Inline math of its own, apart from what is around it: `$a$$b$` would read as display
          // math, and a closing dollar right before a digit does not close.
          const before = state.sliceDoc(Math.max(0, from - 1), from)
          const after = state.sliceDoc(to, Math.min(state.doc.length, to + 1))
          const space = before !== '' && !/[\s([{（]/.test(before) ? ' ' : ''
          const trailing = /[\p{L}\p{N}$]/u.test(after) ? ' ' : ''
          text = `${space}$${latex}$${trailing}`
        }
        return {
          changes: { from, to, insert: text },
          selection: { anchor: from + text.length },
          scrollIntoView: true,
          userEvent: 'input.constant'
        }
      })
    } else {
      const number = plainNumber(value, figures)
      inserted = editDocument(activePath, (state) => {
        const { from, to } = state.selection.main
        return {
          changes: { from, to, insert: number },
          selection: { anchor: from + number.length },
          scrollIntoView: true,
          userEvent: 'input.constant'
        }
      })
    }
    if (!inserted) copy(plainNumber(value, figures))
  }

  const move = (step: 1 | -1): void => {
    const list = current()
    if (list.length === 0) return
    const at = list.findIndex((constant) => constant.id === selected)
    const next = at === -1 ? (step === 1 ? 0 : list.length - 1) : Math.min(list.length - 1, Math.max(0, at + step))
    setSelected(list[next].id)
  }

  const item = (constant: PhysicalConstant) => {
    const title = pick(constant.title, locale)
    const expanded = open === constant.id
    return (
      <li
        key={constant.id}
        role="option"
        aria-selected={selected === constant.id}
        aria-expanded={expanded}
        className="formula-item constant-item"
        data-constant={constant.id}
        onContextMenu={(event) => void showActions(event, [
          { label: t('constants.insert'), run: () => insert(constant) },
          { label: t('ctx.number'), run: () => copy(plainNumber(constant, figures)) },
          { label: t('ctx.quantity'), run: () => copy([plainNumber(constant, figures), constant.unit].filter(Boolean).join(' ')) }
        ])}
        onClick={() => {
          setSelected(constant.id)
          setOpen(expanded ? null : constant.id)
        }}
        onDoubleClick={() => insert(constant)}
      >
        <div className="formula-item-head">
          <span className="constant-symbol">
            <Tex latex={constant.latex} />
          </span>
          <span className="formula-name">{title}</span>
          {constant.exact && <span className="constant-exact">{t('constants.exact')}</span>}
          <button
            type="button"
            className="icon-button formula-insert"
            title={t('constants.insert')}
            aria-label={`${t('constants.insert')}: ${title}`}
            onClick={(event) => {
              event.stopPropagation()
              insert(constant)
            }}
          >
            <CornerDownLeft size={14} />
          </button>
        </div>
        <div className="formula-preview constant-value">
          <Tex latex={shownLatex(constant)} />
        </div>
        {expanded && (
          <ConstantDetails constant={constant} locale={locale} figures={figures} onInsert={insert} onCopy={copy} />
        )}
      </li>
    )
  }

  return (
    <section className="constant-panel" aria-label={t('constants.title')}>
      <PanelHeader title={t('constants.title')} help={t('constants.help')} />
      <div className="formula-controls">
        <input
          type="search"
          className="formula-search"
          placeholder={t('constants.search')}
          aria-label={t('constants.search')}
          aria-controls="constant-results"
          value={query}
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value)
            setSelected(null)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              move(event.key === 'ArrowDown' ? 1 : -1)
            } else if (event.key === 'Enter') {
              event.preventDefault()
              const list = current()
              const constant = list.find((candidate) => candidate.id === selected) ?? list[0]
              if (!constant) return
              if (event.shiftKey) setOpen(open === constant.id ? null : constant.id)
              else insert(constant)
            } else if (event.key === 'Escape' && query !== '') {
              event.preventDefault()
              setQuery('')
            }
          }}
        />
        <label className="constant-figures">
          <span>{t('constants.figures')}</span>
          <select
            className="formula-scope"
            value={figures === null ? 'all' : String(figures)}
            onChange={(event) => chooseFigures(event.target.value === 'all' ? null : Number(event.target.value))}
          >
            <option value="all">{t('constants.figures.all')}</option>
            {FIGURE_CHOICES.map((count) => (
              <option key={count} value={count}>
                {t('constants.figures.count', { count: String(count) })}
              </option>
            ))}
          </select>
        </label>
      </div>
      {notice && (
        <p className="formula-notice" role="status">
          {notice}
        </p>
      )}
      <ul
        id="constant-results"
        ref={listRef}
        className="formula-results"
        role="listbox"
        aria-label={t('constants.results')}
      >
        {searching
          ? results.map(item)
          : CONSTANT_GROUPS.map((group) => (
              <li key={group} role="presentation" className="constant-group">
                <h4>{t(GROUP_LABELS[group])}</h4>
                <ul role="presentation" className="formula-results">
                  {results.filter((constant) => constant.group === group).map(item)}
                </ul>
              </li>
            ))}
        {results.length === 0 && <li role="presentation"><PanelEmpty icon={SearchX}>{t('constants.none')}</PanelEmpty></li>}
      </ul>
      <p className="constant-footer">{t('constants.footer')}</p>
    </section>
  )
}

function ConstantDetails(props: {
  constant: PhysicalConstant
  locale: string
  figures: number | null
  onInsert(value: ConstantValue, how?: 'auto' | 'value'): void
  onCopy(text: string): void
}) {
  const { constant, locale, figures } = props
  const other = pick(constant.title, locale.startsWith('zh') ? 'en' : 'zh')
  const values: ConstantValue[] = [constant, ...(constant.alternatives ?? [])]
  return (
    <div className="formula-details" onClick={(event) => event.stopPropagation()}>
      <p className="formula-aliases">
        {other} · {t(SOURCE_LABELS[constant.source])}
      </p>
      <ul className="formula-forms">
        {values.map((value, index) => (
          <li key={index} className="constant-row" data-unit={value.unit}>
            <button
              type="button"
              className="formula-form"
              title={t('constants.insertThis')}
              aria-label={`${t('constants.insertThis')}: ${value.unit}`}
              onClick={() => props.onInsert(value)}
            >
              <Tex latex={definitionLatex(value, figures)} />
            </button>
            <div className="constant-actions">
              <button type="button" className="formula-calc-toggle" onClick={() => props.onInsert(value, 'value')}>
                {t('constants.insertValue')}
              </button>
              <button
                type="button"
                className="formula-calc-toggle"
                onClick={() => props.onCopy(plainNumber(value, figures))}
              >
                {t('constants.copyNumber')}
              </button>
            </div>
            {value.uncertainty && (
              <p className="formula-aliases">
                {t('constants.uncertainty')} <Tex latex={relativeUncertaintyLatex(value)} />
              </p>
            )}
          </li>
        ))}
      </ul>
      {constant.note && <p className="formula-note">{pick(constant.note, locale)}</p>}
      <p className="formula-aliases">
        {t('constants.names')}: {[constant.name, ...constant.aliases].join(', ')}
      </p>
    </div>
  )
}

/** The standard uncertainty over the value, to two figures: 3.1 × 10⁻¹⁰ for 9.109 383 7139(28) × 10⁻³¹. */
function relativeUncertaintyLatex(value: ConstantValue): string {
  const digits = value.digits.replace(/[\s…]/g, '')
  const decimals = digits.includes('.') ? digits.split('.')[1].length : 0
  const relative = Math.abs(Number(value.uncertainty) / 10 ** decimals / Number(digits))
  const [mantissa, power] = relative.toExponential(1).split('e')
  return `${mantissa} \\times 10^{${Number(power)}}`
}
