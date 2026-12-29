import type { MessageKey } from './i18n'

/**
 * Every keyboard shortcut of the app, in one table: the menu bar takes its
 * keys from here, the settings list them from here, and a test checks that
 * the manual names each one. A new shortcut is added here first.
 *
 * Keys are written as words: `Mod` is Cmd on a Mac and Ctrl elsewhere,
 * `Ctrl` is Control everywhere, `Alt` is Option on a Mac. A range such as
 * `1–6` stands for each of the digits.
 */

export type Key = string

/** Keyboard navigation of the Windows and Linux title bar. macOS owns its system menu. */
export const TITLE_MENU_KEY = 'F10'

export type ShortcutGroup = 'files' | 'editing' | 'math' | 'running' | 'latex' | 'notebooks' | 'browser'

export const SHORTCUT_GROUPS: { group: ShortcutGroup; label: MessageKey }[] = [
  { group: 'files', label: 'shortcuts.group.files' },
  { group: 'editing', label: 'shortcuts.group.editing' },
  { group: 'math', label: 'shortcuts.math' },
  { group: 'running', label: 'menu.run' },
  { group: 'latex', label: 'tex.title' },
  { group: 'notebooks', label: 'shortcuts.group.notebooks' },
  { group: 'browser', label: 'settings.browser' }
]

export interface Shortcut {
  id: string
  group: ShortcutGroup
  label: MessageKey
  /** Each way to press it, as shown. */
  keys: Key[][]
  /** The ways a Mac presses it, where they differ. */
  mac?: Key[][]
  /**
   * Who answers the keys: the menu bar, wherever the focus is ('app'), the
   * editor while it has the focus ('editor'), or a part of the window of
   * its own, such as a notebook or the browser ('other').
   */
  where: 'app' | 'editor' | 'other'
  /** For a shortcut the menu bar answers: which of the ways it takes, by index. */
  menu?: number
}

