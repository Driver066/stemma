/**
 * Running code: a Python, C or C++ file, or a code block in a note. The
 * main process starts the programs; this module holds what both sides need
 * to agree on, and the parts that can be worked out without a process.
 */

export type RunLanguage = 'java' | 'python' | 'cpp' | 'c'

/** How each language is named to the user. */
export const LANGUAGE_NAMES: Record<RunLanguage, string> = { java: 'Java', python: 'Python', cpp: 'C++', c: 'C' }

/** `run` runs the program; `check` only looks for mistakes in the code. */
export type RunAction = 'run' | 'check'

export type RunSource =
  /** A file of the workspace, run from the folder it is in. */
  | { kind: 'file'; path: string; breakpoints?: number[] }
  /**
   * A code block of a note, run from the note's folder. `line` is the line
   * of the note, counted from 1, that holds the block's first line of code.
   */
  | { kind: 'block'; note: string; line: number; code: string; helpers?: import('./javaSnippet').JavaBlock[] }
  /** The code of the scratchpad's code draft, run from the open folder. */
  | { kind: 'draft'; code: string }

export interface RunRequest {
  cppProfile?: import('./cppProfiles').CppProfile
  javaRoot?: string
  language: RunLanguage
  action: RunAction
  source: RunSource
}

/** The program that runs or compiles code of a language, as found on this computer. */
export interface ToolInfo {
  /** The command as configured or found, such as "python3". */
  command: string
  /** Where it is, or null if it could not be found. */
  path: string | null
  /** The first line of what it says about its version. */
  version: string | null
}

/** An installation that the settings offer for a language. */
export interface ToolChoice {
  path: string
  /** The first line of what it says about its version. */
  version: string
  /** Where it comes from, such as `conda: base`, when that is not plain from its path. */
  label?: string
  /** Other paths of the same program, such as `python3` beside `python3.12`. */
  aliases: string[]
}

export interface RunTools {
  java: ToolInfo
  python: ToolInfo
  cpp: ToolInfo
  c: ToolInfo
}

export type RunEvent =
  /** A run began. `commands` are shown so that it is clear what ran. */
  | { kind: 'start'; id: number; request: RunRequest; title: string }
  /** A step of the run, such as compiling, as the command line it runs. */
  | { kind: 'step'; id: number; command: string }
  /** The program itself has started and can receive input. */
  | { kind: 'ready'; id: number; debugger?: import('./debugger').DebuggerName }
  /** Text successfully written to the program's stdin, including any line breaks. */
  | { kind: 'input'; id: number; text: string }
  | { kind: 'output'; id: number; stream: 'stdout' | 'stderr'; text: string; fromJdb?: boolean }
  /** A message from Stemma itself about the run, already in the interface language. */
  | { kind: 'note'; id: number; text: string; tone: 'info' | 'success' | 'error' }
  /**
   * The run is over. `code` is the program's exit code, or null if it was
   * stopped, ended by a signal, or never started.
   */
  | { kind: 'end'; id: number; code: number | null; stopped: boolean; ms: number }

/** The name a code block's code is saved under while it runs. */
export const BLOCK_FILE: Record<RunLanguage, string> = {
  java: 'StemmaBlock.java',
  python: 'block.py',
  cpp: 'block.cpp',
  c: 'block.c'
}

/** The name the code draft's code is saved under while it runs. */
export const DRAFT_FILE: Record<RunLanguage, string> = {
  java: 'StemmaDraft.java',
  python: 'draft.py',
  cpp: 'draft.cpp',
  c: 'draft.c'
}

export const isJShellScript = (path: string): boolean => /\.jsh$/i.test(path)

/** What language a file is run as, from its name, or null if it cannot be run. */
export function runLanguageOfFile(path: string): RunLanguage | null {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return null
  const extension = name.slice(dot + 1).toLowerCase()
  if (extension === 'java' || extension === 'jsh') return 'java'
  if (extension === 'py') return 'python'
  if (extension === 'cpp' || extension === 'cc' || extension === 'cxx') return 'cpp'
  if (extension === 'c') return 'c'
  return null
}

