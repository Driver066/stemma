import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { structureLook, structuresDark, subscribeTheme } from '../theme'

/**
 * Whether one structure editor is dark, and the way to switch it, as a
 * drawing board does: dark in the dark look unless the settings keep the
 * editor light. Ketcher has no dark look of its own, so the panel inverts
 * it (see `.structure-panel[data-look='dark']` in the styles). A switch only
 * holds for this editor, until the app's look or the setting changes.
 */
export function useStructureLook(): { dark: boolean; toggle: () => void; toggleRef: { current: () => void } } {
  const look = useSyncExternalStore(subscribeTheme, structureLook)
  const [choice, setChoice] = useState<boolean | null>(null)
  const dark = choice ?? structuresDark()
  useEffect(() => setChoice(null), [look])
  const toggle = (): void => setChoice(!dark)
  // For handlers made once, such as Ketcher's own buttons.
  const toggleRef = useRef(toggle)
  toggleRef.current = toggle
  return { dark, toggle, toggleRef }
}