export const SHORTCUTS: readonly Shortcut[] = [
  // Files and the window
  { id: 'new-file', group: 'files', label: 'menu.newFile', keys: [['Mod', 'N']], where: 'app', menu: 0 },
  { id: 'new-window', group: 'files', label: 'menu.newWindow', keys: [['Shift', 'Mod', 'N']], where: 'app', menu: 0 },
  { id: 'open-folder', group: 'files', label: 'menu.openFolder', keys: [['Mod', 'O']], where: 'app', menu: 0 },
  { id: 'command-palette', group: 'files', label: 'menu.commandPalette', keys: [['Shift', 'Mod', 'P']], where: 'app', menu: 0 },
  { id: 'quick-open', group: 'files', label: 'menu.goToFile', keys: [['Mod', 'P']], where: 'app', menu: 0 },
  { id: 'search-contents', group: 'files', label: 'menu.searchContents', keys: [['Shift', 'Mod', 'F']], where: 'app', menu: 0 },
  { id: 'replace-in-files', group: 'files', label: 'menu.replaceInFiles', keys: [['Shift', 'Mod', 'H']], where: 'app', menu: 0 },
  { id: 'save', group: 'files', label: 'menu.save', keys: [['Mod', 'S']], where: 'app', menu: 0 },
  { id: 'settings', group: 'files', label: 'menu.settings', keys: [['Mod', ',']], where: 'app', menu: 0 },
  { id: 'toggle-sidebar', group: 'files', label: 'menu.toggleSidebar', keys: [['Mod', '\\']], where: 'app', menu: 0 },
  {
    id: 'sidebar-panel',
    group: 'files',
    label: 'shortcuts.sidebarPanels',
    keys: [['Ctrl', 'Shift', '1–9']],
    // Shift and a digit make another character on a Mac, which its menus would not match.
    mac: [['Ctrl', 'Mod', '1–9']],
    where: 'app',
    menu: 0
  },
  { id: 'toggle-drafts', group: 'files', label: 'menu.toggleDrafts', keys: [['Alt', 'Mod', '\\']], where: 'app', menu: 0 },
  { id: 'open-view', group: 'files', label: 'menu.openView', keys: [['Alt', 'Mod', 'S']], where: 'app', menu: 0 },
  {
    id: 'draft-tab',
    group: 'files',
    label: 'shortcuts.draftTabs',
    keys: [['Ctrl', 'Alt', 'Shift', '1–6']],
    mac: [['Ctrl', 'Alt', '1–6']],
    where: 'app',
    menu: 0
  },
  { id: 'formulas', group: 'files', label: 'menu.searchFormulas', keys: [['Shift', 'Mod', 'M']], where: 'app', menu: 0 },
  { id: 'docs-open', group: 'files', label: 'menu.docs', keys: [['Shift', 'Mod', 'D']], where: 'app', menu: 0 },
  { id: 'new-browser-tab', group: 'files', label: 'menu.newBrowserTab', keys: [['Mod', 'T']], where: 'app', menu: 0 },
  { id: 'open-manual', group: 'files', label: 'menu.manual', keys: [['F1']], where: 'app', menu: 0 },
  // As in Obsidian. Cmd+[ indents in the editor, so it is not taken.
  { id: 'navigate-back', group: 'files', label: 'nav.back', keys: [['Mod', 'Alt', 'Left']], where: 'app', menu: 0 },
  { id: 'navigate-forward', group: 'files', label: 'nav.forward', keys: [['Mod', 'Alt', 'Right']], where: 'app', menu: 0 },
  { id: 'navigate-last-edit', group: 'files', label: 'nav.lastEdit', keys: [['Shift', 'Mod', 'Backspace']], where: 'app', menu: 0 },

  // Editing
  { id: 'find', group: 'editing', label: 'shortcuts.find', keys: [['Mod', 'F']], where: 'editor' },
  { id: 'undo', group: 'editing', label: 'menu.undo', keys: [['Mod', 'Z']], where: 'editor' },
  { id: 'redo', group: 'editing', label: 'menu.redo', keys: [['Shift', 'Mod', 'Z']], where: 'editor' },
  { id: 'bold', group: 'editing', label: 'shortcuts.bold', keys: [['Mod', 'B']], where: 'editor' },
  { id: 'italic', group: 'editing', label: 'shortcuts.italic', keys: [['Mod', 'I']], where: 'editor' },
  { id: 'heading', group: 'editing', label: 'shortcuts.heading', keys: [['Alt', 'Mod', '1–6']], where: 'app', menu: 0 },
  { id: 'center', group: 'editing', label: 'shortcuts.center', keys: [['Shift', 'Mod', 'C']], where: 'editor' },
  { id: 'toggle-comment', group: 'editing', label: 'shortcuts.comment', keys: [['Mod', '/']], where: 'editor' },
  // As in VS Code.
  { id: 'format-code', group: 'editing', label: 'menu.formatCode', keys: [['Shift', 'Alt', 'F']], where: 'app', menu: 0 },
  { id: 'focus-mode', group: 'editing', label: 'menu.focusMode', keys: [['Alt', 'Mod', 'F']], where: 'app', menu: 0 },
  { id: 'focus-unit', group: 'editing', label: 'menu.focusUnitNext', keys: [['Shift', 'Alt', 'Mod', 'F']], where: 'app', menu: 0 },
  // As in VS Code: a cursor on each line of a column, as for the cells of a matrix.
  { id: 'column-select', group: 'editing', label: 'shortcuts.columnSelect', keys: [['Alt', 'Drag']], where: 'editor' },
  { id: 'add-cursor', group: 'editing', label: 'shortcuts.addCursor', keys: [['Alt', 'Mod', 'Up'], ['Alt', 'Mod', 'Down']], where: 'editor' },
  // ⌃⌘D is Look Up on a Mac, as in its own apps.
  { id: 'look-up', group: 'editing', label: 'menu.lookUp', keys: [['Shift', 'Alt', 'D']], mac: [['Ctrl', 'Mod', 'D']], where: 'app', menu: 0 },
  { id: 'synonyms', group: 'editing', label: 'menu.synonyms', keys: [['Shift', 'Alt', 'T']], mac: [['Ctrl', 'Mod', 'T']], where: 'app', menu: 0 },
  { id: 'read-aloud', group: 'editing', label: 'menu.readAloud', keys: [['Shift', 'Alt', 'R']], mac: [['Ctrl', 'Mod', 'R']], where: 'app', menu: 0 },
  { id: 'fold', group: 'editing', label: 'shortcuts.foldCode', keys: [['Shift', 'Mod', '[']], mac: [['Alt', 'Mod', '[']], where: 'editor' },

  // Math
  { id: 'evaluate-math', group: 'math', label: 'menu.evaluateMath', keys: [['Shift', 'Mod', 'E']], where: 'app', menu: 0 },
  { id: 'symbolic-simplify', group: 'math', label: 'shortcuts.simplify', keys: [['Alt', 'Mod', 'E']], where: 'app', menu: 0 },
  { id: 'plot-math', group: 'math', label: 'menu.plotMath', keys: [['Alt', 'Mod', 'P']], where: 'app', menu: 0 },
  { id: 'ocr-screenshot', group: 'math', label: 'menu.ocr.screenshot', keys: [['Alt', 'Mod', 'O']], where: 'app', menu: 0 },
  { id: 'next-stop', group: 'math', label: 'shortcuts.nextStop', keys: [['Tab']], where: 'editor' },
  { id: 'previous-stop', group: 'math', label: 'shortcuts.previousStop', keys: [['Shift', 'Tab']], where: 'editor' },
  { id: 'leave-formula', group: 'math', label: 'shortcuts.leaveFormula', keys: [['Esc']], where: 'other' },
  { id: 'next-cell', group: 'math', label: 'shortcuts.nextCell', keys: [['Tab']], where: 'editor' },
  { id: 'next-row', group: 'math', label: 'shortcuts.nextRow', keys: [['Enter']], where: 'editor' },
  { id: 'leave-environment', group: 'math', label: 'shortcuts.leaveEnvironment', keys: [['Shift', 'Enter']], where: 'editor' },
  { id: 'wrap', group: 'math', label: 'shortcuts.wrap', keys: [['U'], ['O'], ['B'], ['C'], ['S']], where: 'other' },

  // Running
  { id: 'run', group: 'running', label: 'menu.runCode', keys: [['Mod', 'Enter'], ['F5']], where: 'editor', menu: 1 },
  { id: 'check', group: 'running', label: 'menu.checkCode', keys: [['Shift', 'Mod', 'Enter'], ['F6']], where: 'editor', menu: 1 },
  { id: 'toggle-breakpoint', group: 'running', label: 'debug.toggle', keys: [['Shift', 'F9']], where: 'editor' },
  { id: 'debug-line', group: 'running', label: 'debug.line', keys: [['F9']], where: 'editor' },
  { id: 'stop-run', group: 'running', label: 'menu.stopRun', keys: [['Shift', 'F5']], where: 'app', menu: 0 },
  { id: 'toggle-output', group: 'running', label: 'menu.toggleOutput', keys: [['Mod', 'J']], where: 'app', menu: 0 },
  { id: 'toggle-terminal', group: 'running', label: 'menu.toggleTerminal', keys: [['Ctrl', '`']], where: 'app', menu: 0 },
  { id: 'new-terminal', group: 'running', label: 'menu.newTerminal', keys: [['Ctrl', 'Shift', '`']], where: 'app', menu: 0 },
  { id: 'go-to-definition', group: 'running', label: 'shortcuts.goToDefinition', keys: [['F12'], ['Mod', 'Click']], where: 'editor' },
  { id: 'signature-help', group: 'running', label: 'shortcuts.signatureHelp', keys: [['Shift', 'Mod', 'Space']], where: 'editor' },

  // LaTeX
  { id: 'tex-build', group: 'latex', label: 'tex.build', keys: [['Mod', 'Enter']], where: 'editor' },
  { id: 'tex-sync', group: 'latex', label: 'tex.showInPdf', keys: [['Alt', 'Mod', 'J']], where: 'editor' },
  { id: 'tex-source', group: 'latex', label: 'tex.showSource', keys: [['Mod', 'Click']], where: 'other' },

  // Notebooks
  { id: 'cell-run-next', group: 'notebooks', label: 'shortcuts.cell.runNext', keys: [['Shift', 'Enter']], where: 'other' },
  { id: 'cell-run', group: 'notebooks', label: 'shortcuts.cell.run', keys: [['Mod', 'Enter']], where: 'other' },
  { id: 'cell-run-insert', group: 'notebooks', label: 'shortcuts.cell.runInsert', keys: [['Alt', 'Enter']], where: 'other' },
  { id: 'cell-command', group: 'notebooks', label: 'shortcuts.cell.command', keys: [['Esc']], where: 'other' },
  { id: 'cell-above', group: 'notebooks', label: 'shortcuts.cell.above', keys: [['A']], where: 'other' },
  { id: 'cell-below', group: 'notebooks', label: 'shortcuts.cell.below', keys: [['B']], where: 'other' },
  { id: 'cell-markdown', group: 'notebooks', label: 'shortcuts.cell.markdown', keys: [['M']], where: 'other' },
  { id: 'cell-code', group: 'notebooks', label: 'shortcuts.cell.code', keys: [['Y']], where: 'other' },
  { id: 'cell-delete', group: 'notebooks', label: 'shortcuts.cell.delete', keys: [['DD']], where: 'other' },
  { id: 'cell-raw', group: 'notebooks', label: 'shortcuts.cell.raw', keys: [['R']], where: 'other' },
  { id: 'cell-undo-delete', group: 'notebooks', label: 'shortcuts.cell.undoDelete', keys: [['Z']], where: 'other' },
  { id: 'cell-merge', group: 'notebooks', label: 'shortcuts.cell.merge', keys: [['Shift', 'M']], where: 'other' },
  { id: 'cell-interrupt', group: 'notebooks', label: 'shortcuts.cell.interrupt', keys: [['II']], where: 'other' },
  { id: 'cell-restart', group: 'notebooks', label: 'shortcuts.cell.restart', keys: [['00']], where: 'other' },
  { id: 'cell-split', group: 'notebooks', label: 'shortcuts.cell.split', keys: [['Ctrl', 'Shift', '-']], where: 'other' },

  // Browser
  { id: 'browser-address', group: 'browser', label: 'browser.address', keys: [['Mod', 'L']], where: 'other' },
  { id: 'browser-find', group: 'browser', label: 'browser.find', keys: [['Mod', 'F']], where: 'other' },
  { id: 'browser-reload', group: 'browser', label: 'browser.reload', keys: [['Mod', 'R']], where: 'other' },
  { id: 'browser-back', group: 'browser', label: 'browser.back', keys: [['Mod', '['], ['Alt', 'Left']], mac: [['Mod', '[']], where: 'other' },
  { id: 'browser-forward', group: 'browser', label: 'browser.forward', keys: [['Mod', ']'], ['Alt', 'Right']], mac: [['Mod', ']']], where: 'other' }
]

