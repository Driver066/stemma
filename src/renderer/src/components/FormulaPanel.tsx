import { forwardRef, useDeferredValue, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { pick } from '../../../shared/formulas/model'
import type { Formula, FormulaForm, VectorNotation } from '../../../shared/formulas/model'
import { applyNotation } from '../../../shared/formulas/latex'
import { searchFormulas } from '../../../shared/formulas/search'
import { editDocument } from '../editor/registry'
import { formText, insertFormula, insertLatex, insertStatement } from '../formulas/insert'
import { contextAt } from '../editor/snippets/context'
import { FormulaCalculator } from './FormulaCalculator'
import { Tex } from './Tex'
import { PACKS, useLibrary } from '../formulas/library'
import { t, useLocale } from '../i18n'
import { getSettings, useSettings } from '../settings'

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

const isMac = /Mac/.test(navigator.platform)

/** Whether Cmd (Ctrl on Windows and Linux), which shows previews of links, is held. */
const modifierHeld = (event: { metaKey: boolean; ctrlKey: boolean }): boolean => (isMac ? event.metaKey : event.ctrlKey)

/** How long the mouse rests on a formula before its preview shows, as for links. */
const PEEK_DELAY = { hover: 450, key: 60 }
/** How long a preview stays after the mouse leaves, so that it can move into it. */
const PEEK_HIDE_DELAY = 200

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
  const peek = usePeek()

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
      activePath !== null && isNote(activePath) && editDocument(activePath, (state) => insertStatement(state, kind, name, statement, vectorNotation))
    if (!inserted) {
      void navigator.clipboard.writeText([`> [!${kind}] ${name}`, ...statement.split('\n').map((line) => `> ${line}`)].join('\n'))
      setNotice(t('formulas.copied'))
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
          editDocument(activePath, (state) => {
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
      editDocument(activePath, (state) => insertFormula(state, formula, form, vectorNotation, isNote(activePath)))
    if (!inserted) {
      void navigator.clipboard.writeText(formText(form, vectorNotation))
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
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M13 3.5v4.5a1.5 1.5 0 0 1-1.5 1.5H4M6.5 6.5L3.5 9.5l3 3" />
                  </svg>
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
        {shown.length === 0 && <li className="tree-note">{t('formulas.none')}</li>}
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
 * When a formula's preview shows: as links' previews do, the mouse resting
 * on it with Cmd (Ctrl) held, or on its own, as the link preview setting says.
 */
function usePeek(): {
  shown: { id: string; anchor: HTMLElement } | null
  hover(event: ReactMouseEvent<HTMLElement>, id: string): void
  leave(): void
  keep(): void
  hide(): void
} {
  const [shown, setShown] = useState<{ id: string; anchor: HTMLElement } | null>(null)
  const hovered = useRef<{ id: string; anchor: HTMLElement } | null>(null)
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shownRef = useRef(shown)
  shownRef.current = shown

  const clear = (timer: typeof showTimer): void => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }
  const show = (): void => {
    clear(showTimer)
    clear(hideTimer)
    if (hovered.current?.anchor.isConnected) setShown({ ...hovered.current })
  }

  useEffect(() => {
    // Pressing the key while the mouse rests on a formula shows its preview.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        clear(showTimer)
        setShown(null)
        return
      }
      if (event.key !== (isMac ? 'Meta' : 'Control') || getSettings().linkPreview !== 'modifier') return
      if (hovered.current && shownRef.current?.id !== hovered.current.id) show()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      clear(showTimer)
      clear(hideTimer)
    }
  }, [])

  return {
    shown,
    hover(event, id) {
      const anchor = event.currentTarget
      clear(hideTimer)
      if (hovered.current?.id !== id) {
        clear(showTimer)
        hovered.current = { id, anchor }
        if (shownRef.current && shownRef.current.id !== id) setShown(null)
      }
      if (shownRef.current?.id === id) return
      const mode = getSettings().linkPreview
      if (mode === 'off' || (mode === 'modifier' && !modifierHeld(event))) return
      if (showTimer.current === null) showTimer.current = setTimeout(show, mode === 'modifier' ? PEEK_DELAY.key : PEEK_DELAY.hover)
    },
    leave() {
      hovered.current = null
      clear(showTimer)
      if (hideTimer.current === null) {
        hideTimer.current = setTimeout(() => {
          hideTimer.current = null
          setShown(null)
        }, PEEK_HIDE_DELAY)
      }
    },
    keep() {
      clear(hideTimer)
    },
    hide() {
      clear(showTimer)
      clear(hideTimer)
      setShown(null)
    }
  }
}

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
  formula: Formula
  locale: string
  notation: VectorNotation
  onInsert(form: FormulaForm): void
  onInsertStatement(): void
  onInsertLatex(latex: string): void
  onOpenFile(path: string, line: number): void
}) {
  const { formula, locale, notation } = props
  const [calculating, setCalculating] = useState(false)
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
