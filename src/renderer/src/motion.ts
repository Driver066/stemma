import { useSyncExternalStore } from 'react'
import { getSettings, subscribeSettings } from './settings'

/**
 * How much the app moves, from the setting and the system's wish to reduce
 * motion: `full` lets the small marks of something done move, `reduced`
 * lets them change colour only, and `off` leaves them out. The page carries
 * the level as `data-motion` for the styles; the timer's particles and the
 * marks the editor adds ask for it here.
 */

export type MotionLevel = 'full' | 'reduced' | 'off'

const systemReduce = window.matchMedia('(prefers-reduced-motion: reduce)')

export function motionLevel(): MotionLevel {
  const choice = getSettings().motion
  if (choice === 'system') return systemReduce.matches ? 'reduced' : 'full'
  return choice
}

export function subscribeMotion(listener: () => void): () => void {
  const unsubscribe = subscribeSettings(listener)
  systemReduce.addEventListener('change', listener)
  return () => {
    unsubscribe()
    systemReduce.removeEventListener('change', listener)
  }
}

/** The level of motion, drawn again when it changes. */
export function useMotion(): MotionLevel {
  return useSyncExternalStore(subscribeMotion, motionLevel)
}

function mark(): void {
  const level = motionLevel()
  if (document.documentElement.dataset.motion !== level) document.documentElement.dataset.motion = level
}

mark()
subscribeMotion(mark)
