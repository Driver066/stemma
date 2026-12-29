import { describe, expect, it } from 'vitest'
import { acceleratorKeys, menuEntries, readLabel } from '../../src/main/menuEntries'
import type { MenuItemLike } from '../../src/main/menuEntries'

function item(label: string, extra: Partial<MenuItemLike> = {}): MenuItemLike {
  return { label, type: 'normal', enabled: true, visible: true, checked: false, ...extra }
}

function submenu(label: string, items: MenuItemLike[], extra: Partial<MenuItemLike> = {}): MenuItemLike {
  return item(label, { type: 'submenu', submenu: { items }, ...extra })
}

describe('menuEntries', () => {
  const menu: MenuItemLike[] = [
    submenu('Stemma', [item('About Stemma', { role: 'about' }), item('Services', { role: 'services', type: 'submenu', submenu: { items: [] } })]),
    submenu('&File', [
      item('New File', { accelerator: 'CmdOrCtrl+N' }),
      item('', { type: 'separator' }),
      submenu('Open Recent', [item('physics  —  ~/physics'), item('Clear Recently Opened', { enabled: false })])
    ]),
    submenu('Edit', [
      item('Undo', { role: 'undo' }),
      item('Copy', { role: 'copy' }),
      item('Work Out Result', { accelerator: 'CmdOrCtrl+Shift+E' }),
      submenu('Symbolic Math', [item('Simplify', { accelerator: 'Alt+CmdOrCtrl+E' })])
    ]),
    submenu('Markdown', [item('Bold  (⌘B)'), item('Live Preview', { type: 'radio', checked: true }), item('Hidden', { visible: false })]),
    submenu('View', [item('Zoom In', { role: 'zoomIn', accelerator: 'CmdOrCtrl+Plus' })])
  ]

  it('lists the items that can be chosen, under their menus, with their keys', () => {
    const { entries } = menuEntries(menu, 'darwin')
    expect(entries.map((entry) => [...entry.path, entry.label].join(' > '))).toEqual([
      'Stemma > About Stemma',
      'File > New File',
      'File > Open Recent > physics  —  ~/physics',
      'Edit > Work Out Result',
      'Edit > Symbolic Math > Simplify',
      'Markdown > Bold',
      'Markdown > Live Preview',
      'View > Zoom In'
    ])
    const keys = Object.fromEntries(entries.map((entry) => [entry.label, entry.shortcut]))
    expect(keys['New File']).toBe('⌘N')
    expect(keys['Work Out Result']).toBe('⇧⌘E')
    expect(keys['Simplify']).toBe('⌥⌘E')
    expect(keys['Bold']).toBe('⌘B')
    expect(keys['Zoom In']).toBe('⌘+')
    expect(entries.find((entry) => entry.label === 'Live Preview')?.checked).toBe(true)
  })

  it('lists each shared action once while retaining distinct commands with the same label', () => {
    const run = item('Run', { id: 'stemma:lang:code:run' })
    const { entries } = menuEntries([submenu('Python', [run]), submenu('Run', [run, item('Run', { id: 'stemma:run-file' })])], 'linux')
    expect(entries.map((entry) => entry.path)).toEqual([['Python'], ['Run']])
  })

  it('writes keys as Windows and Linux do there', () => {
    const { entries } = menuEntries(menu, 'win32')
    expect(entries.find((entry) => entry.label === 'Work Out Result')?.shortcut).toBe('Ctrl+Shift+E')
  })

  it('finds the item an entry stands for by its id', () => {
    const { entries, items } = menuEntries(menu, 'linux')
    const simplify = entries.find((entry) => entry.label === 'Simplify')
    expect(items.get(simplify?.id ?? '')?.label).toBe('Simplify')
  })
})

describe('readLabel', () => {
  it('drops the marks of mnemonics and keeps a doubled ampersand', () => {
    expect(readLabel('&File').label).toBe('File')
    expect(readLabel('Tom && Jerry').label).toBe('Tom & Jerry')
  })

  it('takes the keys a Mac label names at its end, and nothing else in brackets', () => {
    expect(readLabel('Toggle Comment  (⌘/)')).toEqual({ label: 'Toggle Comment', shortcut: '⌘/' })
    expect(readLabel('Python 3.12  (conda)')).toEqual({ label: 'Python 3.12  (conda)', shortcut: null })
  })
})

describe('acceleratorKeys', () => {
  it('reads Electron accelerators as the keys of the shortcut table', () => {
    expect(acceleratorKeys('CmdOrCtrl+Shift+Enter')).toEqual(['Mod', 'Shift', 'Enter'])
    expect(acceleratorKeys('Ctrl+`')).toEqual(['Ctrl', '`'])
    expect(acceleratorKeys('Escape')).toEqual(['Esc'])
  })
})
