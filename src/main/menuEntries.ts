import type { MenuItem } from 'electron'
import type { MenuEntry, TitleMenuItem } from '../shared/api'
import { showKeys } from '../shared/shortcuts'
import type { Key } from '../shared/shortcuts'

/**
 * The items of the menu bar as the command palette lists them: every item
 * that can be chosen now, under the menus above it, with its keys.
 */

/** What is read of a menu item: Electron's MenuItem has all of it. */
export interface MenuItemLike {
  id?: string
  commandId?: number
  label: string
  type: string
  role?: string | null
  enabled: boolean
  visible: boolean
  checked: boolean
  accelerator?: string | null
  submenu?: { items: MenuItemLike[] } | null
}

/**
 * The items with a role that make sense to choose from the palette. Editing
 * roles such as Copy or Undo act on what has the focus, which is the palette
 * itself, and the system's own lists (Services, the window list) are left out.
 */
const PALETTE_ROLES = new Set([
  'about',
  'close',
  'quit',
  'hide',
  'hideothers',
  'unhide',
  'minimize',
  'resetzoom',
  'zoomin',
  'zoomout',
  'togglefullscreen',
  'reload',
  'toggledevtools'
])

const ACCELERATOR_KEYS: Record<string, Key> = {
  cmdorctrl: 'Mod',
  commandorcontrol: 'Mod',
  cmd: 'Mod',
  command: 'Mod',
  ctrl: 'Ctrl',
  control: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  escape: 'Esc',
  esc: 'Esc',
  return: 'Enter',
  enter: 'Enter'
}

/** An Electron accelerator, such as CmdOrCtrl+Shift+E, as the keys of the table of shortcuts. */
export function acceleratorKeys(accelerator: string): Key[] {
  // A plus sign of its own is written "Plus".
  return accelerator.split('+').map((part) => ACCELERATOR_KEYS[part.toLowerCase()] ?? (part === 'Plus' ? '+' : part))
}

/**
 * A label without the marks Windows and Linux take for mnemonics, and the
 * keys a Mac label names in brackets at its end, which the editor answers.
 */
export function readLabel(label: string): { label: string; shortcut: string | null } {
  const plain = label.replace(/&&/g, '\u0000').replace(/&/g, '').replace(/\u0000/g, '&')
  const named = /^(.*\S)\s{2,}\(([^()]+)\)$/.exec(plain)
  // Only keys: one or more of the Mac's signs, then a key.
  if (named && /^[⌃⌥⇧⌘]+./u.test(named[2])) return { label: named[1], shortcut: named[2] }
  return { label: plain, shortcut: null }
}

/**
 * The entries of `items` and the items they stand for, by id. An id is the
 * place of the item in the menus, which stays valid while the menu is not
 * built again.
 */
export function menuEntries(items: readonly MenuItemLike[], platform: string): { entries: MenuEntry[]; items: Map<string, MenuItemLike> } {
  const entries: MenuEntry[] = []
  const found = new Map<string, MenuItemLike>()
  const commands = new Set<string>()
  const walk = (list: readonly MenuItemLike[], path: string[], id: string): void => {
    list.forEach((item, index) => {
      if (item.type === 'separator' || !item.visible || !item.enabled) return
      const { label, shortcut: named } = readLabel(item.label)
      const place = id === '' ? String(index) : `${id}.${index}`
      if (item.submenu) {
        // The system's own submenus, such as Services, have nothing to list.
        if (item.role && item.role.toLowerCase() !== 'window' && item.role.toLowerCase() !== 'help') return
        walk(item.submenu.items, [...path, label], place)
        return
      }
      if (item.role && !PALETTE_ROLES.has(item.role.toLowerCase())) return
      if (label === '') return
      // The document, its language and Run may all offer the very same action.
      if (item.id?.startsWith('stemma:')) {
        const command = item.id === 'stemma:lang:code:docs' ? 'stemma:docs-open'
          : item.id === 'stemma:lang:code:lookup' && commands.has('stemma:docs-lookup') ? 'stemma:docs-lookup' : item.id
        if (commands.has(command)) return
        commands.add(command)
      }
      const shortcut = named ?? (item.accelerator ? showKeys(acceleratorKeys(item.accelerator), platform) : null)
      // Stale results from a previous menu must not select whatever now occupies that position.
      const key = item.commandId === undefined ? place : String(item.commandId)
      const entry: MenuEntry = { id: key, label, path, shortcut }
      if (item.type === 'checkbox' || item.type === 'radio') entry.checked = item.checked
      entries.push(entry)
      found.set(key, item)
    })
  }
  walk(items, [], '')
  return { entries, items: found }
}

/** Keep the hierarchy, editing roles, separators and disabled items the palette omits. */
export function titleMenu(items: readonly MenuItem[]): TitleMenuItem[] {
  return items.filter((item) => item.visible).map((item) => ({
    id: item.commandId,
    label: readLabel(item.label).label,
    type: item.type,
    enabled: item.enabled,
    checked: item.type === 'checkbox' || item.type === 'radio' ? item.checked : undefined,
    shortcut: item.accelerator ? showKeys(acceleratorKeys(item.accelerator), process.platform) : undefined,
    items: item.submenu ? titleMenu(item.submenu.items) : undefined
  }))
}

/** Electron gives each item a new commandId on rebuild. Ignore stale clicks and disabled branches. */
export function titleCommand(items: readonly MenuItem[], id: number): MenuItem | undefined {
  for (const item of items) {
    if (!item.visible || !item.enabled || item.type === 'separator') continue
    if (item.submenu) {
      const found = titleCommand(item.submenu.items, id)
      if (found) return found
    } else if (item.commandId === id) return item
  }
}
