import { recordRun } from './exercises/facts'
import { parser as pythonParser } from '@lezer/python'
import { nativeLanguage } from '../../shared/nativeKernel'
import { commentChange } from './editor/editorKeymap'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { isolateHistory } from '@codemirror/commands'
import { useSyncExternalStore } from 'react'
import { COMPILER_STANDARDS, compilerStandard, isNotebookAction, withCompilerStandard } from '../../shared/languageMenu'
import type { MenuLanguage } from '../../shared/languageMenu'
import { baseName, parentDir, splitExtension } from '../../shared/paths'
import { EDITING_MODES, editingStyle, isReadingMode } from '../../shared/settings'
import type { EditingMode } from '../../shared/settings'
import { TABLE_CHANGES } from '../../shared/tableFormat'
import type { TableChange } from '../../shared/tableFormat'
import { toggleBreakpoint } from './editor/breakpointGutter'
import { breakpoints, debuggable } from './run/breakpoints'
import { debugSource } from './run/runs'
import { javaLookup } from '../../shared/javaDocs'
import { javaSnippet, javaSnippetPath, unwrapJava } from '../../shared/javaSnippet'
import { javaEntry, javaSteps, jshellStep } from '../../shared/java'
import { isJShellScript } from '../../shared/run'
import { formatEntry } from '../../shared/formatting'
import { applyFormat, applyFormatById } from './editor/formatting'
import { codeBlockAt, continuationPrefix } from './editor/codeRun'
import type { CodeBlock } from './editor/codeRun'
import { cjkSpacingChange } from './editor/cjkSpacing'
import { fileKind } from './editor/languages'
import { cellStyle, setMode } from './editor/modes'
import { inTableRow, tableEdit } from './editor/tableCommands'
import {
  documentInPanel,
  documentText,
  editDocument,
  editorViewAt,
  focusedEditorAt,
  statusOf
} from './editor/registry'
import { lookUpDocs as lookUpOffline, openDocs as openOffline } from './docs/docs'
import { describeError } from './errors'
import { notices, openPath, toasts } from './fileOps'
import { t } from './i18n'
import { buildOf, stopBuild } from './latex/builds'
import { exportScript } from './notebook/export'
import { activeNotebookLanguage } from './statusDetails'
import { notebookCommand } from './notebook/commands'
import { showInPdf } from './latex/sync'
import { javaFile, saveForRun, showPanel } from './run/runs'
import { getSettings, updateSettings } from './settings'
import {
  closeTerminal,
  consolePrompt,
  cursorLine,
  getTerminals,
  newTerminal,
  selectTerminal,
  terminalAlive,
  typeInto
} from './terminal/terminals'

/**
 * What the items of the language menus do in the page: see
 * `shared/languageMenu.ts` for the menus themselves.
 */

/** Where a command is to act: the file in front, its tab and the open folder. */
export interface CommandTarget {
  path: string | null
  tabId: string | null
  /** The absolute path of the open folder. */
  root: string | null
}

/** The language menu that belongs to a file, if it has one. */
export function menuLanguageOf(path: string | null): MenuLanguage | null {
  if (path === null) return null
  if (/\.ipynb$/i.test(path)) return 'notebook'
  // C and C++ share syntax support, but have separate standards, snippets and references.
  if (isC(path)) return 'c'
  const kind = fileKind(path)
  return kind === 'text' ? null : kind
}

const isWindows = window.stemma.platform === 'win32'
const isMac = window.stemma.platform === 'darwin'

/** A word for the shell, in quotes where it needs them. Single quotes work in sh, zsh and PowerShell. */
export function quote(word: string): string {
  if (/^[\w@%+=:,./\\-]+$/.test(word)) return word
  return isWindows ? `'${word.replace(/'/g, "''")}'` : `'${word.replace(/'/g, "'\\''")}'`
}

/** A program to start, at the start of a command. PowerShell runs a quoted path only after `&`. */
export function program(word: string): string {
  const quoted = quote(word)
  return isWindows && quoted !== word ? `& ${quoted}` : quoted
}

function python(pythonPath = getSettings().pythonPath.trim()): string {
  return program(pythonPath || (isWindows ? 'python' : 'python3'))
}

const isC = (path: string): boolean => /\.c$/i.test(path)

function compiler(path: string): string {
  const settings = getSettings()
  if (isC(path)) return program(settings.cCompiler.trim() || (isMac ? 'clang' : 'gcc'))
  return program(settings.cppCompiler.trim() || (isMac ? 'clang++' : 'g++'))
}

/** Where a compiled program goes: a temporary folder, so that it does not clutter the notes. */
function binaryFor(path: string): string {
  const stem = splitExtension(baseName(path)).stem.replace(/[^\w-]/g, '_') || 'program'
  return isWindows ? `"$env:TEMP\\stemma-${stem}.exe"` : `"\${TMPDIR:-/tmp}/stemma-${stem}"`
}

