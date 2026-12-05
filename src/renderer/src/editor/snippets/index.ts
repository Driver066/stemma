import { isolateHistory } from '@codemirror/commands'
import { EditorSelection, Prec } from '@codemirror/state'
import type { EditorState, Extension, TransactionSpec } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { contextAt } from './context'
import type { EditContext } from './context'
import { DEFAULT_SNIPPETS } from './defaults'
import { LATEX_COMMANDS } from './latexCommands'
import {
  autoFraction,
  closesPair,
  inMatrix,
  leaveEnvironment,
  linePrefix,
  nextCell,
  nextRow,
  tabOut
} from './mathKeys'
import { compileSnippets, findSnippet, findVisualSnippet } from './snippet'
import type { Snippet } from './snippet'
import { atPlaceholder, dropStops, insertExpansion, moveStop, tabstopField, tabstopTheme } from './tabstops'
import { parseTemplate } from './template'
import type { Expansion } from './template'

/**
 * Snippets and the other typing aids for math in notes. What a key does is
 * worked out from the editor state alone, as a list of steps, so that it
 * can be tested without a window. A step is a function because a later step
 * builds on the state that the earlier ones leave.
 */
export type Step = (state: EditorState) => TransactionSpec

/** How much text before the cursor a trigger may span. */
const LOOK_BEHIND = 250

const COMMANDS = new Set(LATEX_COMMANDS)

function isMath(context: EditContext): boolean {
  return context.mode === 'inline' || context.mode === 'block'
}

/** How far back from the cursor a formula is read for the commands the cursor is inside. */
const SCOPE_LIMIT = 4000

/** The formula from its start up to `pos`, or '' outside math. */
function scopeOf(state: EditorState, pos: number, context: EditContext): string {
  return context.math ? state.sliceDoc(Math.max(context.math.from, pos - SCOPE_LIMIT), pos) : ''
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
  snippets: readonly Snippet[]
): Step[] | null {
  if (text.length !== 1 || state.readOnly) return null
  const { ranges, main } = state.selection
  if (ranges.length !== 1) return null
  const context = contextAt(state, main.from)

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
    return [expand(main.from, main.to, templateAt(state, main.from, template, visual))]
  }

  const pos = main.head
  const before = state.sliceDoc(Math.max(0, pos - LOOK_BEHIND), pos) + text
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
    const from = pos - (found.length - 1)
    return [insert(pos, text), expand(from, pos + 1, templateAt(state, from, found.template))]
  }

  const { math } = context
  if (math && isMath(context) && text === '/') {
    const fraction = autoFraction(state.sliceDoc(math.from, pos))
    if (fraction) {
      return [insert(pos, text), expand(pos - fraction.length, pos + 1, fraction.expansion)]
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
      closesPair(state.sliceDoc(math.from, math.to), text)
    ) {
      return stepOver
    }
  }
  return null
}

/** What Tab does, or null to let the editor indent as usual. */
export function onTab(state: EditorState, snippets: readonly Snippet[]): Step[] | null {
  const pos = cursorOf(state)
  const context = pos === null ? null : contextAt(state, pos)
  if (pos !== null && context) {
    const found = findSnippet(snippets, {
      before: state.sliceDoc(Math.max(0, pos - LOOK_BEHIND), pos),
      after: state.sliceDoc(pos, Math.min(pos + 1, state.doc.lineAt(pos).to)),
      mode: context.mode,
      auto: false,
      context: { state, pos },
      scope: scopeOf(state, pos, context)
    })
    if (found) {
      const from = pos - found.length
      return [expand(from, pos, templateAt(state, from, found.template))]
    }
  }

  const move = moveStop(state, 1)
  if (move) return [() => move]
  // No stop is left to go to: what remains of them is forgotten.
  const drop = dropStops(state)
  const steps: Step[] = drop ? [() => drop] : []

  if (pos !== null && context?.math && context.mode !== 'code') {
    const { math } = context
    if (inMatrix(state, pos, math)) return [...steps, () => nextCell(state, pos)]
    const out = tabOut(state, pos, math)
    if (out) return [...steps, () => out]
  }
  return null
}

/** What Shift+Tab does, or null to let the editor unindent as usual. */
export function onShiftTab(state: EditorState): Step[] | null {
  const move = moveStop(state, -1)
  return move ? [() => move] : null
}

/** What Enter does, with or without Shift, or null for a plain new line. */
export function onEnter(state: EditorState, shift: boolean): Step[] | null {
  const pos = cursorOf(state)
  if (pos === null) return null
  const { math } = contextAt(state, pos)
  if (!math || !inMatrix(state, pos, math)) return null
  if (!shift) return [() => nextRow(state, pos, math)]
  const leave = leaveEnvironment(state, pos, math)
  return leave ? [() => leave] : null
}

function run(view: EditorView, steps: Step[] | null): boolean {
  if (!steps) return false
  for (const step of steps) view.dispatch(step(view.state))
  return true
}

/**
 * The typing aids for math. `current` gives the snippets in use, asked at
 * every key so that a change of snippets applies at once; by default they
 * are the ones that come with the app.
 */
export function mathSnippets(current?: () => readonly Snippet[]): Extension {
  const builtIn = current ? null : compileSnippets(DEFAULT_SNIPPETS)
  const snippets = (): readonly Snippet[] => builtIn ?? current!()
  return [
    tabstopField,
    tabstopTheme,
    // Ahead of the editor's own handling of brackets, Tab and Enter.
    Prec.high([
      EditorView.inputHandler.of((view, from, to, text) => {
        // An input method's text arrives when it is finished, not letter by letter.
        if (view.composing || view.compositionStarted) return false
        const { main } = view.state.selection
        if (from !== main.from || to !== main.to) return false
        return run(view, onType(view.state, text, snippets()))
      }),
      keymap.of([
        { key: 'Tab', run: (view) => run(view, onTab(view.state, snippets())) },
        { key: 'Shift-Tab', run: (view) => run(view, onShiftTab(view.state)) },
        { key: 'Enter', run: (view) => run(view, onEnter(view.state, false)) },
        { key: 'Shift-Enter', run: (view) => run(view, onEnter(view.state, true)) }
      ])
    ])
  ]
}
