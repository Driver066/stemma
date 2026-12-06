import type { MenuCommand } from '../../shared/api'
import { createChannel } from './events'

/**
 * Commands that the page gives itself, as if they came from the menu bar:
 * the items of the editor's context menu that the menus already have.
 */
export const pageCommands = createChannel<MenuCommand>()
