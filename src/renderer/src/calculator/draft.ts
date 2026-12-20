import { useSyncExternalStore } from 'react'
import { calculate, equationLatex } from '../../../shared/calculator'
import type { AngleUnit, Context, Outcome, Quantity, Variable } from '../../../shared/calculator'
import { createTranslator } from '../../../shared/i18n'
import { getLocale } from '../i18n'

/**
 * What the calculator holds: the line being typed, what was worked out,
 * and the variables given values. It is a draft: it stays through a
 * restart, so that nothing is lost if the app stops, until it is reset.
 */

export interface Entry {
  /** As typed. */
  input: string
  /** As read: `2 × sin(30)`. */
  shown: string
  value: number
  exact: boolean
  /** The calculation and its result, as LaTeX for a note. */
  latex: string
  /** The expression before the result, with Ans and angle mode as they were then. Older drafts only kept the equation. */
  expressionLatex?: string
  approximate?: boolean
  /** The variable it gave a value to. */
  assigns?: string
  /** Names of the constants it used. */
  constants: string[]
  /** Whether the result is an angle in degrees. */
  degrees?: boolean
  /** For a conversion, as 65 mph to m/s: the unit of the result, and the same in others. */
  quantity?: Quantity
}

export interface CalculatorState {
  input: string
  history: Entry[]
  variables: Record<string, Variable>
  angle: AngleUnit
}

const KEY = 'stemma.calculator'
/** How many calculations are kept. */
const KEPT = 200

const EMPTY: CalculatorState = { input: '', history: [], variables: {}, angle: 'deg' }

function load(): CalculatorState {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<CalculatorState> | null
    if (!saved || typeof saved !== 'object') return EMPTY
    return {
      input: typeof saved.input === 'string' ? saved.input : '',
      history: Array.isArray(saved.history) ? saved.history.filter((entry) => typeof entry?.input === 'string' && typeof entry.value === 'number') : [],
      variables: saved.variables && typeof saved.variables === 'object' ? saved.variables : {},
      angle: saved.angle === 'rad' ? 'rad' : 'deg'
    }
  } catch {
    return EMPTY
  }
}

let state: CalculatorState = load()
const listeners = new Set<() => void>()

function set(next: CalculatorState): void {
  state = next
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Storage full: the calculator still works, only not kept.
  }
  for (const listener of listeners) listener()
}

// The scratchpad is the same in every window: a calculation made in another shows here too.
window.addEventListener('storage', (event) => {
  if (event.key !== KEY && event.key !== null) return
  state = load()
  for (const listener of listeners) listener()
})

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function calculatorState(): CalculatorState {
  return state
}

export function useCalculator(): CalculatorState {
  return useSyncExternalStore(subscribe, calculatorState)
}

/** What a calculation can use: the angle unit, the last result, and the variables. */
export function contextOf(current: CalculatorState = state): Context {
  const last = current.history[current.history.length - 1]
  return {
    angle: current.angle,
    ans: last ? { value: last.value, exact: last.exact } : null,
    variables: new Map(Object.entries(current.variables))
  }
}

export function setInput(input: string): void {
  if (input !== state.input) set({ ...state, input })
}

export function setAngle(angle: AngleUnit): void {
  if (angle !== state.angle) set({ ...state, angle })
}

/** Works out `input`, keeps it, and clears the line. Throws a CalcError when it cannot. */
export function run(input: string): Outcome {
  const outcome = calculate(input, contextOf())
  const entry: Entry = {
    input: input.trim(),
    shown: outcome.shown,
    value: outcome.value,
    exact: outcome.exact,
    latex: equationLatex(outcome),
    expressionLatex: outcome.latex,
    approximate: outcome.approximate,
    assigns: outcome.assigns,
    constants: outcome.constants.map((constant) => constant.name),
    degrees: outcome.degrees,
    quantity: outcome.quantity
  }
  const variables = outcome.assigns
    ? { ...state.variables, [outcome.assigns]: { value: outcome.value, exact: outcome.exact } }
    : state.variables
  set({ ...state, input: '', history: [...state.history, entry].slice(-KEPT), variables })
  return outcome
}

export function forget(name: string): void {
  if (!(name in state.variables)) return
  const variables = { ...state.variables }
  delete variables[name]
  set({ ...state, variables })
}

/** The result of an entry as it can be typed back in, to all its digits, so that using it changes nothing. */
export function plainResult(entry: Entry): string {
  // In several units, as 5 ft 10.87 in: the whole of it in the first, which reads back as it is.
  const parts = entry.quantity?.parts
  return parts?.length ? `${entry.value} ${parts[0].unit}` : String(entry.value)
}

/**
 * The draft as the draft bar on the right sees it: whether it holds
 * anything, a way to clear it, and the note it can be saved as. It has the
 * shape of the bar's `Draft`.
 */
export const calculatorDraft = {
  isEmpty(): boolean {
    return state.input.trim() === '' && state.history.length === 0 && Object.keys(state.variables).length === 0
  },
  subscribe,
  /** Clears the calculations, the variables and the line; the angle unit stays. */
  reset(): void {
    set({ ...EMPTY, angle: state.angle })
  },
  /** The calculations as a note, each on its own as display math, named in the interface language. */
  toFile(): { name: string; content: string } {
    return { name: `${createTranslator(getLocale())('calc.draftName')}.md`, content: draftMarkdown(state) }
  }
}

/** The calculations as a note, each on its own as display math. */
export function draftMarkdown(current: CalculatorState): string {
  return current.history.map((entry) => `$$\n${entry.latex}\n$$\n`).join('\n')
}
