import { showActions } from '../actions'
import { sendPlot } from '../drafts/send'
import { CornerDownLeft, SearchX } from 'lucide-react'
import { forwardRef, useDeferredValue, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { usePeek } from './usePeek'
import { createPortal } from 'react-dom'
import { pick } from '../../../shared/formulas/model'
import type { Formula, FormulaForm, VectorNotation } from '../../../shared/formulas/model'
import { applyNotation } from '../../../shared/formulas/latex'
import { searchFormulas } from '../../../shared/formulas/search'
import { editDocument, focusedEditorAt } from '../editor/registry'
import { formText, insertFormula, insertLatex, insertStatement } from '../formulas/insert'
import { contextAt } from '../editor/snippets/context'
import { FormulaCalculator } from './FormulaCalculator'
import { Tex } from './Tex'
import { PACKS, useLibrary } from '../formulas/library'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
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
  active: boolean
  /** The file being edited, where formulas go. */
  activePath: string | null
  onOpenFile(path: string, line: number): void
}

/** How many results are shown at once; typing more narrows them. */
const MAX_RESULTS = 80

const ALL = 'all'
const OWN = 'own'

function isNote(path: string): boolean {
  return /\.(md|markdown|ipynb)$/i.test(path)
}

/** Leave code, raw cells and rendered Markdown alone and use the usual clipboard fallback. */
function editTarget(path: string, change: Parameters<typeof editDocument>[1]): boolean {
  if (/\.ipynb$/i.test(path)) return focusedEditorAt(path)?.editMarkdownCell?.(change) ?? false
  return editDocument(path, change)
}

export const FormulaPanel = forwardRef<FormulaPanelHandle, FormulaPanelProps>(function FormulaPanel(
  { active, activePath, onOpenFile },
  ref
) {
  const locale = useLocale()
  const copied = t(activePath && /\.ipynb$/i.test(activePath) ? 'formulas.copiedForCell' : 'formulas.copied')
  const { vectorNotation } = useSettings()
  const library = useLibrary(active)
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState(ALL)
  const [selected, setSelected] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [calculator, setCalculator] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const deferredQuery = useDeferredValue(query)
  const peek = usePeek<string>()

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

  /** Puts a theorem or definition into the note as a callout of its kind, or copies it. */
  const insertStatementOf = (formula: Formula): void => {
    if (!formula.kind || !formula.statement) return
    const kind = formula.kind
    const statement = pick(formula.statement, locale)
    const name = pick(formula.name, locale)
    const inserted =
      activePath !== null && isNote(activePath) && editTarget(activePath, (state) => insertStatement(state, kind, name, statement, vectorNotation))
    if (!inserted) {
      void navigator.clipboard.writeText([`> [!${kind}] ${name}`, ...statement.split('\n').map((line) => `> ${line}`)].join('\n'))
      setNotice(copied)
    }
  }

  /**
   * Puts a formula into the note. A theorem or definition goes in as a
   * callout, unless the cursor is in math and it has a formula to put there.
   */
  const insert = (formula: Formula): void => {
    const form = formula.forms[0]
    if (formula.statement) {
      const inMath = (): boolean => {
        let math = false
        if (activePath !== null) {
          editTarget(activePath, (state) => {
            math = contextAt(state, state.selection.main.from).mode !== 'text'
            return null
          })
        }
        return math
      }
      if (!form || !inMath()) {
        insertStatementOf(formula)
        return
      }
    }
    if (form) insertForm(formula, form)
  }

  /** Puts one way of writing a formula or a theorem into the note as math. */
  const insertForm = (formula: Formula, form: FormulaForm): void => {
    const inserted =
      activePath !== null &&
      editTarget(activePath, (state) => insertFormula(state, formula, form, vectorNotation, isNote(activePath)))
    if (!inserted) {
      void navigator.clipboard.writeText(formText(form, vectorNotation))
      setNotice(copied)
    }
  }

  /** Puts math worked out in the calculator into the note, or copies it. */
  const insertMath = (latex: string): void => {
    const inserted =
      activePath !== null && editTarget(activePath, (state) => insertLatex(state, latex, [], isNote(activePath)))
    if (!inserted) {
      void navigator.clipboard.writeText(latex)
      setNotice(copied)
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
      <PanelHeader title={t('formulas.title')} help={t('formulas.help')} />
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
              onContextMenu={(event) => {
                if ((event.target as Element).closest('input, textarea, select')) return
                peek.hide()
                const latex = formula.forms[0] && formText(formula.forms[0], vectorNotation)
                void showActions(event, [
                  { label: t('formulas.insert'), run: () => insert(formula) },
                  latex ? { label: t('ctx.copyLatex'), run: () => navigator.clipboard.writeText(latex) } : null,
                  latex ? { label: t('formulas.calculate'), run: () => {
                    setSelected(formula.id)
                    setOpen(formula.id)
                    setCalculator(formula.id)
                  } } : null,
                  latex ? { label: t('ctx.plot'), run: () => sendPlot(latex) } : null
                ])
              }}
              onClick={() => {
                setSelected(formula.id)
                setOpen(expanded ? null : formula.id)
                peek.hide()
              }}
              onDoubleClick={() => insert(formula)}
              // An open formula shows all of itself already.
              onMouseMove={(event) => (expanded ? peek.leave() : peek.hover(event, formula.id))}
              onMouseLeave={peek.leave}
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
                  <CornerDownLeft size={14} />
                </button>
              </div>
              <div className="formula-meta">
                {formula.kind && <span className="formula-kind">{t(`callout.${formula.kind}`)}</span>}
                {other !== name && <span>{other}</span>}
                <span>{packName(formula)}</span>
              </div>
              <div className="formula-preview">
                {formula.forms[0] ? (
                  <Tex latex={formText(formula.forms[0], vectorNotation)} />
                ) : (
                  formula.statement && <StatementText className="formula-statement-short" text={pick(formula.statement, locale)} />
                )}
              </div>
              {expanded && (
                <FormulaDetails
                  calculating={calculator === formula.id}
                  setCalculating={(on) => setCalculator(on ? formula.id : null)}
                  formula={formula}
                  locale={locale}
                  notation={vectorNotation}
                  onInsert={(form) => insertForm(formula, form)}
                  onInsertStatement={() => insertStatementOf(formula)}
                  onInsertLatex={insertMath}
                  onOpenFile={onOpenFile}
                />
              )}
            </li>
          )
        })}
        {shown.length === 0 && <li role="presentation"><PanelEmpty icon={SearchX}>{t('formulas.none')}</PanelEmpty></li>}
        {results.length > shown.length && (
          <li className="tree-note">{t('formulas.more', { count: String(results.length - shown.length) })}</li>
        )}
      </ul>
      {peek.shown &&
        (() => {
          const formula = shown.find((candidate) => candidate.id === peek.shown?.id)
          return formula && open !== formula.id ? (
            <FormulaPeek
              formula={formula}
              anchor={peek.shown.anchor}
              locale={locale}
              notation={vectorNotation}
              packName={packName(formula)}
              onEnter={peek.keep}
              onLeave={peek.leave}
            />
          ) : null
        })()}
    </section>
  )
})

