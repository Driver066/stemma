import { EditorState } from '@codemirror/state'
import { compileSnippets } from './snippet'
import type { SnippetDefinition } from './snippet'
import { parseTemplate } from './template'

/**
 * The snippets as a list to look things up in: what to type, what it
 * becomes, and where it works.
 */

export type SnippetPlace = 'text' | 'math' | 'inline' | 'block' | 'mathText' | 'code'

export interface CheatSheetEntry {
  /** What to type, as an example for a pattern. */
  trigger: string
  /** What it becomes, with an empty box where the cursor stops. */
  result: string
  /** Whether `result` is TeX that can be typeset. */
  math: boolean
  places: SnippetPlace[]
  /** Expands by itself, or with Tab. */
  auto: boolean
  /** Typed over a selection, which goes inside. */
  visual: boolean
}

/** The box that stands for a place where the cursor stops. */
export const STOP_BOX = '□'

function placesOf(options: string): SnippetPlace[] {
  const places: SnippetPlace[] = []
  if (options.includes('t')) places.push('text')
  if (options.includes('m')) places.push('math')
  else {
    if (options.includes('n')) places.push('inline')
    if (options.includes('M')) places.push('block')
  }
  if (options.includes('T')) places.push('mathText')
  if (options.includes('c')) places.push('code')
  return places.length > 0 ? places : ['text', 'math']
}

/**
 * A template as it reads after expanding: placeholders shown, an empty
 * stop as a box, except the last stop at the very end, where the cursor
 * only leaves the snippet.
 */
export function readTemplate(template: string): string {
  const { text, stops } = parseTemplate(template, STOP_BOX)
  const last = Math.max(...stops.map((stop) => stop.number), -1)
  const empty = [...new Set(stops.filter((stop) => stop.from === stop.to).map((stop) => stop.from))]
  let result = text
  for (const at of empty.sort((a, b) => b - a)) {
    const atEnd = text.slice(at).trim() === ''
    const isLast = stops.some((stop) => stop.from === at && stop.number === last)
    if (atEnd && isLast && stops.length > 1) continue
    result = result.slice(0, at) + STOP_BOX + result.slice(at)
  }
  return result.trim()
}

export function cheatSheet(definitions: readonly SnippetDefinition[]): CheatSheetEntry[] {
  const entries: CheatSheetEntry[] = []
  const byTrigger = new Map<string, CheatSheetEntry>()
  for (const definition of definitions) {
    const { trigger, options, replacement } = definition
    const isPattern = trigger instanceof RegExp || options.includes('r')
    const typed = isPattern ? definition.example : trigger
    // Patterns without an example only tidy up after other snippets.
    if (typed === undefined || typeof typed !== 'string') continue

    let template: string | false = false
    const snippet = compileSnippets([definition])[0]
    const match = snippet?.pattern.exec(typed)
    if (!match) continue
    if (typeof replacement === 'string') {
      template = replacement.replace(/\[\[(\d+)\]\]/g, (_, index: string) => match[Number(index) + 1] ?? '')
    } else {
      try {
        const state = EditorState.create({ doc: typed })
        template = replacement([...match], { state, pos: typed.length, matched: match[0] })
      } catch {
        template = false
      }
    }
    if (template === false) continue

    const places = placesOf(options)
    const shown = typed.trim()
    const result = readTemplate(template)
    const existing = byTrigger.get(shown)
    if (existing && existing.auto === options.includes('A')) {
      // The same trigger for another place, such as inside a line and in a block.
      for (const place of places) if (!existing.places.includes(place)) existing.places.push(place)
      continue
    }
    const entry: CheatSheetEntry = {
      trigger: shown,
      result,
      math: !places.includes('text') && !places.includes('code'),
      places,
      auto: options.includes('A'),
      visual: options.includes('v')
    }
    byTrigger.set(shown, entry)
    entries.push(entry)
  }
  return entries
}
