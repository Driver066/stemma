import type { LucideIcon } from 'lucide-react'
import type { ComponentType, RefAttributes } from 'react'
import type { DraftId } from '../../../shared/drafts'
import type { MessageKey } from '../../../shared/i18n'

export type { DraftId }

/**
 * The scratchpad: a bar on the right of the window for drafts that are
 * thrown away once used, such as a plot, a calculation, a structure or a
 * bit of code. Each draft is a tab of the bar. What a draft holds is kept
 * when the app quits or crashes, until it is cleared with the bar's red
 * button (two clicks in a row), and it can be saved as a document of its
 * own at any time.
 *
 * A tab is added by giving an entry to DRAFT_TABS in tabs.ts.
 */

/** A draft saved as a document of its own. */
export interface DraftFile {
  /** The file's name, with its extension and without a folder, such as "Plot.md". */
  name: string
  /** What the file holds: text, or bytes for a binary file. */
  content: string | Uint8Array
  /**
   * The text the file is to have once saved at `inWorkspace`, a path in the
   * open folder, for a draft whose links depend on where it is.
   */
  retarget?(inWorkspace: string): string
}

/** What a draft holds, kept between runs of the app. */
export interface Draft {
  /** Whether it holds nothing: the bar's clear button is grey then, and red otherwise. */
  isEmpty(): boolean
  /** Called whenever what it holds changes, and so whether it is empty. Returns the way to stop. */
  subscribe(listener: () => void): () => void
  /** Empties it, as the bar's clear button does. */
  reset(): void
  /** The draft as a document of its own, for the bar's "Save As". */
  toFile(): DraftFile | Promise<DraftFile>
}

export interface DraftPageProps {
  /** Whether the page is the one showing, with the bar open. Pages stay mounted once shown. */
  active: boolean
  /** The file in front in the tab area, to put things into, if any. */
  activePath: string | null
  /** The open folder, which can change while the page stays. */
  root: string
}

/** What the bar asks of a page. */
export interface DraftPageHandle {
  /** Puts the focus where typing goes, when the page is opened from the menu or its key. */
  focus(): void
}

export interface DraftTab {
  id: DraftId
  /** The tab's name, shown as its tooltip and in the menu. */
  label: MessageKey
  /** Its icon, from the interface's icon library like the left sidebar's. */
  Icon: LucideIcon
  draft: Draft
  /** The page: it may be lazy, and is mounted the first time the tab shows. */
  Page: ComponentType<DraftPageProps & RefAttributes<DraftPageHandle>>
}
