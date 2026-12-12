import { describe, expect, it } from 'vitest'
import { HISTORY_LIMIT, NavigationHistory } from '../../src/renderer/src/navigation/history'
import { linkClick } from '../../src/renderer/src/editor/linkClick'

const at = (anchor: number) => ({ anchor, head: anchor, top: 0 })

describe('the history of a tab', () => {
  it('goes back and forward through the places it visited', () => {
    const history = new NavigationHistory()
    expect(history.canGoBack('a')).toBe(false)
    history.visit('a', { path: 'one.md', at: at(5) })
    history.visit('a', { path: 'two.md' })
    expect(history.canGoBack('a')).toBe(true)
    expect(history.canGoForward('a')).toBe(false)

    const back = history.take('a', 'back')
    expect(back).toEqual({ path: 'two.md' })
    history.stepped('a', 'back', { path: 'three.md' })
    expect(history.canGoForward('a')).toBe(true)
    expect(history.take('a', 'back')).toEqual({ path: 'one.md', at: at(5) })
    expect(history.canGoBack('a')).toBe(false)
    expect(history.take('a', 'back')).toBeNull()

    expect(history.take('a', 'forward')).toEqual({ path: 'three.md' })
  })

  it('drops what was ahead when another place is visited, as a browser does', () => {
    const history = new NavigationHistory()
    history.visit('a', { path: 'one.md' })
    history.take('a', 'back')
    history.stepped('a', 'back', { path: 'two.md' })
    expect(history.canGoForward('a')).toBe(true)
    history.visit('a', { path: 'three.md' })
    expect(history.canGoForward('a')).toBe(false)
  })

  it('skips places that can no longer be shown', () => {
    const history = new NavigationHistory()
    history.visit('a', { path: 'kept.md' })
    history.visit('a', { path: 'deleted.md' })
    expect(history.take('a', 'back', (place) => place.path !== 'deleted.md')).toEqual({ path: 'kept.md' })
    expect(history.canGoBack('a')).toBe(false)
  })

  it('keeps each tab apart, and follows a tab that takes the place of another', () => {
    const history = new NavigationHistory()
    history.visit('a', { path: 'one.md' })
    expect(history.canGoBack('b')).toBe(false)
    history.moveTab('a', 'c')
    expect(history.canGoBack('a')).toBe(false)
    expect(history.canGoBack('c')).toBe(true)
    history.forgetTab('c')
    expect(history.canGoBack('c')).toBe(false)
  })

  it('follows renamed files and folders', () => {
    const history = new NavigationHistory()
    history.visit('a', { path: 'notes/one.md' })
    history.visit('a', { path: 'other.md' })
    history.movePath('notes', 'archive')
    expect(history.take('a', 'back')).toEqual({ path: 'other.md' })
    expect(history.take('a', 'back')).toEqual({ path: 'archive/one.md' })
  })

  it(`keeps at most ${HISTORY_LIMIT} places`, () => {
    const history = new NavigationHistory()
    for (let index = 0; index < HISTORY_LIMIT + 10; index++) history.visit('a', { path: `${index}.md` })
    let count = 0
    while (history.take('a', 'back')) count++
    expect(count).toBe(HISTORY_LIMIT)
  })

  it('tells its listeners of every change', () => {
    const history = new NavigationHistory()
    let heard = 0
    const stop = history.subscribe(() => heard++)
    const before = history.version()
    history.visit('a', { path: 'one.md' })
    expect(heard).toBe(1)
    expect(history.version()).not.toBe(before)
    stop()
    history.visit('a', { path: 'two.md' })
    expect(heard).toBe(1)
  })
})

describe('a click on a link', () => {
  const press = (change: Partial<{ button: number; shiftKey: boolean; altKey: boolean; withKey: boolean }> = {}) => ({
    button: 0,
    shiftKey: false,
    altKey: false,
    withKey: false,
    ...change
  })

  it('in live preview opens the same tab, and with Cmd a new one', () => {
    expect(linkClick(press(), true, true)).toBe('here')
    expect(linkClick(press({ withKey: true }), true, true)).toBe('tab')
    // While the cursor is in the link its marks show: a plain click places the cursor.
    expect(linkClick(press(), true, false)).toBeNull()
    expect(linkClick(press({ withKey: true }), true, false)).toBe('tab')
  })

  it('in the source modes opens the same tab with Cmd, and a new one with Cmd-Option', () => {
    expect(linkClick(press(), false, false)).toBeNull()
    expect(linkClick(press({ withKey: true }), false, false)).toBe('here')
    expect(linkClick(press({ withKey: true, altKey: true }), false, false)).toBe('tab')
  })

  it('with the middle button opens a new tab, and leaves Shift and Option alone', () => {
    expect(linkClick(press({ button: 1 }), false, false)).toBe('tab')
    expect(linkClick(press({ button: 1 }), true, true)).toBe('tab')
    expect(linkClick(press({ shiftKey: true }), true, true)).toBeNull()
    expect(linkClick(press({ altKey: true }), true, true)).toBeNull()
    expect(linkClick(press({ button: 2 }), true, true)).toBeNull()
  })
})
