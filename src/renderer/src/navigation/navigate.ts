import type { EditorView } from '@codemirror/view'
import { documentAt, documentInPanel, hasUnsavedChanges, saveFile } from '../editor/registry'
import { autoSaveOn } from '../editor/unsaved'
import type { RevealTarget } from '../editor/registry'
import { createChannel } from '../events'
import { fileOpens, tabsHandle } from '../fileOps'
import { fileExists } from '../links/fileIndex'
import { NavigationHistory } from './history'
import { editTrail } from './editTrail'
import type { Place } from './history'

/**
 * Going back and forward between the places that links, jumps to a
 * definition and the like took a tab to, as Obsidian does: each tab has a
 * history of its own. A link followed in the same tab replaces the file the
 * tab shows; going back shows the file before it again, at the same place.
 *
 * A jump to a file that another tab shows brings that tab to the front, and
 * that tab remembers where the jump came from: going back from it brings
 * the first tab to the front again. Of two views of one file, the one in
 * front or else the one used last is that tab.
 */

export const navigationHistory = new NavigationHistory()

/** Where a followed link opens: in the tab in front, in place of its file, or in a tab of its own. */
export type OpenIn = 'here' | 'tab'

/** A step back or forward asked of a browser tab, which keeps its own history. */
export const browserSteps = createChannel<{ tabId: string; direction: 'back' | 'forward' }>()

/** Where the tab `tabId` is in `path`: a second view of a file has a place of its own. */
function placeIn(path: string, tabId?: string): Place {
  const own = tabId === undefined ? undefined : documentInPanel(tabId)
  const at = (own ?? documentAt(path))?.place?.()
  return at ? { path, at } : { path }
}

/** Where a jump starts: the tab in front and the place it shows. */
export interface Origin {
  tabId: string
  place: Place
}

/**
 * The tab in front and the place it shows, if it shows a file. A link
 * takes it at once, before it looks up its file, so that a switch of tab
 * meanwhile does not change where the link opens.
 */
export function navigationOrigin(): Origin | null {
  const tab = tabsHandle()?.activeTab()
  if (!tab || tab.path === null) return null
  return { tabId: tab.id, place: placeIn(tab.path, tab.id) }
}

/**
 * Whether the tab showing `path` may give it up for another file: it has
 * nothing left to save, once what it has is saved. A note with a save
 * conflict or a failed save keeps its tab, so that its edits and the
 * buttons to deal with them stay; so does a PDF whose marks could not be
 * saved. When edits are not saved by themselves, a file with unsaved
 * edits keeps its tab too, rather than being saved without being asked:
 * the other file opens in a tab of its own.
 */
async function canLeave(path: string): Promise<boolean> {
  if (!autoSaveOn() && hasUnsavedChanges(path)) return false
  return saveFile(path)
}

/**
 * Opens `path`, at `target` if given, and remembers where the tab of
 * `from` was so that going back returns there. With 'here' the file
 * replaces the one in that tab, unless that one cannot be saved; with
 * 'tab' it opens in a tab of its own, or in the tab that shows it already.
 */
export async function navigate(
  path: string,
  target: RevealTarget | undefined,
  openIn: OpenIn,
  from: Origin | null = navigationOrigin()
): Promise<void> {
  const tabs = tabsHandle()
  if (!tabs) return
  fileOpens.publish(path)
  const replace = openIn === 'here' && from !== null && (from.place.path === path || tabs.tabOf(path) !== null || (await canLeave(from.place.path)))
  let shownIn: string | null
  if (replace && from) {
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
  navigationHistory.visit(tab.id, placeIn(tab.path, tab.id))
}

/** Whether a place's file is still there. The list of files may leave some out, so the disk has the last word. */
async function stillThere(place: Place): Promise<boolean> {
  if (fileExists(place.path) || documentAt(place.path) !== undefined) return true
  const mtime = await window.stemma.fs.mtime(place.path).catch(() => null)
  return mtime !== null
}

/** The step under way, if any: the next one waits for it, so that each starts from where the last one ended. */
let stepping: Promise<unknown> = Promise.resolve()

/** Goes back, or forward, in the tab in front. False if there is nowhere to go. */
export function step(direction: 'back' | 'forward'): Promise<boolean> {
  const next = stepping.then(() => stepNow(direction))
  stepping = next.catch(() => undefined)
  return next
}

/**
 * Opens `path` as navigate does, but only once the opens and steps before
 * it are done, so that it starts from the tab they left in front: two
 * quick clicks in the file tree replace the file in one tab one after the
 * other, rather than both leaving the same tab.
 */
export function navigateInTurn(path: string, target: RevealTarget | undefined, openIn: OpenIn): Promise<void> {
  const next = stepping.then(() => navigate(path, target, openIn))
  stepping = next.catch(() => undefined)
  return next
}

async function stepNow(direction: 'back' | 'forward'): Promise<boolean> {
  const tabs = tabsHandle()
  const tab = tabs?.activeTab()
  if (!tabs || !tab) return false
  if (tab.component === 'browser') {
    browserSteps.publish({ tabId: tab.id, direction })
    return true
  }
  const leaving = tab.path === null ? null : placeIn(tab.path, tab.id)
  let place: Place | null
  // A file that was deleted since is skipped.
  do place = navigationHistory.take(tab.id, direction)
  while (place !== null && !(await stillThere(place)))
  if (!place) return false
  const target = place.at ? { line: 1, place: place.at } : undefined
  // A note that cannot be saved keeps its tab: the place opens in a tab of its own.
  const replace = tab.path === null || tab.path === place.path || tabs.tabOf(place.path) !== null || (await canLeave(tab.path))
  let shownIn: string | null
  if (replace) {
    shownIn = tabs.showInTab(tab.id, place.path, target)
  } else {
    tabs.openFile(place.path, target)
    shownIn = tabs.tabOf(place.path)
  }
  if (shownIn !== null && leaving) navigationHistory.stepped(shownIn, direction, leaving)
  return true
}

/** Take the same queue as link navigation so rapid presses always see the last destination. */
export function goToLastEdit(): Promise<void> {
  const next = stepping.then(async () => {
    const tabs = tabsHandle()
    if (!tabs) return
    const tab = tabs.activeTab()
    const editor = tab && (documentInPanel(tab.id) ?? (tab.path ? documentAt(tab.path) : undefined))
    let entry = editTrail.previous(tab?.path ?? null, editor?.view?.()?.state.selection.main.head)
    while (entry) {
      const present = documentAt(entry.path) || (await window.stemma.fs.mtime(entry.path).catch(() => null)) !== null
      if (tabsHandle() !== tabs) return
      if (present) {
        await navigate(entry.path, { line: 1, edit: entry }, 'here')
        return
      }
      entry = editTrail.previous(entry.path)
    }
  })
  stepping = next.catch(() => undefined)
  return next
}

export const goBack = (): void => void step('back')
export const goForward = (): void => void step('forward')
