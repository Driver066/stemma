import type { EditorView } from '@codemirror/view'
import { documentAt } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { createChannel } from '../events'
import { fileOpens, tabsHandle } from '../fileOps'
import { fileExists } from '../links/fileIndex'
import { NavigationHistory } from './history'
import type { Place } from './history'

/**
 * Going back and forward between the places that links, jumps to a
 * definition and the like took a tab to, as Obsidian does: each tab has a
 * history of its own. A link followed in the same tab replaces the file the
 * tab shows; going back shows the file before it again, at the same place.
 *
 * Only one tab shows a given file. A jump to a file that another tab shows
 * brings that tab to the front, and that tab remembers where the jump came
 * from: going back from it brings the first tab to the front again.
 */

export const navigationHistory = new NavigationHistory()

/** Where a followed link opens: in the tab in front, in place of its file, or in a tab of its own. */
export type OpenIn = 'here' | 'tab'

/** A step back or forward asked of a browser tab, which keeps its own history. */
export const browserSteps = createChannel<{ tabId: string; direction: 'back' | 'forward' }>()

function placeIn(path: string): Place {
  const at = documentAt(path)?.place?.()
  return at ? { path, at } : { path }
}

/** The tab in front and the place it shows, if it shows a file. */
function current(): { tabId: string; place: Place } | null {
  const tab = tabsHandle()?.activeTab()
  if (!tab || tab.path === null) return null
  return { tabId: tab.id, place: placeIn(tab.path) }
}

/**
 * Opens `path`, at `target` if given, and remembers where the tab in front
 * was so that going back returns there. With 'here' the file replaces the
 * one in the tab in front; with 'tab' it opens in a tab of its own, or in
 * the tab that shows it already.
 */
export function navigate(path: string, target: RevealTarget | undefined, openIn: OpenIn): void {
  const tabs = tabsHandle()
  if (!tabs) return
  const from = current()
  fileOpens.publish(path)
  let shownIn: string | null
  if (openIn === 'here' && from) {
    shownIn = tabs.showInTab(from.tabId, path, target)
  } else {
    tabs.openFile(path, target)
    shownIn = tabs.tabOf(path)
  }
  if (!from || shownIn === null) return
  // Opening the file in front again, at no place in it, goes nowhere.
  if (from.place.path === path && target === undefined) return
  navigationHistory.visit(shownIn, from.place)
}

/**
 * Remembers where the tab in front is, before `view` moves its cursor far
 * away, as a jump to a footnote or a definition in the same file does.
 * Nothing is remembered for an editor that is not the tab's own, such as
 * the one in a link preview.
 */
export function rememberJump(view: EditorView): void {
  const tab = tabsHandle()?.activeTab()
  if (!tab || tab.path === null) return
  const panel = view.dom.closest<HTMLElement>('.editor-panel')
  if (!panel || panel.dataset.path !== tab.path) return
  navigationHistory.visit(tab.id, placeIn(tab.path))
}

/** Goes back, or forward, in the tab in front. False if there is nowhere to go. */
export function step(direction: 'back' | 'forward'): boolean {
  const tabs = tabsHandle()
  const tab = tabs?.activeTab()
  if (!tabs || !tab) return false
  if (tab.component === 'browser') {
    browserSteps.publish({ tabId: tab.id, direction })
    return true
  }
  // A file that was deleted since is skipped.
  const place = navigationHistory.take(tab.id, direction, (place) => fileExists(place.path) || documentAt(place.path) !== undefined)
  if (!place) return false
  const leaving = tab.path === null ? null : placeIn(tab.path)
  const shownIn = tabs.showInTab(tab.id, place.path, place.at ? { line: 1, place: place.at } : undefined)
  if (shownIn !== null && leaving) navigationHistory.stepped(shownIn, direction, leaving)
  return true
}

export const goBack = (): boolean => step('back')
export const goForward = (): boolean => step('forward')
