import vm from 'node:vm'

/**
 * Running a regular expression that the user wrote without letting it hang
 * the app. A pattern like `(a+)+$` can backtrack for minutes on one line;
 * a single `exec` cannot be cancelled from JavaScript, but a script that a
 * `vm` context runs is stopped once its time is up, regex and all.
 */

/** How long one file's matching may take, in milliseconds. */
export const REGEX_BUDGET_MS = 1000

/** The regular expression took longer than its time allows. */
export class RegexTooSlow extends Error {
  constructor() {
    super('The regular expression takes too long to match.')
    this.name = 'RegexTooSlow'
  }
}

const sandbox: { run: (() => unknown) | null } = { run: null }
const context = vm.createContext(sandbox)
const script = new vm.Script('run()')

/** What `work` gives, or RegexTooSlow thrown when it runs past `budget`. */
export function bounded<T>(work: () => T, budget = REGEX_BUDGET_MS): T {
  sandbox.run = work
  try {
    return script.runInContext(context, { timeout: budget }) as T
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT') throw new RegexTooSlow()
    throw error
  } finally {
    sandbox.run = null
  }
}
