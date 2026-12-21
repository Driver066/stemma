import { panelKind } from '../../../shared/panels'
import type { PanelId } from '../../../shared/panels'

export const TAB_WIDTH = 19
export const DIVIDER_WIDTH = 7

/** Fit a prefix of the user's order. Only the last tab can use the space for the ellipsis. */
export function tabsThatFit(panels: readonly PanelId[], width: number): number {
  let used = 0
  for (let i = 0; i < panels.length; i++) {
    if (i > 0 && panelKind(panels[i - 1]) !== panelKind(panels[i])) used += DIVIDER_WIDTH
    used += TAB_WIDTH
    const more = i === panels.length - 1 ? 0 : TAB_WIDTH
    if (used + more > width) return i
  }
  return panels.length
}
