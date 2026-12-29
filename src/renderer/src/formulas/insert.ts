import { acceptsRoot, beforeRootBounds, rootBounds } from '../../../shared/formulas/rootBounds'
import { EditorSelection } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { scoped, visibleBefore } from '../../../shared/check/scope'
import type { ValueScope } from '../../../shared/check/scope'
import { evaluateMath, quantitiesIn, solveLedTo } from '../../../shared/formulas/calculate'
import type { Known, MathResult } from '../../../shared/formulas/calculate'
import { splitMath } from '../../../shared/check/structure'
import { callsDefined, definedFunctions, inlineFunctions, quantitiesCalled, usesVariable } from '../../../shared/symbolic'
import { lawsIn, numberLatex, solveProbability, withProbabilities } from '../../../shared/stats/evaluate'
import type { ProbabilityWork } from '../../../shared/stats/evaluate'
import type { FunctionDefinition } from '../../../shared/symbolic'
import { countsSignificantFigures, FRONT_MATTER_READ } from '../../../shared/chemistry/sigfigs'
import { applyNotation, formulaExpansion, withLinePrefix } from '../../../shared/formulas/latex'
import type { Formula, FormulaForm, StatementKind, VectorNotation } from '../../../shared/formulas/model'
import { mathItems, placeOf } from '../editor/noteMath'
import { contextAt } from '../editor/snippets/context'
import { linePrefix } from '../editor/snippets/mathKeys'
import { insertExpansion } from '../editor/snippets/tabstops'

/** A way of writing a formula, with its vectors written as the settings say. */
export function formText(form: FormulaForm, notation: VectorNotation): string {
  return applyNotation(form.latex, notation)
}

/**
 * Puts a formula in place of the selection. In the text of a note it goes
 * between dollars, on lines of its own if the line is empty; in math, or in
 * a file that is not a note, it goes in as it is. Each symbol becomes a
 * stop that holds it, for Tab to visit and typing to replace. Lines after
 * the first keep the quote marks or indentation of the line it goes in.
 */
export function insertFormula(
  state: EditorState,
  formula: Formula,
  form: FormulaForm,
  notation: VectorNotation,
  isNote: boolean
): TransactionSpec {
  const symbols = formula.symbols.map((symbol) => applyNotation(symbol.latex, notation))
  return insertLatex(state, formText(form, notation), symbols, isNote)
}

/**
 * Puts math in place of the selection, between dollars when it goes into
 * the text of a note. An optional source link goes after the closing delimiter. `symbols` become stops.
 */
export function insertLatex(
  state: EditorState,
  latex: string,
  symbols: readonly string[],
  isNote: boolean,
  suffix = ''
): TransactionSpec {
  const { from, to } = state.selection.main
  const prefix = linePrefix(state, from)
  let before = ''
  let after = ''
  if (isNote && contextAt(state, from).mode === 'text') {
    const line = state.doc.lineAt(from)
    // Empty but for the quote marks or indentation it is in.
    const empty = line.text.slice(prefix.length).trim() === '' && to <= line.to
    if (empty) {
      before = '$$\n'
      after = '\n$$'
    } else {
      before = '$'
      after = '$'
    }
  }
  const expansion = formulaExpansion(latex, symbols, before, after + suffix)
  return insertExpansion(state, from, to, withLinePrefix(expansion, prefix), 'formula')
}

/**
 * Puts a theorem or a definition into a note as a callout of its kind,
 * with its name as the title, on lines of its own below the cursor's line
 * unless that line is empty. Lines keep the quote marks of the line it
 * goes in, so that it can go inside another callout.
 */
export function insertStatement(state: EditorState, kind: StatementKind, name: string, statement: string, notation: VectorNotation): TransactionSpec {
  const { from } = state.selection.main
  const line = state.doc.lineAt(from)
  const prefix = /^[ \t]*(?:>[ \t]?)*/.exec(line.text)?.[0] ?? ''
  const empty = line.text.slice(prefix.length).trim() === ''
  const body = applyNotation(statement, notation)
    .split('\n')
    .map((text) => `${prefix}> ${text}`.trimEnd())
  const block = [`${prefix}> [!${kind}] ${name}`, ...body].join('\n')
  const insert = empty ? block : `\n${prefix}\n${block}`
  const at = empty ? line.from : line.to
  return {
    changes: { from: at, to: line.to, insert },
    selection: EditorSelection.cursor(at + insert.length),
    scrollIntoView: true,
    userEvent: 'input.formula'
  }
}

