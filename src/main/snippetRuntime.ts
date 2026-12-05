import { types } from 'node:util'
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
    var names = ['excludedMacros', 'excludedEnvironments', 'includedMacros']
    for (var n = 0; n < names.length; n++) {
      var listed = item[names[n]]
      if (!Array.isArray(listed)) continue
      var kept = []
      for (var k = 0; k < listed.length; k++) if (typeof listed[k] === 'string') kept.push(listed[k])
      entry[names[n]] = kept
    }
    out.push(entry)
  }
  return JSON.stringify(out)
})()`

/**
 * Calls a kept function with arguments built inside the context from JSON.
 * As in LaTeX Suite, `this` is the snippet, whose `trigger` is the pattern
 * with the snippet variables filled in, and a match has its named groups.
 */
const CALL = `globalThis.__call = function (index, json) {
  try {
    var args = JSON.parse(json)
    var trigger = args.trigger
    if (trigger !== null && typeof trigger === 'object') trigger = new RegExp(trigger.source, trigger.flags)
    var self = { trigger: trigger, replacement: globalThis.__functions[index] }
    var result
    if (args.kind === 'visual') result = globalThis.__functions[index].call(self, args.selection)
    else {
      var match = args.groups.slice()
      match.index = args.index
      match.input = args.input
      match.groups = args.named
      result = globalThis.__functions[index].call(self, match)
    }
    return typeof result === 'string' ? result : false
  } catch (e) {
    return null
  }
}`

/** An exception, as text read inside the context. */
interface Failure {
  name: string
  message: string
  stack: string
}

/**
 * Describes the exception in `__thrown` as JSON. It runs inside the context
 * under the time limit, because reading an object that the code threw can
 * run more of that code, such as a getter that never returns.
 */
const DESCRIBE = `(function () {
  var e = globalThis.__thrown
  globalThis.__thrown = undefined
  try {
    if (e !== null && (typeof e === 'object' || typeof e === 'function')) {
      var name = e.name, message = e.message, stack = e.stack
      return JSON.stringify({
        name: typeof name === 'string' ? name : 'Error',
        message: String(message),
        stack: typeof stack === 'string' ? stack : ''
      })
    }
    return JSON.stringify({ name: 'Error', message: String(e), stack: '' })
  } catch (x) {
    return JSON.stringify({ name: 'Error', message: 'an error that cannot be read', stack: '' })
  }
})()`

/**
 * Runs `code`, statements that may run the user's code, in the context.
 * Gives what it threw, read inside the context, or null. A syntax error
 * and running out of time are thrown, as errors of the app's own.
 */
function runGuarded(
  context: vm.Context,
  code: string,
  options: { filename?: string; lineOffset?: number; timeout: number }
): Failure | null {
  // `try` shares the code's first line, so that its line numbers stay as they are.
  const script = new vm.Script(`globalThis.__thrown = undefined; try { ${code}\n; 'done' } catch (e) { globalThis.__thrown = e; 'thrown' }`, {
    filename: options.filename,
    lineOffset: options.lineOffset
  })
  const outcome: unknown = script.runInContext(context, { timeout: options.timeout })
  if (outcome !== 'thrown') return null
  return JSON.parse(textFrom(context, DESCRIBE, options.timeout)) as Failure
}

/**
 * Reads text that code in the context built, under the time limit. Anything
 * but text is refused unread, since even turning it into text runs its code.
 */
function textFrom(context: vm.Context, expression: string, timeout: number): string {
  const guarded = `(function () { try { var v = ${expression}; return typeof v === 'string' ? v : null } catch (e) { return null } })()`
  const value: unknown = vm.runInContext(guarded, context, { timeout })
  if (typeof value !== 'string') throw new Error('the snippets changed what the app reads back')
  return value
}

function lineOf(failure: Failure | Error, file = FILE): number | null {
  const found = new RegExp(`${file.replace('.', '\\.')}:(\\d+)`).exec(failure.stack ?? '')
  return found ? Number(found[1]) : null
}

function messageOf(failure: Failure | Error): string {
  return `${failure.name}: ${failure.message}`
}

/*
 * Only errors of Node's own get out of the context: a syntax error found
 * before the code runs, and the end of the time limit. Whatever the code
 * throws is caught inside it.
 */
function isTimeout(error: unknown): boolean {
  return types.isNativeError(error) && (error as { code?: unknown }).code === 'ERR_SCRIPT_EXECUTION_TIMEOUT'
}

function hostError(error: unknown): Error {
  return types.isNativeError(error) ? error : new Error('unknown error')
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
    const failure = runGuarded(context, `globalThis.__snippets = ${snippetExpression(source)}`, {
      filename: FILE,
      lineOffset: -1,
      timeout: READ_TIMEOUT
    })
    if (failure) return { ...none, problems: [{ kind: 'syntax', line: lineOf(failure), detail: messageOf(failure) }] }
  } catch (error) {
    if (isTimeout(error)) return { ...none, problems: [{ kind: 'timeout' }] }
    const failure = hostError(error)
    return { ...none, problems: [{ kind: 'syntax', line: lineOf(failure), detail: messageOf(failure) }] }
  }

  let raw: string
  try {
    const failure = runGuarded(context, `globalThis.__serialized = ${SERIALIZE}`, { timeout: READ_TIMEOUT })
    if (failure) return { ...none, problems: [{ kind: 'syntax', line: null, detail: messageOf(failure) }] }
    raw = textFrom(context, 'globalThis.__serialized', READ_TIMEOUT)
    vm.runInContext(CALL, context)
  } catch (error) {
    if (isTimeout(error)) return { ...none, problems: [{ kind: 'timeout' }] }
    return { ...none, problems: [{ kind: 'syntax', line: null, detail: messageOf(hostError(error)) }] }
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
      return typeof result === 'string' || result === null ? result : false
    } catch {
      // Out of time; nothing the code made reaches here.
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
  const fail = (failure: Failure | Error, timeout = false): ReturnType<typeof parseVariables> => {
    const line = lineOf(failure, 'snippet-variables.js')
    const detail = timeout ? 'timeout' : messageOf(failure)
    return { variables: {}, problem: { kind: 'variables', detail: line === null ? detail : `${line}: ${detail}` } }
  }
  try {
    vm.runInContext(REQUIRE, context)
    const failure = runGuarded(context, `globalThis.__variables = ${snippetExpression(text)}`, {
      filename: 'snippet-variables.js',
      lineOffset: -1,
      timeout: READ_TIMEOUT
    })
    if (failure) return fail(failure)
    const reading = runGuarded(
      context,
      `globalThis.__read = (function () {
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
      { timeout: READ_TIMEOUT }
    )
    if (reading) return fail(reading)
    raw = textFrom(context, 'globalThis.__read', READ_TIMEOUT)
  } catch (error) {
    return fail(hostError(error), isTimeout(error))
  }
  const result = JSON.parse(raw) as { error?: string; variables?: Record<string, string> }
  if (result.error !== undefined || !result.variables) {
    return { variables: {}, problem: { kind: 'variables', detail: result.error ?? 'not an object' } }
  }
  const variables: Record<string, string> = {}
  for (const [key, value] of Object.entries(result.variables)) variables[key.replace(/^\$\{(.*)\}$/, '$1')] = value
  return { variables, problem: null }
}