/** Runs `run` only if `first` worked, in the user's shell. */
function andThen(first: string, run: string): string {
  return isWindows ? `${first}; if ($?) { ${run} }` : `${first} && ${run}`
}

function compileAndRun(path: string, extraFlags: string): string {
  const binary = binaryFor(path)
  const settings = getSettings()
  const flags = [(isC(path) ? settings.cFlags : settings.cppFlags).trim(), extraFlags].filter(Boolean).join(' ')
  // C is named as C, since compilers take `.C` for C++, and linked with its math library, which
  // Windows compilers keep in the C runtime instead.
  const source = isC(path) && !/\.c$/.test(path) ? `-x c ${quote(baseName(path))}` : quote(baseName(path))
  const libraries = isC(path) && !isWindows ? ' -lm' : ''
  const compile = `${compiler(path)} ${flags} ${source} -o ${binary}${libraries}`
  return andThen(compile, isWindows ? `& ${binary}` : binary)
}

async function terminalCommand(path: string): Promise<string | null> {
  if (fileKind(path) !== 'java') return defaultCommand(path)
  const home = (await window.stemma.run.tools()).java.path
  if (!home) throw new Error(t('java.missing'))
  if (isJShellScript(path)) {
    const step = jshellStep(home, './' + baseName(path), getSettings().javaClasspath.trim(), isWindows)
    return [program(step.command), ...step.args.map(quote)].join(' ')
  }
  const src = await javaFile(path)
  let entry = javaEntry(src, path)
  if (src.entries.length > 1) {
    const choice = await window.stemma.showContextMenu(src.entries.map((id) => ({ id, label: id })))
    if (!choice) return null
    entry = choice
  }
  const sourcePath = src.root === parentDir(path) ? '.' : src.packageName.split('.').map(() => '..').join('/')
  const out = '$stemmaClasses'
  const steps = javaSteps({
    home, file: './' + baseName(path), out, sourcePath, windows: isWindows, action: 'run',
    main: [src.packageName, entry].filter(Boolean).join('.'), libraries: getSettings().javaClasspath.trim()
  })
  const command = steps.map(({ command, args }) => [program(command), ...args.map((arg) => {
    if (!arg.startsWith(out)) return quote(arg)
    const suffix = arg.slice(out.length)
    if (isWindows) return suffix ? '(' + out + ' + ' + quote(suffix) + ')' : out
    return '"' + out + '"' + (suffix ? quote(suffix) : '')
  })].join(' '))
  const run = andThen(command[0], command[1])
  return isWindows
    ? '& { $stemmaClasses = Join-Path ([IO.Path]::GetTempPath()) ([IO.Path]::GetRandomFileName()); [void](New-Item -Type Directory -Path $stemmaClasses -ErrorAction Stop); try { ' + run + ' } finally { Remove-Item -LiteralPath $stemmaClasses -Recurse -Force } }'
    : '(stemmaClasses=$(mktemp -d) && trap \'rm -rf -- "$stemmaClasses"\' EXIT && ' + run + ')'
}

/** The command that runs a file in a terminal, from the file's folder. */
export function defaultCommand(path: string): string | null {
  const name = quote(baseName(path))
  switch (fileKind(path)) {
    case 'python':
      return `${python()} ${name}`
    case 'cpp':
      return compileAndRun(path, '')
    default:
      return null
  }
}

// ---------------------------------------------------------------------------
// Asking for a command
// ---------------------------------------------------------------------------

export interface CommandPrompt {
  title: string
  hint: string
  value: string
  submit(command: string): void
  /** The text of the button that submits it, "Run" unless given. */
  action?: string
}

let prompt: CommandPrompt | null = null
const promptListeners = new Set<() => void>()

function setPrompt(next: CommandPrompt | null): void {
  prompt = next
  for (const listener of [...promptListeners]) listener()
}

/** Asks for a line of text in the prompt box, as for a number to go to from the status bar. */
export function openPrompt(next: CommandPrompt): void {
  setPrompt(next)
}

export function closePrompt(): void {
  setPrompt(null)
}

/** The command being asked for, if any. */
export function usePrompt(): CommandPrompt | null {
  return useSyncExternalStore(
    (listener) => {
      promptListeners.add(listener)
      return () => promptListeners.delete(listener)
    },
    () => prompt
  )
}

const COMMAND_KEY = 'stemma.runCommand:'

// ---------------------------------------------------------------------------
// Terminals
// ---------------------------------------------------------------------------

/** The terminal that runs files, kept for the next run. */
let runTerminal: number | null = null

function absoluteDir(root: string, path: string): string {
  const dir = parentDir(path)
  return dir ? `${root}/${dir}` : root
}

