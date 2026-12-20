import { dismissMathHint } from '../mathHint'
import { recordKey } from '../../exercises/facts'
import { currentCompletions } from '@codemirror/autocomplete'
import { isolateHistory } from '@codemirror/commands'
import { EditorSelection, Prec } from '@codemirror/state'
import type { EditorState, Extension, TransactionSpec } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { contextAt, openCommands } from './context'
import type { EditContext } from './context'
import { docMath, formulaText } from './docMath'
import { CHEMISTRY_COMMANDS, DEFAULT_SNIPPETS } from './defaults'
import { LATEX_COMMANDS } from './latexCommands'
import {
  autoFraction,
  bracketsToEnlarge,
  closesPair,
  ENLARGE_TRIGGERS,
  inCells,
  inMatrix,
  leaveBracketBeforeStop,
  leaveCellBracket,
  leaveEnvironment,
  linePrefix,
  nextCell,
  nextRow,
  tabOut,
  trimSnippetEnd
} from './mathKeys'
import { compileSnippets, findSnippet, findVisualSnippet } from './snippet'
import type { Snippet } from './snippet'
import { atPlaceholder, dropStops, insertExpansion, leaveMirroredStop, moveStop, tabstopField, tabstopTheme } from './tabstops'
import { parseTemplate } from './template'
import type { Expansion } from './template'

/**
 * Snippets and the other typing aids for math in notes. What a key does is
 * worked out from the editor state alone, as a list of steps, so that it
 * can be tested without a window. A step is a function because a later step
 * builds on the state that the earlier ones leave.
 */
export type Step = (state: EditorState) => TransactionSpec

/** Which of the typing aids besides snippets are on, as the settings say. */
export interface MathAids {
  autoFraction: boolean
  autoEnlargeBrackets: boolean
  tabout: boolean
  matrixShortcuts: boolean
  removeSnippetWhitespace: boolean
}

export const ALL_AIDS: MathAids = {
  autoFraction: true,
  autoEnlargeBrackets: true,
  tabout: true,
  matrixShortcuts: true,
  removeSnippetWhitespace: true
}

/** How much text before the cursor a trigger may span. */
const LOOK_BEHIND = 250

/** Match decoded TeX, but replace the entire Python escape that each character came from. */
function triggerAt(state: EditorState, context: EditContext, pos: number) {
  const { math } = context
  // Some patterns include the opening dollar or the preceding newline as a word boundary.
  const start = math && (state.facet(docMath) || math.plot) ? math.from - 1 : 0
  if (math?.escapeBackslashes) {
    const from = Math.max(start, pos - 2 * LOOK_BEHIND - 1)
    const { text, position } = formulaText(state, { ...math, from, to: pos })
    return { before: text.slice(-LOOK_BEHIND), from: (length: number) => position(text.length - length) }
  }
  const before = state.sliceDoc(Math.max(start, pos - LOOK_BEHIND), pos)
  return { before, from: (length: number) => pos - length }
}

// A trigger such as 'sin' at the start of a plot line uses the preceding
// newline as a word boundary. Leave it untouched, including the protected
// line break of the scratchpad's hidden opening fence.
function fitTrigger(context: EditContext, from: number, template: string) {
  if (!context.math?.plot || from >= context.math.from) return { from, template }
  return { from: context.math.from, template: template.replace(/^\n/, '') }
}

const COMMANDS = new Set(LATEX_COMMANDS)

function isMath(context: EditContext): boolean {
  return context.mode === 'inline' || context.mode === 'block'
}

/** How far back from the cursor a formula is read for the commands the cursor is inside. */
const SCOPE_LIMIT = 4000

/** The formula from its start up to `pos`, or '' outside math. */
function scopeOf(state: EditorState, pos: number, context: EditContext): string {
  if (!context.math) return ''
  const source = state.sliceDoc(Math.max(context.math.from, pos - SCOPE_LIMIT), pos)
  return context.math.escapeBackslashes ? source.replaceAll('\\\\', '\\') : source
}

/** The cursor, if the selection is a single cursor. */
function cursorOf(state: EditorState): number | null {
  const { ranges, main } = state.selection
  return ranges.length === 1 && main.empty ? main.head : null
}