const BY_ID = new Map(SHORTCUTS.map((shortcut) => [shortcut.id, shortcut]))

export function shortcut(id: string): Shortcut {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`No shortcut ${id}`)
  return found
}

/** The ways to press a shortcut on this platform. */
export function keysOf(id: string | Shortcut, platform: string): Key[][] {
  const found = typeof id === 'string' ? shortcut(id) : id
  return platform === 'darwin' && found.mac ? found.mac : found.keys
}

/** The way the menu bar answers, or else the first way. */
export function mainKeys(id: string | Shortcut, platform: string): Key[] {
  const found = typeof id === 'string' ? shortcut(id) : id
  return keysOf(found, platform)[found.menu ?? 0]
}

const ACCELERATOR_NAMES: Record<string, string> = { Mod: 'CmdOrCtrl', Esc: 'Escape' }

/** Keys as Electron writes an accelerator: CmdOrCtrl+Shift+E. A range takes the digit given. */
export function toAccelerator(keys: readonly Key[], digit?: number): string {
  return keys.map((key) => (digit !== undefined && /^\d–\d$/.test(key) ? String(digit) : (ACCELERATOR_NAMES[key] ?? key))).join('+')
}

/** The accelerator of a shortcut on this platform, for a menu. */
export function accelerator(id: string, platform: string, digit?: number): string {
  return toAccelerator(mainKeys(id, platform), digit)
}

