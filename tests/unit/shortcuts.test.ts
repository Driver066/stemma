import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { accelerator, keysOf, manualKeys, shortcutAliases, SHORTCUT_GROUPS, SHORTCUTS, showKeys, toAccelerator } from '../../src/shared/shortcuts'
import type { Key } from '../../src/shared/shortcuts'

const PLATFORMS = ['darwin', 'win32', 'linux']

/** A combination with a range such as 1–6, as each of its digits. */
function expand(keys: Key[]): Key[][] {
  const range = keys.findIndex((key) => /^\d–\d$/.test(key))
  if (range === -1) return [keys]
  const [from, to] = keys[range].split('–').map(Number)
  return Array.from({ length: to - from + 1 }, (_, index) => keys.map((key, at) => (at === range ? String(from + index) : key)))
}

/** The same keys, whatever order they are written in. */
function same(keys: Key[], platform: string): string {
  return [...keys].map((key) => (key === 'Mod' ? (platform === 'darwin' ? 'Cmd' : 'Ctrl') : key)).sort().join('+')
}

describe('the table of shortcuts', () => {
  it('has a group for every shortcut, and no id twice', () => {
    const groups = new Set(SHORTCUT_GROUPS.map(({ group }) => group))
    for (const shortcut of SHORTCUTS) expect(groups.has(shortcut.group), shortcut.id).toBe(true)
    expect(new Set(SHORTCUTS.map(({ id }) => id)).size).toBe(SHORTCUTS.length)
  })

  it('gives no keys to the menu bar twice, nor keys the editor answers', () => {
    for (const platform of PLATFORMS) {
      const taken = new Map<string, string>()
      for (const shortcut of SHORTCUTS) {
        if (shortcut.menu === undefined) continue
        for (const keys of expand(keysOf(shortcut, platform)[shortcut.menu])) {
          const name = same(keys, platform)
          expect(taken.get(name), `${shortcut.id} on ${platform}`).toBeUndefined()
          taken.set(name, shortcut.id)
        }
      }
      for (const shortcut of SHORTCUTS) {
        if (shortcut.where !== 'editor') continue
        keysOf(shortcut, platform).forEach((keys, index) => {
          if (index === shortcut.menu) return
          for (const each of expand(keys)) {
            expect(taken.get(same(each, platform)), `${shortcut.id} on ${platform}`).toBeUndefined()
          }
        })
      }
    }
  })

  it('finds literal backticks and individual digits without changing the displayed range', () => {
    expect(shortcutAliases(['Ctrl', 'Shift', '`'], 'darwin')).toContain('Ctrl+Shift+`')
    expect(shortcutAliases(['Ctrl', '`'], 'darwin')).toContain('Ctrl+`')
    expect(shortcutAliases(['Mod', 'Alt', '1–6'], 'linux')).toContain('Ctrl+Alt+3')
    expect(shortcutAliases(['Mod', 'Alt', '1–6'], 'win32')).not.toContain('Ctrl+Alt+7')
    const mac = keysOf('sidebar-panel', 'darwin')[0]
    expect(shortcutAliases(mac, 'darwin')).toEqual(expect.arrayContaining(['Ctrl+Cmd+4', '⌃⌘4']))
    expect(showKeys(mac, 'darwin')).toBe('⌃⌘1–9')
  })

  it('writes them for menus and for people', () => {
    expect(accelerator('evaluate-math', 'darwin')).toBe('Shift+CmdOrCtrl+E')
    expect(accelerator('run', 'win32')).toBe('F5')
    expect(accelerator('sidebar-panel', 'darwin', 4)).toBe('Ctrl+CmdOrCtrl+4')
    expect(accelerator('sidebar-panel', 'win32', 4)).toBe('Ctrl+Shift+4')
    expect(toAccelerator(['Mod', '\\'])).toBe('CmdOrCtrl+\\')
    expect(showKeys(['Shift', 'Mod', 'Enter'], 'darwin')).toBe('⇧⌘↩')
    expect(showKeys(['Shift', 'Mod', 'Enter'], 'win32')).toBe('Ctrl+Shift+Enter')
    expect(manualKeys(['Alt', 'Mod', '['], true)).toBe('Cmd+Opt+[')
    expect(manualKeys(['Ctrl', 'Shift', '`'], true)).toBe('Ctrl+Shift+\\`')
  })
})

describe('the manual', () => {
  for (const [locale, click, drag] of [
    ['en', 'click', 'drag'],
    ['zh-CN', '点击', '拖动']
  ]) {
    it(`names every shortcut in ${locale}`, () => {
      const chapter = readFileSync(join(__dirname, '../../manual', locale, '20-shortcuts.md'), 'utf8')
      const missing: string[] = []
      for (const shortcut of SHORTCUTS) {
        const mac = keysOf(shortcut, 'darwin')
        const elsewhere = keysOf(shortcut, 'win32')
        const written = [
          ...mac.map((keys) => manualKeys(keys, true)),
          // Keys that a Mac does not use are named for Windows.
          ...elsewhere.filter((keys) => !mac.some((other) => other.join() === keys.join())).map((keys) => manualKeys(keys, false))
        ]
        for (const keys of written) {
          if (!chapter.includes(keys.replace('click', click).replace('drag', drag))) missing.push(`${shortcut.id}: ${keys}`)
        }
      }
      expect(missing).toEqual([])
    })
  }
})
