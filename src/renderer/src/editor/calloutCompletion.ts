import { autocompletion } from '@codemirror/autocomplete'
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { BUILT_IN_CALLOUTS, CALLOUT_ICONS, OBSIDIAN_CALLOUTS, calloutCssColor } from '../../../shared/calloutTypes'
import { calloutKind, calloutNames, defaultTitle } from './callouts'

/**
 * Suggestions of kinds of callout after `> [!`, as Obsidian's Callout
 * Suggestions plugin gives them: every kind there is, found by its name or
 * by its title in the interface language, with letters in order.
 */

/** How well `query` matches `text`: lower is better, null for no match. */
export function fuzzyScore(query: string, text: string): number | null {
  const wanted = query.toLowerCase()
  const name = text.toLowerCase()
  if (wanted === '') return 0
  if (name.startsWith(wanted)) return 0
  const at = name.indexOf(wanted)
  if (at !== -1) return 1 + at / 100
  // The letters in order, each gap costing a little.
  let position = -1
  let gaps = 0
  for (const char of wanted) {
    const next = name.indexOf(char, position + 1)
    if (next === -1) return null
    gaps += next - position - 1
    position = next
  }
  return 2 + gaps / 100
}

/** The kinds that are shown first while nothing is typed: Obsidian's own, then the app's, then the user's. */
function order(name: string): number {
  if ((OBSIDIAN_CALLOUTS as readonly string[]).includes(name)) return 0
  return Object.hasOwn(BUILT_IN_CALLOUTS, name) ? 1 : 2
}

/** The suggestions made here, which show their kind's icon; other suggestions do not. */
const ours = new WeakSet<Completion>()

function icon(completion: Completion): Node | null {
  if (!ours.has(completion)) return null
  const { color, icon: shape } = calloutKind(completion.label)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('class', 'cm-callout-option-icon')
  svg.style.color = calloutCssColor(color)
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', CALLOUT_ICONS[shape])
  svg.append(path)
  return svg
}

export function calloutCompletion(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos)
  const before = context.state.sliceDoc(line.from, context.pos)
  const match = /^[ \t]*(?:>[ \t]?)+\[!([^\]\s|]*)$/.exec(before)
  if (!match) return null
  const typed = match[1]
  const from = context.pos - typed.length
  // What follows the cursor up to the closing bracket is replaced too.
  const after = context.state.sliceDoc(context.pos, line.to)
  const rest = /^[^\]\s|]*\]?/.exec(after)?.[0] ?? ''
  const options: (Completion & { score: number })[] = []
  for (const name of calloutNames()) {
    const title = defaultTitle(name)
    const scores = [fuzzyScore(typed, name), fuzzyScore(typed, title)].filter((score): score is number => score !== null)
    if (scores.length === 0) continue
    options.push({
      label: name,
      detail: title.toLowerCase() === name ? undefined : title,
      score: Math.min(...scores) * 10 + (typed === '' ? order(name) : 0),
      apply: (view, _completion, start) => {
        const end = context.pos + rest.length
        const insert = `${name}] `
        view.dispatch({
          changes: { from: start, to: end, insert },
          selection: { anchor: start + insert.length },
          userEvent: 'input.complete'
        })
      }
    })
  }
  options.sort((a, b) => a.score - b.score || a.label.localeCompare(b.label))
  return {
    from,
    options: options.map(({ score, ...option }, index) => {
      const completion: Completion = { ...option, boost: -index / 1000 - score / 1000 }
      ours.add(completion)
      return completion
    }),
    filter: false
  }
}

/**
 * `> 【！` as a Chinese input method types it becomes `> [!`, so that a
 * callout can be started without switching input method.
 */
const fullWidthStart = EditorState.transactionFilter.of((transaction) => {
  if (!transaction.docChanged || !transaction.isUserEvent('input.type')) return transaction
  const head = transaction.newSelection.main.head
  if (!transaction.newSelection.main.empty) return transaction
  const line = transaction.newDoc.lineAt(head)
  const before = transaction.newDoc.sliceString(line.from, head)
  const match = /^([ \t]*(?:>[ \t]?)+)(【|\[)(！|!)$/.exec(before)
  if (!match || (match[2] === '[' && match[3] === '!')) return transaction
  return [
    transaction,
    {
      changes: { from: line.from + match[1].length, to: head, insert: '[!' },
      sequential: true,
      userEvent: 'input.type'
    }
  ]
})

/** Suggesting kinds of callout in notes. */
export const calloutSuggestions: Extension = [
  fullWidthStart,
  autocompletion({
    icons: false,
    maxRenderedOptions: 60,
    addToOptions: [{ render: icon, position: 20 }]
  }),
  EditorState.languageData.of(() => [{ autocomplete: calloutCompletion }])
]