const MAC_SYMBOLS: Record<string, string> = {
  Mod: '⌘',
  Ctrl: '⌃',
  Shift: '⇧',
  Alt: '⌥',
  Enter: '↩',
  Backspace: '⌫',
  Tab: '⇥',
  Esc: '⎋',
  Left: '←',
  Right: '→',
  Up: '↑',
  Down: '↓'
}

/**
 * A key combination as the platform writes it: ⇧⌘↩ on a Mac, Ctrl+Shift+Enter
 * elsewhere. `click` and `drag` name a click and a drag of the mouse in the
 * interface language.
 */
export function showKeys(given: readonly Key[], platform: string, click = 'Click', drag = 'Drag'): string {
  const keys = given.map((key) => (key === 'Click' ? click : key === 'Drag' ? drag : key))
  if (platform === 'darwin') {
    // A Mac lists modifiers in the order Control, Option, Shift, Command.
    const order = ['Ctrl', 'Alt', 'Shift', 'Mod']
    const modifiers = keys.filter((key) => order.includes(key)).sort((a, b) => order.indexOf(a) - order.indexOf(b))
    const rest = keys.filter((key) => !order.includes(key))
    return [...modifiers, ...rest].map((key) => MAC_SYMBOLS[key] ?? key).join('')
  }
  // Elsewhere the order is Ctrl, Alt, Shift.
  const order = ['Mod', 'Ctrl', 'Alt', 'Shift']
  const rank = (key: Key): number => (order.includes(key) ? order.indexOf(key) : order.length)
  return [...keys]
    .sort((a, b) => rank(a) - rank(b))
    .map((key) => (key === 'Mod' ? 'Ctrl' : key))
    .join('+')
}

