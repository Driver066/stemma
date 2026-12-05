import type { CallTrigger, SnippetCall, SnippetData } from '../../../../shared/userSnippets'
import { compileSnippets, SNIPPET_VARIABLES } from './snippet'
import type { ReplacementContext, SnippetDefinition } from './snippet'

/**
 * The user's own snippets as definitions, and how they join the snippets
 * that come with the app.
 */

/** Runs a replacement function: its text, false when it declines, null when it fails. */
export type CallFunction = (index: number, args: SnippetCall) => string | false | null

/** What another snippet for the same trigger gives, for a function that fails. */
function fallbackFill(
  fallbacks: readonly SnippetDefinition[],
  match: readonly string[],
  context: ReplacementContext
): string | false {
  for (const { replacement } of fallbacks) {
    const filled =
      typeof replacement === 'function'
        ? replacement(match, context)
        : replacement.replace(/\[\[(\d+)\]\]/g, (_, group: string) => match[Number(group) + 1] ?? '')
    if (filled !== false) return filled
  }
  return false
}

/**
 * Definitions for the snippets the main process read. Their functions run
 * there, through `call`. A function that fails, for example because it
 * uses something of Obsidian's, gives way to the snippets in `fallbacks`
 * for the same trigger, such as the one that comes with the app. A pattern
 * that does not compile with `variables` filled in, as the snippets in use
 * are compiled, is left out and its number in the list is reported.
 */
export function toDefinitions(
  data: readonly SnippetData[],
  call: CallFunction,
  fallbacks: readonly SnippetDefinition[] = [],
  variables: Record<string, string> = SNIPPET_VARIABLES
): { definitions: SnippetDefinition[]; broken: number[] } {
  const byTrigger = new Map<string, SnippetDefinition[]>()
  for (const fallback of fallbacks) {
    const key = triggerKey(fallback)
    byTrigger.set(key, [...(byTrigger.get(key) ?? []), fallback])
  }
  const definitions: SnippetDefinition[] = []
  const broken: number[] = []
  data.forEach((item, index) => {
    let trigger: string | RegExp
    if (typeof item.trigger === 'string') {
      trigger = item.trigger
      // A trigger written as text with the r option may carry flags of its own.
      if (item.options.includes('r') && item.flags) {
        try {
          trigger = new RegExp(item.trigger, item.flags)
        } catch {
          broken.push(index)
          return
        }
      }
    } else {
      try {
        trigger = new RegExp(item.trigger.source, item.trigger.flags)
      } catch {
        broken.push(index)
        return
      }
    }
    const { replacement } = item
    const visual = item.options.includes('v')
    const definition: SnippetDefinition = {
      trigger,
      options: item.options,
      priority: item.priority,
      description: item.description,
      excludedMacros: item.excludedMacros,
      excludedEnvironments: item.excludedEnvironments,
      includedMacros: item.includedMacros,
      replacement: typeof replacement === 'string' ? replacement : () => false
    }
    if (typeof replacement !== 'string') {
      const others = byTrigger.get(triggerKey(definition)) ?? []
      const seen = callTrigger(definition, variables)
      definition.replacement = (match, context) => {
        let result: string | false | null
        if (visual) {
          const { from, to } = context.state.selection.main
          result = call(replacement.fn, {
            kind: 'visual',
            selection: context.state.sliceDoc(from, to),
            trigger: seen
          })
        } else {
          // The match as the pattern found it, in the text before the cursor.
          const { index, input, groups } = match as Partial<RegExpExecArray>
          result = call(replacement.fn, {
            kind: 'match',
            groups: [...match],
            named: groups ? { ...groups } : undefined,
            index: typeof index === 'number' ? index : 0,
            input: typeof input === 'string' ? input : (match[0] ?? ''),
            trigger: seen
          })
        }
        return result ?? fallbackFill(others, match, context)
      }
    }
    if (compileSnippets([definition], variables).length === 0) {
      broken.push(index)
      return
    }
    definitions.push(definition)
  })
  return { definitions, broken }
}

/**
 * The trigger as LaTeX Suite gives it to a function in `this.trigger`: a
 * pattern with the snippet variables filled in, but not tied to the end of
 * the text as the pattern that matches is, or the text itself.
 */
function callTrigger(definition: SnippetDefinition, variables: Record<string, string>): CallTrigger {
  const { trigger, options } = definition
  if (typeof trigger === 'string' && !options.includes('r')) return trigger
  const source = (trigger instanceof RegExp ? trigger.source : trigger).replace(
    /\$\{(\w+)\}/g,
    (whole, name: string) => variables[name] ?? whole
  )
  return { source, flags: trigger instanceof RegExp ? trigger.flags : '' }
}

/** What a trigger is matched as, to tell when two snippets have the same one. */
function triggerKey(definition: SnippetDefinition): string {
  const { trigger, options } = definition
  if (trigger instanceof RegExp) return `pattern:${trigger.source}`
  return options.includes('r') ? `pattern:${trigger}` : `text:${trigger}`
}

/**
 * The snippets that come with the app that the user's own leave in use: a
 * snippet of the user's replaces every one that comes with the app for the
 * same trigger.
 */
export function builtInsBeside(
  user: readonly SnippetDefinition[],
  builtIns: readonly SnippetDefinition[]
): SnippetDefinition[] {
  const taken = new Set(user.map(triggerKey))
  return builtIns.filter((definition) => !taken.has(triggerKey(definition)))
}
