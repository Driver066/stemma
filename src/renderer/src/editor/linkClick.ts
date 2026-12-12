/**
 * Where a press of the mouse on a link takes it, as in Obsidian: null if
 * the press is not for following it. In live preview a plain click on a
 * link shown as a link opens it in the same tab, and with Cmd (Ctrl on
 * Windows and Linux) in a new tab. Where a plain click puts the cursor in
 * the link, as in the source modes, Cmd-click opens it in the same tab and
 * Cmd-Option-click in a new tab. A click of the middle button opens a new
 * tab everywhere.
 */
export function linkClick(
  press: { button: number; shiftKey: boolean; altKey: boolean; withKey: boolean },
  live: boolean,
  rendered: boolean
): 'here' | 'tab' | null {
  if (press.button === 1) return 'tab'
  if (press.button !== 0 || press.shiftKey) return null
  if (rendered && !press.withKey && !press.altKey) return 'here'
  if (!press.withKey) return null
  // In live preview Cmd-click is for a new tab, even while the link's marks show.
  if (live || press.altKey) return 'tab'
  return 'here'
}
