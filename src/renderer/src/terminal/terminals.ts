import type { TerminalMode } from '../../../shared/terminal'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import type { ITheme } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { useSyncExternalStore } from 'react'
import { describeError } from '../errors'
import { notices } from '../fileOps'
import { t } from '../i18n'
import { showPanel } from '../run/runs'
import { isDarkTheme, subscribeTheme } from '../theme'
import { terminalWriter } from './output'

/**
 * The terminals in the panel below the editors. Each keeps its screen while
 * another is shown or the panel is closed; it ends when its shell exits or
 * when it is closed.
 */

export interface TerminalTab {
  id: number
  title: string
  /** For prompts opened by Stemma. An empty pythonPath means automatic selection. */
  repl?: { root: string; pythonPath: string }
  /** The shell's exit code once it has ended. */
  exitCode: number | null
  terminal: Terminal
  write: (data: string, drawn?: () => void) => void
  fit: FitAddon
  /** The element the terminal draws in, moved into the panel while shown. */
  element: HTMLDivElement
  opened: boolean
}

interface TerminalState {
  tabs: TerminalTab[]
  active: number | null
}

let state: TerminalState = { tabs: [], active: null }
const listeners = new Set<() => void>()

function set(next: TerminalState): void {
  state = next
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getTerminals(): TerminalState {
  return state
}

export function useTerminals(): TerminalState {
  return useSyncExternalStore(subscribe, getTerminals)
}

function tabOf(id: number): TerminalTab | undefined {
  return state.tabs.find((tab) => tab.id === id)
}

const isMac = window.stemma.platform === 'darwin'

/** The sixteen colors of xterm, in the order of the --ansi-N variables. */
const ANSI_NAMES = [
  'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
  'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite'
] as const

/**
 * The colors of the terminal, taken from the app's own in the light or dark
 * look and its color theme; the sixteen program colors are those of notebook
 * output (--ansi-0 to --ansi-15), chosen to read on the theme's paper.
 */
function theme(): ITheme {
  const style = getComputedStyle(document.documentElement)
  const color = (name: string, fallback: string): string => style.getPropertyValue(name).trim() || fallback
  const dark = isDarkTheme()
  const ansi = Object.fromEntries(
    ANSI_NAMES.flatMap((name, i) => {
      const value = style.getPropertyValue(`--ansi-${i}`).trim()
      return value ? [[name, value]] : []
    })
  )
  return {
    background: color('--surface', dark ? '#232221' : '#ffffff'),
    foreground: color('--text', dark ? '#e8e6e1' : '#24231f'),
    cursor: color('--accent', '#3565c9'),
    cursorAccent: color('--surface', '#ffffff'),
    selectionBackground: color('--selection', 'rgba(53, 101, 201, 0.22)'),
    ...ansi
  }
}

/** What the terminal's colors were last taken from: the look and the theme's CSS. */
const themeKey = (): string =>
  `${isDarkTheme()}:${document.querySelector('style[data-stemma="color-theme"]')?.textContent ?? ''}`

let themedBy = themeKey()
subscribeTheme(() => {
  // After theme.ts has put the new colors in place.
  queueMicrotask(() => {
    if (themeKey() === themedBy) return
    themedBy = themeKey()
    for (const tab of state.tabs) tab.terminal.options.theme = theme()
  })
})

window.stemma.terminal.onEvent((event) => {
  const tab = tabOf(event.id)
  if (event.kind === 'data') {
    // Told once drawn, so that a program that prints without end waits for the screen.
    const drawn = (): void => window.stemma.terminal.ack(event.id, event.data.length)
    if (tab) tab.write(event.data, drawn)
    else drawn()
    return
  }
  if (!tab) return
  tab.write(`\r\n\x1b[2m${t('terminal.exited', { code: String(event.code) })}\x1b[0m\r\n`)
  set({ ...state, tabs: state.tabs.map((other) => (other.id === tab.id ? { ...other, exitCode: event.code } : other)) })
})

/** Copy and paste with the keys of the platform; everything else goes to the shell. */
function clipboardKeys(terminal: Terminal) {
  return (event: KeyboardEvent): boolean => {
    if (event.type !== 'keydown') return true
    const copy = isMac ? event.metaKey && event.key === 'c' : event.ctrlKey && event.shiftKey && event.key === 'C'
    const paste = isMac ? event.metaKey && event.key === 'v' : event.ctrlKey && event.shiftKey && event.key === 'V'
    if (copy && terminal.hasSelection()) {
      void navigator.clipboard.writeText(terminal.getSelection())
      return false
    }
    if (paste) {
      event.preventDefault()
      void navigator.clipboard.readText().then((text) => terminal.paste(text))
      return false
    }
    return true
  }
}

/**
 * Starts a new terminal in the open folder, or in its folder `cwd`, and
 * shows it. Resolves to its id, or null if it could not start.
 */
export async function newTerminal(cwd?: string, prompt?: TerminalTab['repl'] | TerminalMode): Promise<number | null> {
  const mode = prompt === 'jshell' || (prompt && 'kernel' in prompt) ? prompt : undefined
  const repl = prompt && prompt !== 'jshell' && 'pythonPath' in prompt ? prompt : undefined
  showPanel('terminal')
  const style = getComputedStyle(document.documentElement)
  const terminal = new Terminal({
    fontFamily: style.getPropertyValue('--font-mono').trim() || 'monospace',
    fontSize: 13,
    lineHeight: 1.2,
    cursorBlink: true,
    scrollback: 5000,
    allowProposedApi: false,
    macOptionIsMeta: false,
    theme: theme()
  })
  const fit = new FitAddon()
  terminal.loadAddon(fit)
  terminal.attachCustomKeyEventHandler(clipboardKeys(terminal))
  const element = document.createElement('div')
  element.className = 'terminal-screen'

  let created: { id: number; title: string }
  try {
    created = await window.stemma.terminal.create(80, 24, cwd, mode)
  } catch (error) {
    terminal.dispose()
    notices.publish(t('terminal.failed', { message: describeError(error) }))
    return null
  }
  const { id } = created
  terminal.onData((data) => window.stemma.terminal.write(id, data))
  terminal.onResize(({ cols, rows }) => window.stemma.terminal.resize(id, cols, rows))
  const write = window.stemma.platform === 'win32' ? terminal.write.bind(terminal) : terminalWriter(terminal)
  const tab: TerminalTab = { id, title: created.title, repl, exitCode: null, terminal, write, fit, element, opened: false }
  set({ tabs: [...state.tabs, tab], active: id })
  return id
}

/** Whether a terminal is still there and its shell has not ended. */
export function terminalAlive(id: number | null): id is number {
  const tab = id === null ? undefined : tabOf(id)
  return tab !== undefined && tab.exitCode === null
}

/** Types text into a terminal's shell, as if from the keyboard. */
export function typeInto(id: number, text: string): void {
  window.stemma.terminal.write(id, text)
}

/** The line of a terminal's screen that the cursor is on. */
export function cursorLine(id: number): string {
  const buffer = tabOf(id)?.terminal.buffer.active
  if (!buffer) return ''
  return buffer.getLine(buffer.baseY + buffer.cursorY)?.translateToString(true) ?? ''
}

// Only paste into an empty prompt requesting bracketed paste, never into
// stdin or the continuation line of a definition the user is typing.
export function consolePrompt(id: number): string | null {
  const terminal = tabOf(id)?.terminal
  if (!terminal?.modes.bracketedPasteMode) return null
  const line = cursorLine(id)
  if (terminal.buffer.active.cursorX > line.length + 1) return null
  return /^In \[(\d+)\]:\s*$/.exec(line)?.[1] ?? null
}

/** Shows a terminal, or starts one if there is none. */
export function showTerminal(): void {
  if (state.tabs.length === 0) void newTerminal()
  else showPanel('terminal')
}

export function selectTerminal(id: number): void {
  if (state.active !== id && tabOf(id)) set({ ...state, active: id })
}

/** Ends a terminal's shell and removes it. */
export function closeTerminal(id: number): void {
  const index = state.tabs.findIndex((tab) => tab.id === id)
  if (index < 0) return
  const tab = state.tabs[index]
  window.stemma.terminal.kill(id)
  tab.terminal.dispose()
  tab.element.remove()
  const tabs = state.tabs.filter((other) => other.id !== id)
  const active =
    state.active === id ? (tabs[Math.min(index, tabs.length - 1)]?.id ?? null) : state.active
  set({ tabs, active })
}

/** Puts a terminal's screen into `host`, the first time by opening it there. */
export function attachTerminal(tab: TerminalTab, host: HTMLElement): void {
  if (tab.element.parentElement !== host) host.append(tab.element)
  if (!tab.opened) {
    tab.terminal.open(tab.element)
    tab.opened = true
  }
  fitTerminal(tab)
}

/** Sizes a shown terminal to its place, and tells the shell. */
export function fitTerminal(tab: TerminalTab): void {
  if (!tab.opened || !tab.element.isConnected || tab.element.clientWidth === 0) return
  try {
    tab.fit.fit()
  } catch {
    // Not measurable yet.
  }
}