/** An expansion as its own step in the undo history. */
function expand(from: number, to: number, expansion: Expansion): Step {
  return (state) => ({
    ...insertExpansion(state, from, to, expansion),
    annotations: isolateHistory.of('full')
  })
}

/** A template with the line's quote marks or indentation put before each new line. */
function templateAt(state: EditorState, pos: number, template: string, visual = ''): Expansion {
  const prefix = template.includes('\n') ? linePrefix(state, pos) : ''
  return parseTemplate(prefix ? template.replaceAll('\n', '\n' + prefix) : template, visual)
}

/** A snippet's text as it goes in where the cursor is: without its last space in math inside a line, if asked. */
function shaped(template: string, context: EditContext, aids: MathAids, next: string): string | null {
  const quote = context.math?.pythonQuote
  if (quote) {
    // A raw literal cannot escape a delimiter without changing the TeX.
    if (context.math?.escapeBackslashes) {
      template = template.replaceAll('\\', '\\\\').replaceAll(quote[0], '\\' + quote[0])
      if (quote.length === 1) template = template.replaceAll('\n', '\\n')
    } else if (template.includes(quote) || (quote.length === 1 && template.includes('\n'))) {
      return null
    }
  }
  return aids.removeSnippetWhitespace && context.mode === 'inline' ? trimSnippetEnd(template, next) : template
}

/**
 * After an expansion that wrote a sum, an integral or a fraction: the
 * brackets of the formula around such a thing grow to fit. A step of its
 * own, so that Undo takes it back first.
 */
function enlargeAfter(written: string, context: EditContext, aids: MathAids): Step[] {
  if (!aids.autoEnlargeBrackets || !isMath(context)) return []
  if (!ENLARGE_TRIGGERS.some((name) => written.includes(name))) return []
  return [
    (state) => {
      const { math } = contextAt(state, state.selection.main.head, 'typing')
      if (!math) return {}
      const { text, position } = formulaText(state, math)
      const changes = bracketsToEnlarge(text).map((change) => ({
        insert: math.escapeBackslashes ? change.insert.replaceAll('\\', '\\\\') : change.insert,
        from: position(change.from),
        to: position(change.to)
      }))
      return changes.length > 0 ? { changes, annotations: isolateHistory.of('full') } : {}
    }
  ]
}

/** The plain insertion of a typed character. */
function insert(pos: number, text: string): Step {
  return () => ({
    changes: { from: pos, insert: text },
    selection: EditorSelection.cursor(pos + text.length),
    scrollIntoView: true,
    userEvent: 'input.type'
  })
}

/**
 * What typing `text` does, or null to let the editor handle it as usual.
 * An expansion is two steps, the typed character and then the replacement,
 * so that Undo brings back the trigger as it was typed.
 */