/** Types a command into the run terminal, from the folder of `path`. */
async function runInTerminal(target: CommandTarget, path: string, command: string): Promise<void> {
  if (!target.root) return
  if (!await saveForRun(path)) return
  const dir = absoluteDir(target.root, path)
  const cd = isWindows ? `Set-Location -LiteralPath ${quote(dir)}` : `cd ${quote(dir)}`
  if (terminalAlive(runTerminal)) {
    selectTerminal(runTerminal)
    showPanel('terminal')
    // Ends a program that may still be running, so that the command is not typed into it.
    typeInto(runTerminal, '\x03')
    await new Promise((resolve) => setTimeout(resolve, 120))
    typeInto(runTerminal, `${isWindows ? `${cd}; ${command}` : andThen(cd, command)}\r`)
    return
  }
  runTerminal = await newTerminal(parentDir(path))
  if (runTerminal !== null) typeInto(runTerminal, `${command}\r`)
}

async function waitFor(check: () => boolean, ms: number): Promise<boolean> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (check()) return true
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return check()
}

/** Each assignment starts in its own folder, even with a shared interpreter. */
async function pythonPrompt(root: string, path: string, pythonPath: string, choose: boolean): Promise<number | null> {
  const folder = parentDir(path)
  const tabs = getTerminals().tabs.filter(
    (tab) => tab.exitCode === null && tab.repl?.root === root && tab.repl.pythonPath === pythonPath
  )
  let tab = tabs.find((candidate) => candidate.repl?.folder === folder)
  if (choose) {
    if (!tabs.length) {
      notices.publish(t('langMenu.python.noSession'))
      return null
    }
    const choice = await window.stemma.showContextMenu(tabs.map(({ id, repl }) => ({
      id: String(id), label: repl?.folder || '.', checked: id === tab?.id
    })))
    tab = tabs.find((candidate) => String(candidate.id) === choice)
    if (!tab || !terminalAlive(tab.id)) return null
  }
  if (tab) {
    selectTerminal(tab.id)
    showPanel('terminal')
    return tab.id
  }
  return newTerminal(folder, { root, pythonPath, folder })
}

/** A dedicated PTY never falls back to a system shell after /exit. */
const jshells = new Map<string, number>()
let javaQueue = Promise.resolve()
function sendToJShell(root: string | null, path: string, code?: string): Promise<void> {
  if (!root) return Promise.resolve()
  const settings = getSettings()
  const key = JSON.stringify([root, parentDir(path), settings.javaHome, settings.javaClasspath])
  const send = javaQueue.then(async () => {
    let id = jshells.get(key) ?? null
    if (!terminalAlive(id)) {
      id = await newTerminal(parentDir(path), 'jshell')
      if (id === null) return
      jshells.set(key, id)
    } else {
      selectTerminal(id)
      showPanel('terminal')
    }
    if (!code) return
    const terminal = id
    if (!await waitFor(() => /^jshell>\s*$/.test(cursorLine(terminal).trim()), 15000)) {
      notices.publish(t('java.notReady'))
      return
    }
    // Keep the selection together, including multi-line statements and methods.
    // JLine's quoted-insert keeps tabs literal instead of requesting completion.
    typeInto(terminal, code.replace(/\t/g, '\x16\t').replace(/\r?\n/g, '\r') + '\r')
    if (code.trim()) recordRun('run:jshell', path)
  })
  javaQueue = send.catch(() => undefined)
  return send
}

// Keep sessions from different folders, runtimes and standards independent.
const consoleKernels = new Map<string, string>()
const consoles = new Map<string, { id: number; lastPrompt?: string }>()
let consoleQueue = Promise.resolve()

function nativeConsole(root: string | null, path: string, action: string, code?: string): Promise<void> {
  if (!root) return Promise.resolve()
  const settings = getSettings()
  const python = settings.nativeKernelPython.trim() || settings.pythonPath.trim()
  const language = isC(path) ? 'c' : 'cpp'
  const folder = parentDir(path)
  const key = JSON.stringify([root, folder, language, python])
  const send = consoleQueue.then(async () => {
    let kernel = consoleKernels.get(key)
    if (!kernel || action === 'native-choose') {
      const specs = (await window.stemma.kernel.specs()).filter((spec) => nativeLanguage(spec.language) === language)
      if (!specs.length) return notices.publish(t('native.noConsole'))
      const selected = specs.length === 1 ? specs[0].name : await window.stemma.showContextMenu(specs.map((spec) => ({
        id: spec.name, label: [spec.display, spec.provider].filter(Boolean).join(' — '), checked: kernel === spec.name
      })))
      if (!selected || !specs.some((spec) => spec.name === selected)) return
      kernel = selected
      consoleKernels.set(key, kernel)
    }
    const session = JSON.stringify([key, kernel])
    const previous = consoles.get(session)
    if (previous && action === 'native-restart') closeTerminal(previous.id)
    let tab = previous
    if (!tab || !terminalAlive(tab.id)) {
      const id = await newTerminal(folder, { language, kernel, root, python })
      if (id === null) return
      tab = { id }
      consoles.set(session, tab)
    } else {
      selectTerminal(tab.id)
      showPanel('terminal')
    }
    if (!code) return
    const current = tab
    const ready = (): boolean => {
      const prompt = consolePrompt(current.id)
      return !terminalAlive(current.id) || (prompt !== null && prompt !== current.lastPrompt)
    }
    await waitFor(ready, 15000)
    const prompt = consolePrompt(current.id)
    if (!terminalAlive(current.id) || !prompt || prompt === current.lastPrompt) return notices.publish(t('native.notReady'))
    // Reject embedded terminal controls, including a forged end-of-paste escape.
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(code)) return notices.publish(t('native.controls'))
    current.lastPrompt = prompt
    typeInto(current.id, '\x1b[200~' + code.replace(/\r\n?/g, '\n').trimEnd() + '\x1b[201~\r')
  })
  consoleQueue = send.catch(() => undefined)
  return send
}