/**
 * The whole of a formula in a box beside the list, where the list's narrow
 * column cuts a long formula or statement short.
 */
function FormulaPeek(props: {
  formula: Formula
  anchor: HTMLElement
  locale: string
  notation: VectorNotation
  packName: string
  onEnter(): void
  onLeave(): void
}) {
  const { formula, anchor, locale, notation } = props
  const box = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null)

  // Beside the formula, on whichever side has room, and kept inside the window.
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const item = anchor.getBoundingClientRect()
    const { width, height } = element.getBoundingClientRect()
    const margin = 8
    const right = item.right + margin
    const left = right + width <= window.innerWidth - margin ? right : Math.max(margin, item.left - margin - width)
    const top = Math.max(margin, Math.min(item.top, window.innerHeight - margin - height))
    setPlace({ left, top })
  }, [anchor, formula])

  const name = pick(formula.name, locale)
  const other = pick(formula.name, locale.startsWith('zh') ? 'en' : 'zh')
  return createPortal(
    <div
      ref={box}
      className="formula-peek"
      role="tooltip"
      data-formula={formula.id}
      style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, visibility: 'hidden' }}
      onMouseEnter={props.onEnter}
      onMouseLeave={props.onLeave}
    >
      <div className="formula-peek-name">{name}</div>
      <div className="formula-meta">
        {formula.kind && <span className="formula-kind">{t(`callout.${formula.kind}`)}</span>}
        {other !== name && <span>{other}</span>}
        <span>{props.packName}</span>
      </div>
      {formula.statement && (
        <StatementText className="formula-statement" text={applyNotation(pick(formula.statement, locale), notation)} />
      )}
      {formula.forms.map((form, index) => (
        <div key={index} className="formula-peek-form">
          {form.label && <span className="formula-form-label">{pick(form.label, locale)}</span>}
          <Tex latex={formText(form, notation)} display />
        </div>
      ))}
      {formula.symbols.length > 0 && (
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
      )}
      {formula.note && <p className="formula-note">{pick(formula.note, locale)}</p>}
    </div>,
    document.body
  )
}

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
  calculating: boolean
  setCalculating(on: boolean): void
  formula: Formula
  locale: string
  notation: VectorNotation
  onInsert(form: FormulaForm): void
  onInsertStatement(): void
  onInsertLatex(latex: string): void
  onOpenFile(path: string, line: number): void
}) {
  const { formula, locale, notation } = props
  const { calculating, setCalculating } = props
  return (
    <div className="formula-details" onClick={(event) => event.stopPropagation()}>
      {formula.kind && formula.statement && (
        <>
          <StatementText className="formula-statement" text={applyNotation(pick(formula.statement, locale), notation)} />
          <button type="button" className="formula-calc-toggle" onClick={props.onInsertStatement}>
            {t('formulas.insertStatement', { kind: t(`callout.${formula.kind}`) })}
          </button>
        </>
      )}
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
      {formula.forms.length > 0 && (
        <button
          type="button"
          className="formula-calc-toggle"
          aria-expanded={calculating}
          onClick={() => setCalculating(!calculating)}
        >
          {t('formulas.calculate')}
        </button>
      )}
      {calculating && formula.forms.length > 0 && (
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

/** A theorem's or a definition's statement: its words, with `$math$` and `$$math$$` typeset. */
function StatementText({ text, className }: { text: string; className: string }) {
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g)
  return (
    <div className={className}>
      {parts.map((part, index) =>
        part.startsWith('$$') ? (
          <Tex key={index} latex={part.slice(2, -2).trim()} display />
        ) : part.startsWith('$') && part.length > 1 ? (
          <Tex key={index} latex={part.slice(1, -1)} />
        ) : (
          <span key={index}>{part.replace(/\*\*([^*]+)\*\*/g, '$1')}</span>
        )
      )}
    </div>
  )
}
