import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { AppStateStore, folderKey, RECENT_LIMIT, withoutRecent, withRecent } from '../../src/main/appState'

describe('recent folders', () => {
  it('puts a folder first, once, and keeps the list short', () => {
    expect(withRecent(undefined, '/a')).toEqual(['/a'])
    expect(withRecent(['/a', '/b', '/c'], '/b')).toEqual(['/b', '/a', '/c'])
    const many = Array.from({ length: RECENT_LIMIT }, (_, i) => `/f${i}`)
    const next = withRecent(many, '/new')
    expect(next).toHaveLength(RECENT_LIMIT)
    expect(next[0]).toBe('/new')
    expect(next).not.toContain(`/f${RECENT_LIMIT - 1}`)
  })

  it('takes a folder off the list', () => {
    expect(withoutRecent(['/a', '/b'], '/a')).toEqual(['/b'])
    expect(withoutRecent(undefined, '/a')).toEqual([])
  })

  it('tells folders apart by their path, case included, but not a trailing separator', () => {
    expect(folderKey('/Users/e/Notes/')).toBe(folderKey('/Users/e/Notes'))
    // A case-sensitive disk, on macOS too, can hold both.
    expect(folderKey('/Volumes/Work/Notes')).not.toBe(folderKey('/Volumes/Work/notes'))
    expect(folderKey('C:\\Notes\\')).toBe('C:\\Notes')
    expect(folderKey('/')).toBe('/')
  })
})

describe('AppStateStore', () => {
  it('keeps changes made close together, and reads them back', async () => {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-state-'))
    try {
      const file = path.join(folder, 'state.json')
      const store = new AppStateStore(file)
      await Promise.all([
        store.update((state) => ({ ...state, lastWorkspace: '/a', recentWorkspaces: withRecent(state.recentWorkspaces, '/a') })),
        store.update((state) => ({ ...state, recentWorkspaces: withRecent(state.recentWorkspaces, '/b') })),
        store.update((state) => ({ ...state, openWorkspaces: ['/a', '/b'] }))
      ])
      const read = await new AppStateStore(file).load()
      expect(read).toEqual({ lastWorkspace: '/a', recentWorkspaces: ['/b', '/a'], openWorkspaces: ['/a', '/b'] })
    } finally {
      await fs.rm(folder, { recursive: true, force: true })
    }
  })

  it('starts empty from a missing or broken file, and drops what is not a path', async () => {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-state-'))
    try {
      expect(await new AppStateStore(path.join(folder, 'none.json')).load()).toEqual({})
      const broken = path.join(folder, 'broken.json')
      await fs.writeFile(broken, '{ not json')
      expect(await new AppStateStore(broken).load()).toEqual({})
      const odd = path.join(folder, 'odd.json')
      await fs.writeFile(odd, JSON.stringify({ lastWorkspace: '/a', recentWorkspaces: ['/b', 3, ''], openWorkspaces: 'x' }))
      expect(await new AppStateStore(odd).load()).toEqual({ lastWorkspace: '/a', recentWorkspaces: ['/b'] })
    } finally {
      await fs.rm(folder, { recursive: true, force: true })
    }
  })
})