export function onType(
  state: EditorState,
  text: string,
  snippets: readonly Snippet[],
  aids: MathAids = ALL_AIDS
): Step[] | null {
  if (text.length !== 1 || state.readOnly) return null
  const { ranges, main } = state.selection
  if (ranges.length !== 1) return null
  const context = contextAt(state, main.from, 'typing')

  if ((state.facet(docMath) || context.math?.plot) && (!context.math || main.to > context.math.to)) return null

  if (!main.empty) {
    // A snippet that wraps the selection. The text of a stop is selected
    // for replacing, not for wrapping.
    if (atPlaceholder(state)) return null
    const template = findVisualSnippet(
      snippets,
      text,
      context.mode,
      { state, pos: main.from },
      scopeOf(state, main.from, context)
    )
    if (template === null) return null
    const visual = state.sliceDoc(main.from, main.to)
    const fitted = shaped(template, context, aids, state.sliceDoc(main.to, main.to + 1))
    if (fitted === null) return null
    // The exercises count wrapping a selection as the shortcut it is.
    recordKey('wrap')
    return [
      expand(main.from, main.to, templateAt(state, main.from, fitted, visual)),
      ...enlargeAfter(fitted, context, aids)
    ]
  }

  const pos = main.head
  const trigger = triggerAt(state, context, pos)
  const before = trigger.before + text
  if (isMath(context)) {
    // A command typed by hand, such as \varepsilon, must not set off the
    // snippets for the names inside it. A letter that cannot continue the
    // command before it starts something new: \alphax becomes \alpha x.
    const command = /\\([A-Za-z]{2,})$/.exec(before)?.[1]
    if (command !== undefined) {
      if (LATEX_COMMANDS.some((name) => name.startsWith(command))) return null
      if (!COMMANDS.has(command.slice(0, -1))) return null
      return [insert(pos, ' ' + text)]
    }
  }

  const found = findSnippet(snippets, {
    before,
    after: state.sliceDoc(pos, Math.min(pos + 1, state.doc.lineAt(pos).to)),
    mode: context.mode,
    auto: true,
    context: { state, pos },
    scope: scopeOf(state, pos, context)
  })
  if (found) {
    const { from, template } = fitTrigger(context, trigger.from(found.length - 1), found.template)
    const fitted = shaped(template, context, aids, state.sliceDoc(pos, pos + 1))
    if (fitted === null) return null
    return [
      insert(pos, text),
      expand(from, pos + 1, templateAt(state, from, fitted)),
      ...enlargeAfter(fitted, context, aids)
    ]
  }

  const { math } = context
  // In \ce{} a slash is part of the chemistry, as in `1/2 O2`.
  if (
    math &&
    isMath(context) &&
    text === '/' &&
    aids.autoFraction &&
    !openCommands(scopeOf(state, pos, context)).some((name) => CHEMISTRY_COMMANDS.includes(name))
  ) {
    const fraction = autoFraction(state.sliceDoc(math.from, pos), math)
    if (fraction) {
      return [
        insert(pos, text),
        expand(pos - fraction.length, pos + 1, fraction.expansion),
        ...enlargeAfter(fraction.expansion.text, context, aids)
      ]
    }
  }
  if (math?.closed) {
    const stepOver: Step[] = [
      () => ({ selection: EditorSelection.cursor(pos + 1), userEvent: 'select' })
    ]
    // A dollar typed at the end of a formula inside a line steps over the
    // one that is already there. So does a closing bracket typed in front
    // of the same bracket, when a snippet wrote the pair.
    if (text === '$' && !math.display && pos === math.to) return stepOver
    if (
      state.sliceDoc(pos, pos + 1) === text &&
      closesPair(formulaText(state, math).text, text)
    ) {
      return stepOver
    }
  }
  return null
}

/** What Tab does, or null to let the editor indent as usual. */
export function onTab(
  state: EditorState,
  snippets: readonly Snippet[],
  aids: MathAids = ALL_AIDS
): Step[] | null {
  if (state.readOnly) return null
  const pos = cursorOf(state)
  const context = pos === null ? null : contextAt(state, pos, 'typing')
  if (pos !== null && context && (!state.facet(docMath) || context.math)) {
    const trigger = triggerAt(state, context, pos)
    const found = findSnippet(snippets, {
      before: trigger.before,
      after: state.sliceDoc(pos, Math.min(pos + 1, state.doc.lineAt(pos).to)),
      mode: context.mode,
      auto: false,
      context: { state, pos },
      scope: scopeOf(state, pos, context)
    })
    if (found) {
      const { from, template } = fitTrigger(context, trigger.from(found.length), found.template)
      const fitted = shaped(template, context, aids, state.sliceDoc(pos, pos + 1))
      if (fitted === null) return null
      return [expand(from, pos, templateAt(state, from, fitted)), ...enlargeAfter(fitted, context, aids)]
    }
  }

  const move = moveStop(state, 1)
  if (move) {
    // A stop beyond the brackets around the cursor waits until Tab has
    // left them one at a time.
    const stop = (move.selection as EditorSelection | undefined)?.main.from
    if (pos !== null && stop !== undefined && context?.math && context.mode !== 'code' && aids.tabout) {
      const out = leaveBracketBeforeStop(state, pos, context.math, stop)
      if (out) return [() => out]
    }
    recordKey('next-stop')
    return [() => move]
  }
  // No stop is left to go to: what remains of them is forgotten.
  const drop = dropStops(state)
  const steps: Step[] = drop ? [() => drop] : []

  if (pos !== null && context?.math && context.mode !== 'code') {
    const { math } = context
    if (aids.matrixShortcuts && inCells(state, pos, math)) {
      // Out of a bracket or into an empty argument first, when the cell has
      // one: the next cell can wait until this one is written.
      const leave = aids.tabout ? leaveCellBracket(state, pos, math) : null
      if (!leave) recordKey('next-cell')
      return [...steps, () => leave ?? nextCell(state, pos)]
    }
    const out = aids.tabout ? tabOut(state, pos, math) : null
    if (out) return [...steps, () => out]
  }
  return null
}

