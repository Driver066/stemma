import { forwardRef, useDeferredValue, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { pick } from '../../../shared/formulas/model'
import type { Formula, FormulaForm, VectorNotation } from '../../../shared/formulas/model'
import { searchFormulas } from '../../../shared/formulas/search'
import { editDocument } from '../editor/registry'
import { formText, insertFormula, insertLatex } from '../formulas/insert'
import { FormulaCalculator } from './FormulaCalculator'
import { Tex } from './Tex'
import { PACKS, useLibrary } from '../formulas/library'
import { t, useLocale } from '../i18n'
import { useSettings } from '../settings'

/**
 * The formula library in the sidebar: search by name, alias, pinyin
 * initials or the formula itself, look at a formula's forms and symbols,
 * and put it into the note being edited.
 */

export interface FormulaPanelHandle {
  focusSearch(): void
}

interface FormulaPanelProps {
  /** The file being edited, where formulas go. */
  activePath: string | null
  onOpenFile(path: string, line: number): void
}

/** How many results are shown at once; typing more narrows them. */
const MAX_RESULTS = 80

const ALL = 'all'
const OWN = 'own'

function isNote(path: string): boolean {
  return /\.(md|markdown)$/i.test(path)
}

export const FormulaPanel = forwardRef<FormulaPanelHandle, FormulaPanelProps>(function FormulaPanel(
  { activePath, onOpenFile },
  ref
) {
  const locale = useLocale()
  const { vectorNotation } = useSettings()
  const library = useLibrary()
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState(ALL)
  const [selected, setSelected] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const deferredQuery = useDeferredValue(query)

  useImperativeHandle(ref, () => ({
    focusSearch() {
      searchRef.current?.focus()
      searchRef.current?.select()
    }
  }))

  const index = useMemo(
    () =>
      library.index.filter(({ formula }) => {
        if (scope === ALL) return true
        if (scope === OWN) return formula.source.kind === 'note'
        return formula.source.kind === 'builtin' && formula.source.pack === scope
      }),
    [library, scope]
  )
  const results = useMemo(() => searchFormulas(index, deferredQuery), [index, deferredQuery])
  const shown = results.slice(0, MAX_RESULTS)
  /** The results for what is typed now, which the list can be a moment behind. */
  const current = (): Formula[] =>
    deferredQuery === query ? shown : searchFormulas(index, query).slice(0, MAX_RESULTS)

  useEffect(() => {
    if (notice === null) return
    const timer = setTimeout(() => setNotice(null), 2500)
    return () => clearTimeout(timer)
  }, [notice])

  // Keep the selected result in view while moving with the keyboard.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const insert = (formula: Formula, form: FormulaForm = formula.forms[0]): void => {
    const notation: VectorNotation = vectorNotation
    const inserted =
      activePath !== null &&
      editDocument(activePath, (state) => insertFormula(state, formula, form, notation, isNote(activePath)))
    if (!inserted) {
      void navigator.clipboard.writeText(formText(form, notation))
      setNotice(t('formulas.copied'))
    }
  }

  /** Puts math worked out in the calculator into the note, or copies it. */
  const insertMath = (latex: string): void => {
    const inserted =
      activePath !== null && editDocument(activePath, (state) => insertLatex(state, latex, [], isNote(activePath)))
    if (!inserted) {
      void navigator.clipboard.writeText(latex)
      setNotice(t('formulas.copied'))
    }
  }

  const move = (step: 1 | -1): void => {
    const list = current()
    if (list.length === 0) return
    const at = list.findIndex((formula) => formula.id === selected)
    const next = at === -1 ? (step === 1 ? 0 : list.length - 1) : Math.min(list.length - 1, Math.max(0, at + step))
    setSelected(list[next].id)
  }

  const packName = (formula: Formula): string => {
    if (formula.source.kind === 'note') return formula.source.path.replace(/\.(md|markdown)$/i, '')
    const id = formula.source.pack
    const pack = PACKS.find((candidate) => candidate.id === id)
    return pack ? pick(pack.name, locale) : id
  }

  return (
    <section className="formula-panel" aria-label={t('formulas.title')}>
      <div className="formula-header">
        <span>{t('formulas.title')}</span>
      </div>
      <div className="formula-controls">
        <input
          ref={searchRef}
          type="search"
          className="formula-search"
          placeholder={t('formulas.search')}
          aria-label={t('formulas.search')}
          aria-controls="formula-results"
          value={query}
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value)
            setSelected(null)
          }}
          onKeyDown={(event) => {
            // Keys that pick a candidate in an input method are its own.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              move(event.key === 'ArrowDown' ? 1 : -1)
            } else if (event.key === 'Enter') {
              event.preventDefault()
              const list = current()
              const formula = list.find((candidate) => candidate.id === selected) ?? list[0]
              if (!formula) return
              if (event.shiftKey) setOpen(open === formula.id ? null : formula.id)
              else insert(formula)
            } else if (event.key === 'Escape' && query !== '') {
              event.preventDefault()
              setQuery('')
            }
          }}
        />
        <select
          className="formula-scope"
          aria-label={t('formulas.scope')}
          value={scope}
          onChange={(event) => setScope(event.target.value)}
        >
          <option value={ALL}>{t('formulas.scope.all')}</option>
          <option value={OWN}>{t('formulas.scope.own', { count: String(library.own.length) })}</option>
          {PACKS.map((pack) => (
            <option key={pack.id} value={pack.id}>
              {pick(pack.name, locale)}
            </option>
          ))}
        </select>
      </div>
      {notice && (
        <p className="formula-notice" role="status">
          {notice}
        </p>
      )}
      <ul id="formula-results" ref={listRef} className="formula-results" role="listbox" aria-label={t('formulas.results')}>
        {shown.map((formula) => {
          const name = pick(formula.name, locale)
          const other = pick(formula.name, locale.startsWith('zh') ? 'en' : 'zh')
          const expanded = open === formula.id
          return (
            <li
              key={formula.id}
              role="option"
              aria-selected={selected === formula.id}
              aria-expanded={expanded}
              className="formula-item"
              data-formula={formula.id}
              onClick={() => {
                setSelected(formula.id)
                setOpen(expanded ? null : formula.id)
              }}
              onDoubleClick={() => insert(formula)}
            >
              <div className="formula-item-head">
                <span className="formula-name">{name}</span>
                <button
                  type="button"
                  className="icon-button formula-insert"
                  title={t('formulas.insert')}
                  aria-label={`${t('formulas.insert')}: ${name}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    insert(formula)
                  }}
                >
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M13 3.5v4.5a1.5 1.5 0 0 1-1.5 1.5H4M6.5 6.5L3.5 9.5l3 3" />
                  </svg>
                </button>
              </div>
              <div className="formula-meta">
                {other !== name && <span>{other}</span>}
                <span>{packName(formula)}</span>
              </div>
              <div className="formula-preview">
                <Tex latex={formText(formula.forms[0], vectorNotation)} />
              </div>
              {expanded && (
                <FormulaDetails
                  formula={formula}
                  locale={locale}
                  notation={vectorNotation}
                  onInsert={(form) => insert(formula, form)}
                  onInsertLatex={insertMath}
                  onOpenFile={onOpenFile}
                />
              )}
            </li>
          )
        })}
        {shown.length === 0 && <li className="tree-note">{t('formulas.none')}</li>}
        {results.length > shown.length && (
          <li className="tree-note">{t('formulas.more', { count: String(results.length - shown.length) })}</li>
        )}
      </ul>
    </section>
  )
})

/** A constant's value, with a power of ten when it is very large or small. */
function Value({ value }: { value: number }) {
  const [mantissa, exponent] = value.toExponential(5).split('e')
  const digits = mantissa.replace(/\.?0+$/, '')
  const power = Number(exponent)
  return (
    <span className="formula-value">
      {' = '}
      {power >= -3 && power < 5 ? (
        String(Number(value.toPrecision(6)))
      ) : (
        <>
          {digits}×10<sup>{power}</sup>
        </>
      )}
    </span>
  )
}

function FormulaDetails(props: {
  formula: Formula
  locale: string
  notation: VectorNotation
  onInsert(form: FormulaForm): void
  onInsertLatex(latex: string): void
  onOpenFile(path: string, line: number): void
}) {
  const { formula, locale, notation } = props
  const [calculating, setCalculating] = useState(false)
  return (
    <div className="formula-details" onClick={(event) => event.stopPropagation()}>
      {formula.forms.length > 1 && <h4>{t('formulas.forms')}</h4>}
      <ul className="formula-forms">
        {formula.forms.map((form, index) => (
          <li key={index}>
            <button
              type="button"
              className="formula-form"
              title={t('formulas.insertForm')}
              aria-label={
                form.label ? `${t('formulas.insertForm')}: ${pick(form.label, locale)}` : t('formulas.insertForm')
              }
              onClick={() => props.onInsert(form)}
            >
              {form.label && <span className="formula-form-label">{pick(form.label, locale)}</span>}
              <Tex latex={formText(form, notation)} display />
            </button>
          </li>
        ))}
      </ul>
      {formula.symbols.length > 0 && (
        <>
          <h4>{t('formulas.symbols')}</h4>
          <table className="formula-symbols">
            <tbody>
              {formula.symbols.map((symbol) => (
                <tr key={symbol.latex}>
                  <td>
                    <Tex latex={formText({ latex: symbol.latex }, notation)} />
                  </td>
                  <td>
                    {pick(symbol.meaning, locale)}
                    {symbol.value !== undefined && <Value value={symbol.value} />}
                  </td>
                  <td className="formula-unit">{symbol.unit && symbol.unit !== '1' ? symbol.unit : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {formula.note && <p className="formula-note">{pick(formula.note, locale)}</p>}
      <button
        type="button"
        className="formula-calc-toggle"
        aria-expanded={calculating}
        onClick={() => setCalculating(!calculating)}
      >
        {t('formulas.calculate')}
      </button>
      {calculating && (
        <FormulaCalculator
          formula={formula}
          locale={locale}
          notation={notation}
          onInsert={props.onInsertLatex}
        />
      )}
      {formula.aliases.length > 0 && (
        <p className="formula-aliases">
          {t('formulas.aliases')}: {formula.aliases.join(', ')}
        </p>
      )}
      {formula.source.kind === 'note' && (
        <button
          type="button"
          className="formula-source"
          onClick={() => {
            const source = formula.source
            if (source.kind === 'note') props.onOpenFile(source.path, source.line)
          }}
        >
          {t('formulas.openNote')}
        </button>
      )}
    </div>
  )
}
