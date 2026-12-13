import { completionStatus, pickedCompletion, startCompletion } from '@codemirror/autocomplete'
import type { Completion, CompletionContext } from '@codemirror/autocomplete'
import type { EditorState, Text } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import katex from '../katex'
import { t } from '../i18n'
import { activeMacros, macrosVersion } from '../../../shared/mathMacros'
import type { MathMacro } from '../../../shared/mathMacros'
import { mathItems } from './noteMath'
import { noteCell } from './notePath'

/**
 * What the list of math commands adds to the editor's own: each command
 * typeset beside its name, the user's own commands from the settings, and
 * the symbols with subscripts the note already uses, so that `v_` offers
 * `v_{0}` and `\om` offers `\omega_{n}`.
 */

// -------------------------------------------------------------- Typeset beside the name

/** The LaTeX to typeset beside a suggestion, when it has one. */
const samples = new WeakMap<Completion, string>()

/** Gives a suggestion the LaTeX that shows what it writes, as `\frac{a}{b}` for `\frac`. */
export function withSample<T extends Completion>(option: T, latex: string | null): T {
  if (latex) samples.set(option, latex)
  return option
}

/** Commands that typeset nothing to look at alone, or only with what follows them. */
const NO_SAMPLE = new Set(
  `left right middle big Big bigg Bigg bigl bigr Bigl Bigr biggl biggr Biggl Biggr begin end limits nolimits
  displaystyle textstyle scriptstyle scriptscriptstyle color textcolor label tag phantom hphantom vphantom
  quad qquad enspace thinspace medspace thickspace negthinspace negmedspace negthickspace space nobreakspace
  newline cr hline hdashline text textbf textit textrm textsf texttt textnormal operatorname over atop choose
  brace brack substack allowbreak nobreak relax def gdef let newcommand renewcommand raisebox kern mkern
  hskip mskip hspace vspace htmlClass htmlId htmlStyle htmlData href url includegraphics ce pu verb
  boldsymbol bm char mathchoice not nonumber notag`.split(/\s+/)
)

/** Commands whose argument is best shown as a capital, as `\mathbb{R}`. */
const LETTER_STYLES = new Set('mathbb mathcal mathfrak mathscr mathbf mathrm mathit mathsf mathtt Bbb'.split(' '))

/** The sample for the command `name`, given the template the editor inserts for it, if any. */
export function commandSample(name: string, template: string | null): string | null {
  if (NO_SAMPLE.has(name)) return null
  if (!template) return '\\' + name
  const fields = (template.match(/\$\d/g) ?? []).length - 1
  if (fields === 2) return /binom/.test(name) ? `\\${name}{n}{k}` : `\\${name}{a}{b}`
  if (fields === 1) return LETTER_STYLES.has(name) ? `\\${name}{R}` : /arrow/.test(name) ? `\\${name}{f}` : `\\${name}{x}`
  return null
}

/** Typeset samples, by their LaTeX; null for those KaTeX could not typeset. */
const typeset = new Map<string, HTMLElement | null>()
let typesetVersion = -1

function typesetSample(latex: string): HTMLElement | null {
  if (typesetVersion !== macrosVersion()) {
    typeset.clear()
    typesetVersion = macrosVersion()
  }
  if (!typeset.has(latex)) {
    let node: HTMLElement | null = null
    try {
      const html = katex.renderToString(latex, { throwOnError: true, strict: 'ignore', trust: false, output: 'html' })
      node = document.createElement('span')
      node.innerHTML = html
    } catch {
      node = null
    }
    typeset.set(latex, node)
  }
  const node = typeset.get(latex)
  return node ? (node.cloneNode(true) as HTMLElement) : null
}

/** The column of the list that shows each math suggestion typeset, after its name. */
export const mathSampleColumn = {
  position: 70,
  render(option: Completion): Node | null {
    const latex = samples.get(option)
    if (!latex) return null
    const node = typesetSample(latex)
    if (!node) return null
    node.className = 'cm-completionMath'
    node.setAttribute('aria-hidden', 'true')
    return node
  }
}

// -------------------------------------------------------------- The user's own commands

let builtFor = -1
let macroOptions: Completion[] = []

/** The template that a command with `params` arguments inserts, with a field for each. */
function macroTemplate(macro: MathMacro): string | null {
  if (macro.params === 0) return null
  let template = macro.name
  for (let field = 0; field < macro.params; field++) template += `{$${field}}`
  return template + `$${macro.params}`
}

/** The user's own commands, as suggestions; `applyTemplate` inserts one with arguments. */
export function userMacroOptions(applyTemplate: (template: string) => Completion['apply']): Completion[] {
  if (builtFor !== macrosVersion()) {
    builtFor = macrosVersion()
    macroOptions = activeMacros().map((macro) => {
      const template = macroTemplate(macro)
      const args = 'abcdefghi'.slice(0, macro.params)
      const sample = macro.name + [...args].map((letter) => `{${letter}}`).join('')
      return withSample(
        {
          label: macro.name,
          type: template ? 'function' : 'keyword',
          detail: t('completion.yourCommand'),
          boost: 3,
          apply: template ? applyTemplate(template) : undefined
        },
        sample
      )
    })
  }
  return macroOptions
}

