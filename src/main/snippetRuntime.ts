import vm from 'node:vm'
import type { SnippetCall, SnippetData, SnippetProblem } from '../shared/userSnippets'

/**
 * Reads snippets written as JavaScript, as LaTeX Suite does, and runs their
 * replacement functions.
 *
 * The code is the user's own, but it runs in a context of its own with
 * nothing from the app in it: no `require`, no `process`, and only text
 * passes in and out, so that it cannot reach the app's objects. Code
 * generation from strings is off and every call has a time limit.
 */

const FILE = 'snippets.js'
const READ_TIMEOUT = 1000
const CALL_TIMEOUT = 100

/** Turns the array into plain data inside the context, keeping the functions there. */
const SERIALIZE = `(function () {
  var list = globalThis.__snippets
  var functions = []
  globalThis.__functions = functions
  if (!Array.isArray(list)) return 'null'
  var out = []
  for (var i = 0; i < list.length; i++) {
    var item = list[i]
    if (item === null || typeof item !== 'object') { out.push({ error: 'entry' }); continue }
    var entry = {}
    var trigger = item.trigger
    if (typeof trigger === 'string') entry.trigger = trigger
    else if (trigger instanceof RegExp) entry.trigger = { source: trigger.source, flags: trigger.flags }
    else { out.push({ error: 'trigger' }); continue }
    var replacement = item.replacement
    if (typeof replacement === 'string') entry.replacement = replacement
    else if (typeof replacement === 'function') { entry.replacement = { fn: functions.length }; functions.push(replacement) }
    else { out.push({ error: 'replacement' }); continue }
    if (item.options !== undefined && typeof item.options !== 'string') { out.push({ error: 'options' }); continue }
    entry.options = item.options === undefined ? '' : item.options
    if (typeof item.priority === 'number' && isFinite(item.priority)) entry.priority = item.priority
    if (typeof item.description === 'string') entry.description = item.description
    if (typeof item.flags === 'string') entry.flags = item.flags
    out.push(entry)
  }
  return JSON.stringify(out)
})()`

/** Calls a kept function with arguments built inside the context from JSON. */
const CALL = `globalThis.__call = function (index, json) {
  var args = JSON.parse(json)
  var result
  if (args.kind === 'visual') result = globalThis.__functions[index](args.selection)
  else {
    var match = args.groups.slice()
    match.index = args.index
    match.input = args.input
    result = globalThis.__functions[index](match)
  }
  return typeof result === 'string' ? result : false
}`

function lineOf(error: unknown, file = FILE): number | null {
  // An error thrown inside the context is not an Error of this one.
  const stack = typeof error === 'object' && error !== null ? String((error as { stack?: unknown }).stack ?? '') : ''
  const found = new RegExp(`${file.replace('.', '\\.')}:(\\d+)`).exec(stack)
  return found ? Number(found[1]) : null
}

function messageOf(error: unknown): string {
  if (error instanceof Error || (typeof error === 'object' && error !== null && 'message' in error)) {
    const { name, message } = error as { name?: unknown; message?: unknown }
    return `${typeof name === 'string' ? name : 'Error'}: ${String(message)}`
  }
  return String(error)
}

function isTimeout(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'ERR_SCRIPT_EXECUTION_TIMEOUT'
  )
}

const EXPORT = /^[ \t]*export[ \t]+default[ \t]+/m

/**
 * The text of a snippets file as one expression for the list. A file can
 * be the list itself, as LaTeX Suite keeps it in its settings, or a module
 * whose `export default` is the list; code after the list in a module, such
 * as handlers that LaTeX Suite offers, is not run.
 */
export function snippetExpression(text: string): string {
  const source = text.replace(/^\uFEFF/, '')
  if (EXPORT.test(source)) return `(function () {\n${source.replace(EXPORT, 'return ')}\n})()`
  return `(\n${source.replace(/;\s*$/, '')}\n)`
}

/** Stands in for `require`, which a module may call: every name gives something that does nothing. */
const REQUIRE = `globalThis.require = function () {
  var inert = new Proxy(function () {}, {
    get: function () { return inert },
    apply: function () { return undefined }
  })
  return inert
}`

export interface SnippetRuntime {
  snippets: SnippetData[]
  problems: SnippetProblem[]
  /**
   * Runs replacement function `index`: its text, false when it declines,
   * or null when it fails, for example because it needs something of
   * Obsidian's that is not here.
   */
  call(index: number, args: SnippetCall): string | false | null
}