/** Sends the selected code, or the line at the cursor, to the language prompt. */
async function runSelection(root: string | null, path: string, choose = false): Promise<void> {
  let code = ''
  editDocument(path, (state) => {
    const { from, to } = state.selection.main
    code = from === to ? state.doc.lineAt(from).text : state.sliceDoc(from, to)
    return null
  })
  if (fileKind(path) === 'cpp') return code.trim() ? nativeConsole(root, path, 'send', code) : undefined
  if (fileKind(path) === 'java') return code.trim() ? sendToJShell(root, path, code.trimEnd()) : undefined
  // Common indentation is taken away, as Python wants a statement at the start of the line.
  const lines = code.split('\n')
  const indent = Math.min(...lines.filter((line) => line.trim()).map((line) => /^[ \t]*/.exec(line)?.[0].length ?? 0))
  const selected = lines.map((line) => line.slice(Number.isFinite(indent) ? indent : 0)).join('\n').replace(/\s+$/, '')
  await openPythonPrompt(root, path, selected, choose)
}

/** Queue prompt requests in order, keeping the interpreter selected at the time of each command. */
async function openPythonPrompt(root: string | null, path: string, code?: string, choose = false): Promise<void> {
  if (!root || code === '') return
  const pythonPath = getSettings().pythonPath.trim()
  const send = pythonQueue.then(async () => {
    // ConPTY may report a submitted exit() after the next editor command.
    // Retry only a finished default session, never an explicitly chosen one.
    for (let attempt = 0; attempt < 2; attempt++) {
      const id = await pythonPrompt(root, path, pythonPath, choose)
      if (id === null || code === undefined) return
      const tab = () => getTerminals().tabs.find((candidate) => candidate.id === id)
      const ready = () => tab()?.terminal.buffer.active.cursorX === 4 && /^>>> ?$/.test(cursorLine(id))
      const partial = () => /^(?:\.\.\.|>>> \S)/.test(cursorLine(id)) && !/^>>> (exit|quit)\(\)\s*$/.test(cursorLine(id))
      await waitFor(() => ready() || !terminalAlive(id) || partial(), 8000)
      if (terminalAlive(id) && ready()) {
        // A fast second selection can see the previous command being echoed
        // and mistake it for unfinished manual input. Let xterm consume the
        // line break first. Some ConPTY redraws only move the cursor.
        let echoed = false
        const subscription = tab()?.terminal.onLineFeed(() => { echoed = true })
        try {
          sendToPython(id, code)
          await waitFor(() => echoed || !terminalAlive(id), 1500)
        } finally {
          subscription?.dispose()
        }
        return
      }
      if (choose || tab()?.exitCode == null) break
    }
    notices.publish(t('langMenu.python.busy'))
  })
  pythonQueue = send.catch(() => undefined)
  await send
}

let pythonQueue: Promise<void> = Promise.resolve()

/**
 * Sends code to the Python prompt. Code of several lines goes as one line
 * that runs it, since how a prompt takes pasted lines differs between
 * Python versions: 3.13 and later indent by themselves and need the block
 * ended in their own way.
 */
function sendToPython(id: number, code: string): void {
  // A plain line is typed as it is, so that the prompt shows the value of an expression.
  if (!code.includes('\n') && !/^(for|while|if|with|def|class|try|async)\b/.test(code)) {
    typeInto(id, `${code}\r`)
    return
  }
  // A JSON string is also a Python string.
  typeInto(id, `exec(compile(${JSON.stringify(code + '\n')}, "<selection>", "exec"))\r`)
}

// ---------------------------------------------------------------------------
// Editing
// ---------------------------------------------------------------------------

async function formatFile(path: string, language: 'python' | 'cpp' | 'java', quiet = false): Promise<void> {
  if (isJShellScript(path)) return
  const text = documentText(path)
  if (text === null) return
  const formatted = await formatWith(language, text, path, quiet)
  if (formatted === null) return
  // Typing while the formatter ran would be lost.
  if (documentText(path) !== text) return
  // As an edit of the user's, so that Undo takes it back.
  if (formatted.text !== text) editDocument(path, (state) => replaceChange(state, formatted.text, quiet))
  if (!quiet) toasts.publish(t('langMenu.format.done', { tool: formatted.tool }))
}