/**
 * Keys as the manual writes them, in words: Cmd+Opt+E for a Mac, and for
 * Windows, where it differs, Ctrl+Shift+[. A backtick is escaped, as it is
 * in Markdown tables.
 */
export function manualKeys(keys: readonly Key[], mac: boolean): string {
  return keyNames(keys, mac).replaceAll('`', '\\`')
}

function keyNames(keys: readonly Key[], mac: boolean): string {
  const names: Record<string, string> = mac ? { Mod: 'Cmd', Alt: 'Opt', Click: 'click', Drag: 'drag' } : { Mod: 'Ctrl', Click: 'click', Drag: 'drag' }
  const order = mac ? ['Ctrl', 'Mod', 'Alt', 'Shift'] : ['Mod', 'Ctrl', 'Alt', 'Shift']
  const rank = (key: Key): number => (order.includes(key) ? order.indexOf(key) : order.length)
  return [...keys]
    .sort((a, b) => rank(a) - rank(b))
    .map((key) => names[key] ?? key)
    .join('+')
}

/** The individual chords represented by a compact range like 1–6. */
function expandDigits(keys: readonly Key[]): (readonly Key[])[] {
  const range = keys.find((key) => /^\d–\d$/.test(key))
  if (!range) return [keys]
  const [from, to] = range.split('–').map(Number)
  return Array.from({ length: to - from + 1 }, (_, i) => keys.map((key) => key === range ? String(from + i) : key))
}

/** Search also accepts individual digits and plain-text Mac key names. */
export function shortcutAliases(keys: readonly Key[], platform: string): string[] {
  const mac = platform === 'darwin'
  const aliases = mac ? [keyNames(keys, true)] : []
  for (const chord of expandDigits(keys)) {
    if (chord === keys) continue
    aliases.push(showKeys(chord, platform))
    if (mac) aliases.push(keyNames(chord, true))
  }
  return aliases
}

/**
 * The shortcut whose keys a menu item's accelerator is, on this platform:
 * for the exercises, which count a shortcut once its menu item is chosen by
 * its key. Null for an accelerator that is not in the table.
 */
export function shortcutOfAccelerator(given: string, platform: string): string | null {
  // The same keys in any order.
  const normal = (accelerator: string): string => accelerator.toLowerCase().split('+').sort().join('+')
  const wanted = normal(given)
  for (const found of SHORTCUTS) {
    for (const keys of keysOf(found, platform)) {
      if (expandDigits(keys).some((chord) => normal(toAccelerator(chord)) === wanted)) return found.id
    }
  }
  return null
}

/** An accelerator as keys of the shortcut table, to show it as the platform writes keys. */
export function acceleratorKeys(accelerator: string): string[] {
  const names: Record<string, string> = { CommandOrControl: 'Mod', CmdOrCtrl: 'Mod', Command: 'Mod', Cmd: 'Mod', Control: 'Ctrl', Option: 'Alt' }
  return accelerator.split('+').map((part) => names[part] ?? part)
}