export function loadSnippets(source: string): SnippetRuntime {
  const none: SnippetRuntime = { snippets: [], problems: [], call: () => null }
  if (source.trim() === '') return none

  const context = vm.createContext(Object.create(null), {
    name: 'snippets',
    codeGeneration: { strings: false, wasm: false },
    microtaskMode: 'afterEvaluate'
  })
  try {
    vm.runInContext(REQUIRE, context)
    // The file starts on the second line, so lines are counted from -1.
    new vm.Script(`globalThis.__snippets = ${snippetExpression(source)}`, {
      filename: FILE,
      lineOffset: -1
    }).runInContext(context, { timeout: READ_TIMEOUT })
  } catch (error) {
    if (isTimeout(error)) return { ...none, problems: [{ kind: 'timeout' }] }
    return { ...none, problems: [{ kind: 'syntax', line: lineOf(error), detail: messageOf(error) }] }
  }

  let raw: string
  try {
    raw = vm.runInContext(SERIALIZE, context, { timeout: READ_TIMEOUT }) as string
    vm.runInContext(CALL, context, { timeout: READ_TIMEOUT })
  } catch (error) {
    if (isTimeout(error)) return { ...none, problems: [{ kind: 'timeout' }] }
    return { ...none, problems: [{ kind: 'syntax', line: null, detail: messageOf(error) }] }
  }
  if (raw === 'null') return { ...none, problems: [{ kind: 'notArray' }] }

  const snippets: SnippetData[] = []
  const problems: SnippetProblem[] = []
  const entries = JSON.parse(raw) as (SnippetData | { error: 'entry' | 'trigger' | 'replacement' | 'options' })[]
  entries.forEach((entry, index) => {
    if ('error' in entry) problems.push({ kind: 'entry', index, field: entry.error })
    else snippets.push(entry)
  })

  const call = (index: number, args: SnippetCall): string | false | null => {
    try {
      const result: unknown = vm.runInContext(
        `__call(${Math.trunc(index)}, ${JSON.stringify(JSON.stringify(args))})`,
        context,
        { timeout: CALL_TIMEOUT }
      )
      return typeof result === 'string' ? result : false
    } catch {
      return null
    }
  }
  return { snippets, problems, call }
}

/**
 * Reads snippet variables written as LaTeX Suite writes them: an object
 * such as `{"${GREEK}": "alpha|beta"}`, as JSON or as a module whose
 * `export default` is the object. Gives them by name, without `${` and `}`.
 */
export function parseVariables(text: string): { variables: Record<string, string>; problem: SnippetProblem | null } {
  if (text.trim() === '') return { variables: {}, problem: null }
  const context = vm.createContext(Object.create(null), {
    name: 'snippet variables',
    codeGeneration: { strings: false, wasm: false },
    microtaskMode: 'afterEvaluate'
  })
  let raw: string
  try {
    vm.runInContext(REQUIRE, context)
    new vm.Script(`globalThis.__variables = ${snippetExpression(text)}`, {
      filename: 'snippet-variables.js',
      lineOffset: -1
    }).runInContext(context, { timeout: READ_TIMEOUT })
    raw = vm.runInContext(
      `(function () {
        var v = globalThis.__variables
        if (v === null || typeof v !== 'object' || Array.isArray(v)) return JSON.stringify({ error: 'not an object' })
        var out = {}
        var keys = Object.keys(v)
        for (var i = 0; i < keys.length; i++) {
          if (typeof v[keys[i]] !== 'string') return JSON.stringify({ error: keys[i] + ' is not text' })
          out[keys[i]] = v[keys[i]]
        }
        return JSON.stringify({ variables: out })
      })()`,
      context,
      { timeout: READ_TIMEOUT }
    ) as string
  } catch (error) {
    const line = lineOf(error, 'snippet-variables.js')
    const detail = isTimeout(error) ? 'timeout' : messageOf(error)
    return { variables: {}, problem: { kind: 'variables', detail: line === null ? detail : `${line}: ${detail}` } }
  }
  const result = JSON.parse(raw) as { error?: string; variables?: Record<string, string> }
  if (result.error !== undefined || !result.variables) {
    return { variables: {}, problem: { kind: 'variables', detail: result.error ?? 'not an object' } }
  }
  const variables: Record<string, string> = {}
  for (const [key, value] of Object.entries(result.variables)) variables[key.replace(/^\$\{(.*)\}$/, '$1')] = value
  return { variables, problem: null }
}