/**
 * The code formatted, or null after saying why it could not be. `path` is
 * where the formatter looks for its settings, such as pyproject.toml or
 * .clang-format. Quietly, a formatter that is not installed says nothing.
 */
export async function formatWith(
  language: 'python' | 'cpp' | 'java',
  text: string,
  path: string,
  quiet: boolean
): Promise<{ text: string; tool: string } | null> {
  try {
    if (language === 'java') {
      const result = await (await import('./editor/javaFormatting')).formatJava(path, text)
      if (result === null && !quiet) notices.publish(t('java.serverMissing'))
      return result === null ? null : { text: result, tool: 'JDT LS' }
    }
    const result = await window.stemma.code.format(language, text, path)
    if (result.ok) return result
    if (result.tool === null) {
      if (!quiet) notices.publish(t('langMenu.format.missing', { tools: result.message }))
    } else {
      notices.publish(t('langMenu.format.failed', { tool: result.tool, message: result.message.split('\n').slice(0, 6).join('\n') }))
    }
  } catch (error) {
    notices.publish(describeError(error))
  }
  return null
}

/** Keep quote/list prefixes, and apply an asynchronous format to exactly the editor that requested it. */
export async function formatBlock(path: string, target?: { view: EditorView; block: CodeBlock; current(): boolean }): Promise<void> {
  const view = target?.view ?? editorViewAt(path)
  if (!view || view.state.readOnly) return
  const { doc, selection } = view.state
  const found = target?.block ?? codeBlockAt(view.state, selection.main.head)
  if (found === null || found.language === null) {
    toasts.publish(t('format.noBlock'))
    return
  }
  const language = found.language === 'c' ? 'cpp' : found.language
  const extension = { python: 'py', cpp: 'cpp', c: 'c', java: 'java' }[found.language]
  const dir = parentDir(path)
  // A name beside the note, so that the formatter finds the settings of its folder.
  const place = `${dir === '' ? '' : `${dir}/`}stemma-code-block.${extension}`
  const unit = language === 'java' ? javaSnippet(found.code.trimEnd()) : null
  const result = await formatWith(language, unit?.text ?? found.code, unit ? javaSnippetPath(path + '.format', found.codeLine, unit.file) : place, false)
  if (!result || !view.dom.isConnected || view.state.readOnly || view.state.doc !== doc ||
      !view.state.selection.eq(selection) || (target ? !target.current() : view !== editorViewAt(path))) return
  const code = unit?.wrapped ? unwrapJava(result.text) : result.text.replace(/\n+$/, '')
  if (code === null) return
  if (`${code}\n` === found.code) {
    toasts.publish(t('langMenu.format.done', { tool: result.tool }))
    return
  }
  const fence = doc.line(found.fenceLine)
  const continued = continuationPrefix(found.prefix)
  const lines = code.split('\n').map((line) => (line === '' ? continued.trimEnd() : continued + line))
  const lastCode = found.codeLine + found.code.replace(/\n$/, '').split('\n').length - 1
  const hasCode = found.code !== ''
  const from = hasCode ? doc.line(found.codeLine).from : fence.to
  const to = hasCode ? doc.line(Math.min(lastCode, doc.lines)).to : fence.to
  view.dispatch({
    changes: { from, to, insert: (hasCode ? '' : '\n') + lines.join('\n') },
    annotations: isolateHistory.of('full'), userEvent: 'input.format'
  })
  toasts.publish(t('langMenu.format.done', { tool: result.tool }))
}

/**
 * Formats the file in front: a whole Python or C++ file, or in a note the
 * code block that holds the cursor.
 */
export function formatCodeIn(path: string | null): void {
  if (path === null) return
  const kind = fileKind(path)
  if (kind === 'python' || kind === 'cpp' || kind === 'java') void formatFile(path, kind)
  else if (kind === 'markdown') void formatBlock(path)
  else toasts.publish(t('format.notCode'))
}

/**
 * What Cmd+S does before saving, as the settings ask: formats a Python or
 * C++ file, or puts spaces between Chinese and Latin text in a note.
 */
export async function beforeSave(path: string): Promise<void> {
  const kind = fileKind(path)
  const settings = getSettings()
  if ((kind === 'python' || kind === 'cpp' || kind === 'java') && settings.formatOnSave) await formatFile(path, kind, true)
  if (kind === 'markdown' && settings.cjkSpacingOnSave) editDocument(path, (state) => cjkSpacingChange(state, true))
}