// -------------------------------------------------------------- Symbols the note uses

/** A symbol with a subscript, as `v_0`, `v_{max}` or `\omega_n`. */
const SUBSCRIPTED = /(\\[A-Za-z]+|(?<![A-Za-z0-9\\])[A-Za-z])_(\{[A-Za-z0-9,]{1,16}\}|[A-Za-z0-9])/g

interface Used {
  /** The symbol, with its subscript always in braces, as `v_{0}`. */
  label: string
  /** Where each use is in the note. */
  at: { from: number; to: number }[]
}

const usedByDoc = new WeakMap<Text, Map<string, Used>>()

/** Commands that take their subscript as a limit, not as part of a name. */
const LIMITS = new Set('sum prod int iint iiint oint lim limsup liminf max min sup inf bigcup bigcap coprod bigoplus bigotimes'.split(' '))

function usedSymbols(state: EditorState): Map<string, Used> {
  const known = usedByDoc.get(state.doc)
  if (known) return known
  const found = new Map<string, Used>()
  for (const item of mathItems(state)) {
    for (const match of item.latex.matchAll(SUBSCRIPTED)) {
      const [whole, head, sub] = match
      if (head.startsWith('\\') && LIMITS.has(head.slice(1))) continue
      const label = `${head}_${sub.startsWith('{') ? sub : `{${sub}}`}`
      const from = item.from + (match.index ?? 0)
      const used = found.get(label) ?? { label, at: [] }
      used.at.push({ from, to: from + whole.length })
      found.set(label, used)
    }
  }
  usedByDoc.set(state.doc, found)
  return found
}

/**
 * Suggestions for the symbols with subscripts the note uses that start as
 * `head` does, leaving out the one being typed at `pos`.
 */
export function usedSymbolOptions(state: EditorState, pos: number, head: string): Completion[] {
  const options: Completion[] = []
  // In a table cell's editor: the symbols of the whole note, at the cell's place in it.
  const cell = state.facet(noteCell)
  if (cell) {
    state = cell.main.state
    pos += cell.start()
  }
  for (const used of usedSymbols(state).values()) {
    if (!used.label.startsWith(head)) continue
    const elsewhere = used.at.filter((at) => pos < at.from || pos > at.to).length
    if (elsewhere === 0) continue
    options.push(
      withSample(
        { label: used.label, type: 'variable', detail: t('completion.inThisNote'), boost: elsewhere > 1 ? 2 : 1, apply: applySymbol },
        used.label
      )
    )
  }
  return options
}

/**
 * Writes a symbol over what is typed, and over the closing brace after the
 * cursor that a snippet put there when `_` was typed.
 */
function applySymbol(view: EditorView, completion: Completion, from: number, to: number): void {
  const typed = view.state.sliceDoc(from, to)
  const open = (typed.match(/\{/g) ?? []).length - (typed.match(/\}/g) ?? []).length
  const end = open > 0 && view.state.sliceDoc(to, to + 1) === '}' ? to + 1 : to
  view.dispatch({
    changes: { from, to: end, insert: completion.label },
    selection: { anchor: from + completion.label.length },
    annotations: pickedCompletion.of(completion),
    userEvent: 'input.complete'
  })
}

/** A symbol and the start of its subscript before the cursor, as `v_{m` or `\omega_`. */
const SUBSCRIPT_BEFORE = /(?:\\[A-Za-z]+|(?<![A-Za-z0-9\\])[A-Za-z])_(?:\{[A-Za-z0-9,]*|[A-Za-z0-9])?$/

/** The symbol with a subscript being typed in math, with where it starts and its head, or null. */
export function subscriptBefore(context: CompletionContext): { from: number; head: string } | null {
  const line = context.state.doc.lineAt(context.pos)
  const before = line.text.slice(Math.max(0, context.pos - line.from - 40), context.pos - line.from)
  const match = SUBSCRIPT_BEFORE.exec(before)
  if (!match) return null
  const head = match[0].slice(0, match[0].indexOf('_') + 1)
  return { from: context.pos - match[0].length, head }
}

/** What may be typed on while a list of symbols stays the right one. */
export const SUBSCRIPT_VALID = /^(?:\\[A-Za-z]+|[A-Za-z])_(?:\{[A-Za-z0-9,]*\}?|[A-Za-z0-9])?$/

/**
 * Opens the list when a snippet has just turned a typed `_` into `_{}`. The
 * editor opens it as letters are typed, but a snippet's own change comes
 * after the letter and closes what the letter began.
 */
export const listAfterSubscript = EditorView.updateListener.of((update) => {
  if (!update.docChanged || !update.transactions.some((tr) => tr.isUserEvent('input'))) return
  const { main } = update.state.selection
  if (!main.empty || update.state.sliceDoc(main.head - 2, main.head + 1) !== '_{}') return
  if (completionStatus(update.state) !== null) return
  setTimeout(() => {
    if (update.view.state.selection.main.head === main.head && completionStatus(update.view.state) === null) startCompletion(update.view)
  })
})