/** What Shift+Tab does, or null to let the editor unindent as usual. */
export function onShiftTab(state: EditorState): Step[] | null {
  const move = moveStop(state, -1)
  if (move) recordKey('previous-stop')
  return move ? [() => move] : null
}

/** What Enter does, with or without Shift, or null for a plain new line. */
export function onEnter(state: EditorState, shift: boolean, aids: MathAids = ALL_AIDS): Step[] | null {
  if (state.readOnly) return null
  if (!shift) {
    const leave = leaveMirroredStop(state)
    if (leave) return [() => leave]
  }
  const pos = cursorOf(state)
  if (pos === null || !aids.matrixShortcuts) return null
  const { math } = contextAt(state, pos, 'typing')
  if (!math || !inMatrix(state, pos, math)) return null
  if (!shift) {
    recordKey('next-row')
    return [() => nextRow(state, pos, math)]
  }
  const leave = leaveEnvironment(state, pos, math)
  if (leave) recordKey('leave-environment')
  return leave ? [() => leave] : null
}

function run(view: EditorView, steps: Step[] | null): boolean {
  if (!steps) return false
  for (const step of steps) view.dispatch(step(view.state))
  return true
}

// CodeMirror handles Escape even while it is still looking for completions
// after a keystroke. Give it Escape only when there is a list to dismiss.
const formulaEscape = Prec.highest(keymap.of([{ key: 'Escape', run: leaveFormula }]))

function leaveFormula(view: EditorView): boolean {
  if (dismissMathHint(view)) return true
  if (currentCompletions(view.state).length) return false
  const spec = moveStop(view.state, 'formulaEnd')
  if (!spec) return false
  view.dispatch(spec)
  recordKey('leave-formula')
  return true
}

/**
 * The typing aids for math. `current` gives the snippets in use, asked at
 * every key so that a change of snippets applies at once; by default they
 * are the ones that come with the app.
 */
export function mathSnippets(
  current?: () => readonly Snippet[],
  currentAids: () => MathAids = () => ALL_AIDS,
  docMode?: 'python' | 'field'
): Extension {
  const builtIn = current ? null : compileSnippets(DEFAULT_SNIPPETS)
  const snippets = (): readonly Snippet[] => builtIn ?? current!()
  return [
    docMode ? docMath.of(docMode) : [],
    tabstopField,
    tabstopTheme,
    formulaEscape,
    // Ahead of the editor's own handling of brackets, Tab and Enter.
    Prec.high([
      EditorView.inputHandler.of((view, from, to, text) => {
        // An input method's text arrives when it is finished, not letter by letter.
        if (view.composing || view.compositionStarted) return false
        const { main } = view.state.selection
        if (from !== main.from || to !== main.to) return false
        return run(view, onType(view.state, text, snippets(), currentAids()))
      }),
      keymap.of([
        { key: 'Tab', run: (view) => run(view, onTab(view.state, snippets(), currentAids())) },
        { key: 'Shift-Tab', run: (view) => run(view, onShiftTab(view.state)) },
        { key: 'Enter', run: (view) => run(view, onEnter(view.state, false, currentAids())) },
        { key: 'Shift-Enter', run: (view) => run(view, onEnter(view.state, true, currentAids())) }
      ])
    ])
  ]
}

/**
 * Only the stops of inserted text, for editors without the typing aids:
 * Tab and Shift+Tab move between the stops of a formula put in from the
 * library, and do what they always do when there are none.
 */
export function insertionStops(): Extension {
  const move = (step: 1 | -1) => (view: EditorView): boolean => {
    const spec = moveStop(view.state, step)
    if (!spec) return false
    view.dispatch(spec)
    recordKey(step === 1 ? 'next-stop' : 'previous-stop')
    return true
  }
  return [
    tabstopField,
    tabstopTheme,
    formulaEscape,
    Prec.high(keymap.of([
      { key: 'Tab', run: move(1) },
      { key: 'Shift-Tab', run: move(-1) }
    ]))
  ]
}