/**
 * Works out the math that ends at the cursor, with the values that the
 * note gave symbols earlier, as in `$m = 2$`, taken from the math that
 * `scope` lets it use (see `evaluateMath` and `visibleBefore`), and from
 * this formula before it: its lines above, and what its line says before
 * the last statement, as `m = 2` of `m = 2, \quad m^2 =`. A symbol alone
 * after an equation that holds it, as v of `8 = \frac{1}{2} M v^2 \implies v =`,
 * is what that equation is solved for (see `solveLedTo`). A value goes in
 * at the cursor; a check of an equation, or why nothing could be worked
 * out, comes back without a change. `known` is what the note says about
 * its symbols there, `expression` the last side worked out. Null outside math.
 */
export function evaluateAtCursor(
  state: EditorState,
  scope: ValueScope
): { result: MathResult; change: TransactionSpec | null; known: Known; expression: string; significant: boolean } | null {
  const { main } = state.selection
  const math = contextAt(state, main.head).math
  if (!math) return null
  // The line the cursor is on, and in it what follows the last line break of
  // an environment such as aligned; alignment marks are left out.
  const line = state.doc.lineAt(main.head)
  const start = Math.max(math.from, line.from + linePrefix(state, line.from).length)
  const lineText = state.sliceDoc(start, main.head)
  const parts = lineText.split('\\\\')
  let source = parts.pop()!.replace(/&/g, '')
  // This formula before it: the lines above, without their quote marks, and the line before its last break.
  const earlier = [(state.sliceDoc(math.from, start).replace(/\n[ \t]*(?:>[ \t]?)*/g, '\n') + parts.join('\\\\')).replace(/&/g, '')]
  // A line that goes on from the one above, as `=` under `E = \frac{1}{2} m v^2 + V(r_0)`: one statement with it,
  // since the last line break, `\\`.
  if (parts.length === 0 && /^\s*(?:=|\\approx)/.test(source)) {
    const above = earlier[0].lastIndexOf('\\\\')
    const cut = above === -1 ? 0 : above + 2
    const carried = earlier[0].slice(cut)
    if (carried.trim() !== '' && !/\\begin\s*\{/.test(carried)) {
      earlier[0] = earlier[0].slice(0, cut)
      source = `${carried.replace(/\s+$/, '')} ${source.replace(/^\s+/, '')}`
    }
  }
  // What follows the last statement with a relation on the line, as `m^2 =` of `m = 2, \quad m^2 =`, is
  // worked out alone; spacing between what has none, as in `2 + \quad 3 =`, does not part a sum.
  const lineWithBounds = source
  source = beforeRootBounds(source)
  if (source !== lineWithBounds) earlier.push(lineWithBounds.slice(source.length))
  const statements = splitMath(source).statements
  const given = statements.slice(0, -1).findLastIndex((statement) => statement.sides.length >= 2)
  const next = given >= 0 ? statements[given + 1] : undefined
  // The equation before it, as `8\,\mathrm{J} = \frac{1}{2} M v^2` of `… \implies v =`: what a symbol alone is worked out from.
  let led: { equation: string; before: string } | null = null
  if (next && !next.continues && next.sides.length > 0) {
    const sides = statements[given].sides
    // What the line says before it, without it: values it would give, as E of `E = \frac{1}{2} m v^2` from an
    // earlier v, are not what v is solved with.
    led = { equation: source.slice(sides[0].from, sides[sides.length - 1].to), before: source.slice(0, sides[0].from) }
    earlier.push(source.slice(0, next.sides[0].from))
    source = source.slice(next.sides[0].from)
  }
  // Where the formula is, which need not be in mathItems, as a block whose closing $$ is not typed yet.
  const place = placeOf(state, math.from, scope)
  const items = scoped(mathItems(state), scope)
  const before = visibleBefore(items, math.from, place).map((item) => item.latex)
  const significant = countsSignificantFigures(state.sliceDoc(0, Math.min(state.doc.length, FRONT_MATTER_READ)))
  const assigning = (texts: string[]): string[] => texts.filter((text) => /=|\\approx|\\coloneqq|\\equiv/.test(text))
  const ledKnown = led && quantitiesIn([...before, ...assigning([earlier[0], led.before])])
  // Functions the note defines, as V of `V(x) = V_0 (x/a)^2`, put in where they are called, as `V(x_0) =`: worked out
  // with the units and figures of what goes in. SymPy, which keeps neither, works them out too, exactly.
  const defined = definedFunctions([...before, ...earlier])
  // Not what the equation solved says itself, as f of `f(x) = x + 1 \implies x =`, which is solved, not a definition.
  const solving = led ? definedFunctions([...before, earlier[0], led.before]) : defined
  // And what it writes in terms of one letter with no value, as V of `V = -\frac{\kappa}{r}`, called at it, as `V(r_0)`.
  const plainKnown = quantitiesIn([...before, ...assigning(earlier)])
  const unknownIn = (body: string): readonly string[] => {
    const worked = evaluateMath(`${body} =`, plainKnown)
    return worked.kind === 'failure' && 'missing' in worked ? worked.missing.map((name) => name.replace(/\s+/g, '')) : []
  }
  const called = quantitiesCalled([source, led?.equation ?? ''].join(' '), [...before, ...earlier], unknownIn)
  const using = (found: Map<string, FunctionDefinition>) => {
    const functions = new Map([...called, ...found])
    return (text: string): string => (callsDefined(text, functions) ? inlineFunctions(text, functions) : text)
  }
  // Probability, with the distributions the note gives its random variables, as X of `X \sim N(0, 1)`: `P(X \le 1) =`,
  // and `P(X \le c) = 0.95 \implies c =`. A function the note defines, as P(V) = nRT/V, is not read as one.
  const laws = /\\sim(?![A-Za-z])/.test([...before, ...earlier].join(' ')) ? lawsIn([...before, ...earlier], plainKnown.values) : new Map()
  const chances = { values: plainKnown.values, functions: new Set([...defined].filter(([, definition]) => usesVariable(definition)).map(([name]) => name)) }
  const wanted = /^\s*([\s\S]*?)\s*(?:=|\\approx)\s*$/.exec(source)?.[1]
  const chanceSolved = led && wanted ? solveProbability(led.equation, wanted, laws, chances) : null
  const chance: ProbabilityWork | null = chanceSolved
    ? 'value' in chanceSolved
      ? { text: `\\left(${numberLatex(chanceSolved.value)}\\right) ${/\\approx\s*$/.test(source) ? '\\approx' : '='}` }
      : chanceSolved
    : withProbabilities(source, laws, chances)
  if (chance && 'failure' in chance) return { result: { kind: 'failure', reason: 'probability', problem: chance }, change: null, known: plainKnown, expression: '', significant }
  if (chance && !chanceSolved) source = chance.text
  const limits = rootBounds([...before, ...earlier])
  const options = { significant, acceptRoot: (name: string, value: number) => limits.every((rule) => rule.name !== name || acceptsRoot(rule, value)) }
  const equation = led && !chanceSolved ? using(solving)(led.equation) : null
  const solved = led && ledKnown && equation ? solveLedTo(equation, source, ledKnown, options) : null
  // Its own value, figures and all, left out of what SymPy is given too.
  const known = solved ? solved.known : quantitiesIn([...before, ...assigning(earlier)])
  const expanded = using(defined)(source)
  const result = chanceSolved && chance ? evaluateMath(chance.text, known, { significant }) : (solved?.result ?? evaluateMath(expanded, known, options))
  // What is worked out: the last side, before a relation the line ends with.
  const expression = splitMath(source.replace(/(?:=|\\approx)\s*$/, '')).statements.at(-1)?.sides.at(-1)?.text.trim() ?? ''
  if (result.kind !== 'value' && result.kind !== 'solved') return { result, change: null, known, expression, significant }
  // A decimal rounded for display must not turn the user's trailing = into a false equation.
  // Use the source line, since functions and probabilities may already have been expanded above.
  const equals = result.rounded && /[ \t]*=[ \t]*$/.exec(lineText)
  const from = main.head - (equals ? equals[0].length : 0)
  const insert = equals ? ` \\approx ${result.text.trimStart()}` : result.text
  return {
    result,
    known,
    expression,
    significant,
    change: {
      changes: { from, to: main.head, insert },
      selection: EditorSelection.cursor(from + insert.length),
      scrollIntoView: true,
      userEvent: 'input.evaluate'
    }
  }
}