/** The change that turns the editor's text into `next`, touching only the part that differs. */
function replaceChange(state: EditorState, next: string, onSave: boolean): TransactionSpec | null {
  const current = state.doc.toString()
  if (current === next) return null
  let start = 0
  const shorter = Math.min(current.length, next.length)
  while (start < shorter && current.charCodeAt(start) === next.charCodeAt(start)) start++
  let currentEnd = current.length
  let nextEnd = next.length
  while (currentEnd > start && nextEnd > start && current.charCodeAt(currentEnd - 1) === next.charCodeAt(nextEnd - 1)) {
    currentEnd--
    nextEnd--
  }
  return {
    changes: { from: start, to: currentEnd, insert: next.slice(start, nextEnd) },
    userEvent: onSave ? 'format.save' : 'input.format'
  }
}

const HEADER_EXTENSIONS = ['.h', '.hpp', '.hh', '.hxx']
const SOURCE_EXTENSIONS = ['.cpp', '.cc', '.cxx', '.c']

async function switchHeader(path: string): Promise<void> {
  const { stem, extension } = splitExtension(baseName(path))
  const isHeader = HEADER_EXTENSIONS.includes(extension.toLowerCase())
  const wanted = isHeader ? SOURCE_EXTENSIONS : HEADER_EXTENSIONS
  const dir = parentDir(path)
  const entries = await window.stemma.fs.list(dir).catch(() => [])
  for (const candidate of wanted) {
    const match = entries.find((entry) => entry.kind === 'file' && entry.name.toLowerCase() === (stem + candidate).toLowerCase())
    if (match) {
      openPath(match.path)
      return
    }
  }
  notices.publish(t('langMenu.cpp.noCounterpart', { name: `${stem}${isHeader ? '.cpp' : '.h'}` }))
}

// ---------------------------------------------------------------------------
// Documentation
// ---------------------------------------------------------------------------

function openUrl(url: string): void {
  window.open(url, '_blank', 'noopener')
}

const NAME_PATTERNS = {
  java: /[\p{ID_Start}_$][\p{ID_Continue}$.]*/gu,
  python: /[A-Za-z_][\w.]*/g,
  cpp: /[A-Za-z_][\w:]*/g,
  latex: /[A-Za-z][\w-]*/g
} as const

/** The dotted name at the cursor, such as `np.linspace`, or the selection. */
export function docsNameAt(state: EditorState, language: keyof typeof NAME_PATTERNS): string {
  const { from, to } = state.selection.main
  if (from !== to) return to - from > 200 ? '' : state.sliceDoc(from, to).trim()
  const line = state.doc.lineAt(from)
  const at = from - line.from
  let name = ''
  for (const match of line.text.matchAll(NAME_PATTERNS[language])) {
    if (match.index <= at && at <= match.index + match[0].length) name = match[0]
  }
  return language === 'python' ? name.replace(/\.$/, '') : name
}

function nameAtCursor(path: string, language: keyof typeof NAME_PATTERNS): string {
  let name = ''
  editDocument(path, (state) => {
    name = docsNameAt(state, language)
    return null
  })
  return name
}

/**
 * Shows the documentation of `name`: offline for Python, C and C++, where
 * `code` is the code it is used in, with its imports; texdoc for LaTeX.
 */
export function lookUpName(name: string, language: 'python' | 'c' | 'cpp' | 'java' | 'latex', code = ''): void {
  if (!name) {
    notices.publish(t('langMenu.docs.noName'))
    return
  }
  if (language === 'latex') {
    void texdoc(name)
    return
  }
  // The offline documentation, which also asks an installed package about its own names.
  lookUpOffline(language === 'java' ? javaLookup(name, code) : language === 'python' ? resolvePythonName(name, code) : name, language)
}