/** What language a code block is run as, from the word after its fence, or null. */
export function runLanguageOfFence(info: string): RunLanguage | null {
  const word = info.trim().split(/[\s{]/)[0].toLowerCase()
  if (word === 'java') return 'java'
  if (word === 'python' || word === 'py' || word === 'python3') return 'python'
  if (word === 'cpp' || word === 'c++' || word === 'cc' || word === 'cxx') return 'cpp'
  if (word === 'c') return 'c'
  return null
}

/**
 * Splits compiler options as a shell would for simple cases: on spaces,
 * keeping text in single or double quotes together.
 */
export function splitArguments(text: string): string[] {
  const args: string[] = []
  let current = ''
  let quote: string | null = null
  let started = false
  for (const char of text) {
    if (quote) {
      if (char === quote) quote = null
      else current += char
    } else if (char === '"' || char === "'") {
      quote = char
      started = true
    } else if (/\s/.test(char)) {
      if (started) args.push(current)
      current = ''
      started = false
    } else {
      current += char
      started = true
    }
  }
  if (started) args.push(current)
  return args
}

/**
 * Python code that reports the first syntax error of a file without running
 * it: only the error, as Python shows it, and not where in this code it was found.
 */
export const PYTHON_CHECK =
  'import sys, traceback\n' +
  'with open(sys.argv[1], "rb") as file:\n' +
  '    source = file.read()\n' +
  'try:\n' +
  '    compile(source, sys.argv[2], "exec", dont_inherit=True)\n' +
  'except (SyntaxError, ValueError) as error:\n' +
  '    sys.stderr.write("".join(traceback.format_exception_only(type(error), error)))\n' +
  '    sys.exit(1)\n'

export interface Step {
  command: string
  args: string[]
}

/**
 * The commands for a run, in order. `file` is the code to run, as the
 * commands should name it; `binary` is where a compiled program goes; and
 * `shownName` is how a syntax check names the file in its messages.
 */
export function runSteps(options: {
  language: Exclude<RunLanguage, 'java'>
  action: RunAction
  tool: string
  file: string
  shownName: string
  binary: string
  cppFlags: string
  /** The options for compiling C. */
  cFlags?: string
  /** Whether C programs link the math library with `-lm`; yes unless the compiler has none. */
  mathLibrary?: boolean
  /** A folder where the compiler also looks for `#include "..."` files. */
  extraSources?: string[]
  includeDir?: string
}): Step[] {
  const { language, action, tool, file, binary } = options
  if (language === 'python') {
    return action === 'run'
      ? [{ command: tool, args: ['-u', file] }]
      : [{ command: tool, args: ['-c', PYTHON_CHECK, file, options.shownName] }]
  }
  const flags = [
    ...splitArguments(language === 'c' ? (options.cFlags ?? '') : options.cppFlags),
    ...(options.includeDir ? ['-iquote', options.includeDir] : [])
  ]
  // C programs that use <math.h> need its library, which C++ links by itself.
  const libraries = language === 'c' && options.mathLibrary !== false ? ['-lm'] : []
  // Named as C where its name says otherwise, as `.C` does to compilers. Only
  // where needed: clang warns that the language given goes unused otherwise.
  const source = language === 'c' && !/\.c$/.test(file) ? ['-x', 'c', file] : [file]
  if (language === 'cpp' && options.extraSources) source.push(...options.extraSources)
  return action === 'run'
    ? [
        { command: tool, args: [...flags, ...source, '-o', binary, ...libraries] },
        { command: binary, args: [] }
      ]
    : [{ command: tool, args: [...flags, '-fsyntax-only', ...source] }]
}

/** A command line as it can be shown, with arguments that need it quoted. */
export function showCommand(step: Step): string {
  const quote = (arg: string): string => {
    if (arg.includes('\n')) return '…'
    return /^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", `'\\''`)}'`
  }
  return [step.command, ...step.args].map(quote).join(' ')
}

/** A place in a file that a line of output points at. */
export interface OutputLocation {
  /** Where the place is mentioned in the text, so that it can be made a link. */
  from: number
  to: number
  file: string
  line: number
  column?: number
  javaPackage?: string
}

/**
 * Finds the places in the code that a line of output from Python or a C++
 * compiler names, such as `File "a.py", line 3` or `a.cpp:3:5: error`.
 */
export function findLocations(text: string): OutputLocation[] {
  const found: OutputLocation[] = []
  // Not `File "<string>"` and the like, which name no file.
  const python = /File "([^"<\n][^"\n]*)", line (\d+)/g
  for (const match of text.matchAll(python)) {
    found.push({
      from: match.index,
      to: match.index + match[0].length,
      file: match[1],
      line: Number(match[2])
    })
  }
  const javaFrame = /\bat (?:[\w.]+\/)?([\p{ID_Continue}.$]+)\.[^(\s]+\(([^():\n/\\]+\.java):(\d+)\)/gu
  for (const match of text.matchAll(javaFrame)) {
    const from = match.index + match[0].lastIndexOf('(') + 1
    const pkg = match[1].split('.').slice(0, -1).join('/')
    found.push({ from, to: match.index + match[0].length - 1, file: match[2], line: Number(match[3]), javaPackage: pkg })
  }
  const compiler = /^([^\s:][^:\n]*):(\d+):(?:(\d+):)? (?:fatal error|error|warning|note|错误|警告|注)/gm
  for (const match of text.matchAll(compiler)) {
    const end = match.index + match[1].length + 1 + match[2].length + (match[3] ? match[3].length + 1 : 0)
    found.push({
      from: match.index,
      to: end,
      file: match[1],
      line: Number(match[2]),
      ...(match[3] ? { column: Number(match[3]) } : {})
    })
  }
  return found.sort((a, b) => a.from - b.from)
}
