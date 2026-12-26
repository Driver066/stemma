import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import type { ValueScope } from '../../../shared/check/scope'
import { languageSupport } from '../editor/languages'
import { plotBlocks } from '../editor/plotPreview'

/**
 * For printing and exporting a note: the values the note gives before each
 * of its ```plot blocks, as the editor draws them.
 */
export async function notePlotValues(text: string, scope: ValueScope): Promise<{ source: string; known: ReadonlyMap<string, number> }[]> {
  const state = EditorState.create({ doc: text, extensions: [await languageSupport('markdown')] })
  // There is no editor view to finish parsing or publish the finished tree.
  // Give the UI time between passes, then let syntaxTree read the new state.
  while (!ensureSyntaxTree(state, state.doc.length, 20)) await new Promise((resolve) => setTimeout(resolve, 0))
  return plotBlocks(state.update({}).state, scope).map(({ source, known }) => ({ source, known }))
}

/** The values of each block looked up by its source; blocks with the same source are answered in order. */
export function valuesInOrder(blocks: readonly { source: string; known: ReadonlyMap<string, number> }[]): (source: string) => ReadonlyMap<string, number> {
  const bySource = new Map<string, ReadonlyMap<string, number>[]>()
  for (const block of blocks) bySource.set(block.source, [...(bySource.get(block.source) ?? []), block.known])
  return (source) => bySource.get(source)?.shift() ?? new Map()
}