/** A name with the alias of its module spelled out, as `np.linspace` gives `numpy.linspace`. */
export function resolvePythonName(name: string, code: string): string {
  const [head, ...rest] = name.split('.')
  // Later imports in this document shadow earlier aliases.
  const imports: string[] = []
  pythonParser.parse(code).iterate({ enter(node) {
    if (node.name === 'ImportStatement') {
      imports.push(code.slice(node.from, node.to).replace(/#[^\n]*/g, '').replace(/\\?\r?\n/g, ' '))
      return false
    }
  } })
  for (const line of imports.reverse()) {
    const match = /^\s*(?:from\s+([\w.]+)\s+)?import\s+([^#]+)/.exec(line)
    if (!match) continue
    for (const part of match[2].replace(/[()]/g, '').split(',').reverse()) {
      const [original, alias] = part.trim().split(/\s+as\s+/)
      if ((alias ?? original) === head && /^[\w.]+$/.test(original)) {
        return [match[1], original, ...rest].filter(Boolean).join('.')
      }
    }
  }
  return name
}

async function lookUpDocs(path: string, language: MenuLanguage): Promise<void> {
  switch (language) {
    case 'java':
      lookUpName(nameAtCursor(path, 'java'), 'java', documentText(path) ?? '')
      return
    case 'python':
      lookUpName(nameAtCursor(path, 'python'), 'python', documentText(path) ?? '')
      return
    case 'c':
    case 'cpp':
      lookUpOffline(nameAtCursor(path, 'cpp'), language)
      return
    case 'latex': {
      const name = nameAtCursor(path, 'latex')
      if (!name) {
        notices.publish(t('langMenu.docs.noName'))
        return
      }
      await texdoc(name)
      return
    }
    case 'markdown':
      openDocs('markdown')
      return
    case 'notebook': {
      const current = activeNotebookLanguage(path)
      const state = editorViewAt(path)?.state
      if (!state) return openDocs(current)
      if (current === 'python') {
        const before = focusedEditorAt(path)?.precedingCode?.() ?? ''
        const code = before + '\n' + state.sliceDoc(0, state.selection.main.to)
        return lookUpName(docsNameAt(state, 'python'), 'python', code)
      }
      lookUpName(docsNameAt(state, current === 'c' ? 'cpp' : current), current, state.doc.toString())
      return
    }
  }
}

async function texdoc(name: string): Promise<void> {
  const opened = await window.stemma.code.texdoc(name).catch(() => false)
  // Without TeX Live's texdoc, the same documentation is online.
  if (!opened) openUrl(`https://texdoc.org/serve/${encodeURIComponent(name)}/0`)
}

export function openDocs(language: MenuLanguage): void {
  // Python, Java, C and C++ have their documentation offline; Markdown and LaTeX on the web.
  if (language === 'python' || language === 'notebook') return openOffline({ language: 'python' })
  if (language === 'java' || language === 'cpp' || language === 'c') return openOffline({ language })
  openUrl(
    {
      markdown: 'https://help.obsidian.md/Editing+and+formatting/Basic+formatting+syntax',
      latex: 'https://www.overleaf.com/learn'
    }[language]
  )
}

// ---------------------------------------------------------------------------
// The commands
// ---------------------------------------------------------------------------

/** Carries out a command of a language menu, or 'docs-lookup' and 'docs-open'. */
export function languageCommand(command: string, target: CommandTarget): void {
  void run(command, target).catch((error: unknown) => notices.publish(describeError(error)))
}

async function run(command: string, target: CommandTarget): Promise<void> {
  const { path } = target
  const [, action = command, ...rest] = command.startsWith('lang:') ? command.split(':') : ['', command]
  const argument = rest.join(':')
  const language = menuLanguageOf(path)

  // Commands that need no file.
  switch (action) {
    case 'open-url':
      if (/^https:\/\//.test(argument)) openUrl(argument)
      return
    case 'java-jdk': {
      const choices = await window.stemma.run.choices('java')
      const current = getSettings().javaHome
      const chosen = await window.stemma.showContextMenu([
        { id: 'auto', label: t('langMenu.python.auto'), checked: !current },
        ...choices.map((jdk) => ({ id: jdk.path, label: jdk.version + ' — ' + jdk.path, checked: current === jdk.path }))
      ])
      if (chosen) await updateSettings({ javaHome: chosen === 'auto' ? '' : chosen })
      if (!choices.length) notices.publish(t('java.missing'))
      return
    }
    case 'python':
      await updateSettings({ pythonPath: argument })
      toasts.publish(argument ? t('langMenu.python.chosen', { python: argument }) : t('langMenu.python.autoChosen'))
      return
    case 'std': {
      if ((language !== 'c' && language !== 'cpp') || !COMPILER_STANDARDS[language].includes(argument)) return
      const key = language === 'c' ? 'cFlags' : 'cppFlags'
      const flags = getSettings()[key]
      if (compilerStandard(flags) !== argument) await updateSettings({ [key]: withCompilerStandard(flags, argument) })
      return
    }
    case 'toggle-format-bar':
      await updateSettings({ formatBar: !getSettings().formatBar })
      return
    case 'tex-engine':
      if (argument === 'tectonic') await updateSettings({ texTool: 'tectonic' })
      else if (argument === 'pdflatex' || argument === 'xelatex' || argument === 'lualatex') {
        await updateSettings({ texTool: 'latexmk', texEngine: argument })
      }
      return
    case 'tex-build-on-save':
      await updateSettings({ texBuildOnSave: !getSettings().texBuildOnSave })
      return
    case 'texdoc':
      await texdoc(argument)
      return
    case 'tex-log':
      showPanel('latex')
      return
  }

  if (path === null || language === null) return
  if (language === 'notebook' && (action === 'insert' || action === 'table' || action === 'cell-style')) {
    const document = target.tabId ? documentInPanel(target.tabId) : undefined
    if (!document || document.path !== path || !document.active?.()) return
    document.editMarkdownCell?.((state) => {
      if (action === 'insert' && argument !== 'md.drawing') return applyFormatById(state, argument, 'markdown')
      if (action === 'table' && (TABLE_CHANGES as readonly string[]).includes(argument)) {
        if (!inTableRow(state)) notices.publish(t('langMenu.md.table.none'))
        return tableEdit(state, argument as TableChange)
      }
      const mode = EDITING_MODES.find((choice) => choice === argument)
      if (action === 'cell-style' && mode && !isReadingMode(mode)) state.facet(cellStyle)[0]?.setStyle(editingStyle(mode))
      return null
    })
    return
  }
  switch (action) {
    case 'nb':
      if (isNotebookAction(argument) && !notebookCommand(argument, target.tabId, path)) {
        if (argument === 'export-python') await exportScript(path)
        else notices.publish(t('langMenu.nb.noCell'))
      }
      return
    case 'insert': {
      const kind = fileKind(path)
      const entry = formatEntry(argument)
      const stem = splitExtension(baseName(path)).stem
      if (argument === 'java.program' && entry?.action.kind === 'insert' && /^[\p{ID_Start}_][\p{ID_Continue}]*$/u.test(stem)) {
        const action = { ...entry.action, template: entry.action.template.replace('class Main', 'class ' + stem) }
        editDocument(path, (state) => applyFormat(state, { ...entry, action }, kind))
      } else editDocument(path, (state) => applyFormatById(state, argument, kind))
      return
    }
    case 'mode':
      if (target.tabId && (EDITING_MODES as readonly string[]).includes(argument)) setMode(target.tabId, argument as EditingMode)
      return
    case 'toggle-comment':
      editDocument(path, commentChange)
      return
    case 'table': {
      if (language !== 'markdown' || !(TABLE_CHANGES as readonly string[]).includes(argument)) return
      let found = true
      editDocument(path, (state) => {
        found = inTableRow(state)
        return tableEdit(state, argument as TableChange)
      })
      if (!found) toasts.publish(t('langMenu.md.table.none'))
      return
    }
    case 'format':
      if (language === 'python' || language === 'java' || language === 'cpp' || language === 'c') await formatFile(path, language === 'c' ? 'cpp' : language)
      return
    case 'run-terminal': {
      const commandLine = await terminalCommand(path)
      if (commandLine) await runInTerminal(target, path, commandLine)
      return
    }
    case 'run-command': {
      const fallback = await terminalCommand(path)
      if (!fallback) return
      setPrompt({
        title: t('langMenu.prompt.runTitle', { name: baseName(path) }),
        hint: t('langMenu.prompt.runHint'),
        value: localStorage.getItem(COMMAND_KEY + path) ?? fallback,
        submit: (line) => {
          localStorage.setItem(COMMAND_KEY + path, line)
          void runInTerminal(target, path, line)
        }
      })
      return
    }
    case 'python-interactive':
      await runInTerminal(target, path, `${python()} -i ${quote(baseName(path))}`)
      return
    case 'pytest':
      await runInTerminal(target, path, `${python()} -m pytest ${quote(baseName(path))}`)
      return
    case 'python-choose-session':
      if (language === 'python') await runSelection(target.root, path, true)
      return
    case 'run-selection':
      await runSelection(target.root, path)
      return
    case 'native-open':
    case 'native-choose':
    case 'native-restart':
      if (language === 'cpp' || language === 'c') await nativeConsole(target.root, path, action)
      return
    case 'jshell':
      await sendToJShell(target.root, path)
      return
    case 'python-repl':
      await openPythonPrompt(target.root, path)
      return
    case 'pip-install':
      setPrompt({
        title: t('langMenu.prompt.pipTitle'),
        hint: t('langMenu.prompt.pipHint'),
        value: `${python()} -m pip install `,
        submit: (line) => void runInTerminal(target, path, line)
      })
      return
    case 'toggle-breakpoint':
    case 'clear-breakpoints':
    case 'debug-line': {
      const line = statusOf(path)?.line
      if (!line || !debuggable(path)) return notices.publish(t('debug.source'))
      if (action === 'toggle-breakpoint') toggleBreakpoint(path, line)
      else if (action === 'clear-breakpoints') breakpoints.update(path, [])
      else await debugSource(path, line)
      return
    }
    case 'run-debug':
      await runInTerminal(target, path, compileAndRun(path, '-g -O0'))
      return
    case 'run-sanitize':
      await runInTerminal(target, path, compileAndRun(path, '-g -O0 -fsanitize=address,undefined -fno-omit-frame-pointer'))
      return
    case 'switch-header':
      await switchHeader(path)
      return
    case 'tex-stop': {
      const build = buildOf(path)
      if (build?.running) stopBuild(build.root)
      return
    }
    case 'tex-sync':
      await showInPdf(path, statusOf(path)?.line ?? 1)
      return
    case 'docs-lookup':
      await lookUpDocs(path, language)
      return
    case 'docs-open':
      openDocs(language === 'notebook' ? activeNotebookLanguage(path) : language)
      return
  }
}
