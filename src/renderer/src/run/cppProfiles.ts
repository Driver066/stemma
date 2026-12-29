import { useSyncExternalStore } from 'react'
import { isCppSource, parseProfile } from '../../../shared/cppProfiles'
import type { CppProfile } from '../../../shared/cppProfiles'
import { createChannel } from '../events'

export interface Profiles {
  selected: string
  items: CppProfile[]
}
const empty: Profiles = { selected: '', items: [] }
let root: string | null = null
const changed = createChannel<void>()
const cache = new Map<string, Profiles>()
const key = (path: string) => 'stemma.cpp.build.' + JSON.stringify([root, path])

export function setProfileRoot(next: string | null): void {
  if (next === root) return
  root = next
  cache.clear()
  changed.publish()
}

function read(path: string): Profiles {
  if (!root || !isCppSource(path)) return empty
  const saved = cache.get(path)
  if (saved) return saved
  try {
    const raw = localStorage.getItem(key(path))
    if (!raw) return empty
    const data = JSON.parse(raw) as Profiles
    const items = data.items.map((p) => parseProfile(path, p)!)
    const result = { items, selected: items.some((p) => p.name === data.selected) ? data.selected : '' }
    cache.set(path, result)
    return result
  } catch {
    return empty
  }
}

export function activeProfile(path: string): CppProfile | undefined {
  const { selected, items } = read(path)
  return items.find((p) => p.name === selected)
}

export function useProfiles(path: string): Profiles {
  return useSyncExternalStore(changed.subscribe, () => read(path))
}

export function saveProfiles(path: string, next: Profiles): void {
  if (!root) return
  localStorage.setItem(key(path), JSON.stringify(next))
  cache.set(path, next)
  changed.publish()
}

window.addEventListener('storage', (event) => {
  if (event.key && !event.key.startsWith('stemma.cpp.build.')) return
  cache.clear()
  changed.publish()
})
