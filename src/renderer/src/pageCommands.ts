import type { DraftId } from '../../shared/drafts'
import type { MenuCommand } from '../../shared/api'
import { createChannel } from './events'

/**
 * Commands that the page gives itself, as if they came from the menu bar:
 * the items of the editor's context menu that the menus already have.
 */
export const pageCommands = createChannel<MenuCommand>()

/** A context menu can belong to a file that is not in front, or not open at all. */
export const fileCommands = createChannel<{ command: MenuCommand; path: string }>()
export const revealCodeDraft = createChannel<number>()
export const showDraft = createChannel<DraftId>()
export const browserCommands = createChannel<{ tabId: string; action: 'reload' | 'mute' | 'clip' }>()

/** The browser page that received F10 and should regain focus on closing the menu. */
export const browserMenu = createChannel<HTMLElement>()
