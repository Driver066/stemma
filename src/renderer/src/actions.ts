import type { ContextMenuItem } from '../../shared/api'
import { describeError } from './errors'
import { notices } from './fileOps'

export type Action = {
  label: string
  run: () => unknown
  enabled?: boolean
  checked?: boolean
} | { label: string; children: Action[] } | null

/** Keep each handler with the object that was clicked, even if focus moves. */
export function actions(entries: Action[]) {
  const callbacks = new Map<string, () => unknown>()
  function build(list: Action[]): ContextMenuItem[] {
    const items: ContextMenuItem[] = []
    let separate = false
    for (const entry of list) {
      if (!entry) {
        separate = items.length > 0
        continue
      }
      if (separate) items.push({ type: 'separator' })
      separate = false
      if ('children' in entry) items.push({ label: entry.label, items: build(entry.children) })
      else {
        const id = 'action-' + callbacks.size
        const { run, ...item } = entry
        callbacks.set(id, run)
        items.push({ id, ...item })
      }
    }
    return items
  }
  const items = build(entries)
  async function choose(id: string | null): Promise<void> {
    try {
      if (id) await callbacks.get(id)?.()
    } catch (error) {
      notices.publish(describeError(error))
    }
  }
  return { items, choose }
}

export async function showActions(event: Pick<Event, 'preventDefault' | 'stopPropagation'>, entries: Action[]): Promise<void> {
  event.preventDefault()
  event.stopPropagation()
  const { items, choose } = actions(entries)
  await choose(await window.stemma.showContextMenu(items))
}
