import type { ChangeSet, Text } from '@codemirror/state'
import { breakpointLines, MAX_BREAKPOINTS } from '../../../shared/debugger'
import { isSameOrInside, isValidName, pathAfterMove } from '../../../shared/paths'
import { isJShellScript, runLanguageOfFile } from '../../../shared/run'
import { createChannel } from '../events'

export const debuggable = (path: string): boolean => !!runLanguageOfFile(path) && !isJShellScript(path)

/** Keep a mark on its source when lines are inserted above it. A deletion
 * of the entire line removes the mark instead of stopping on its neighbour. */
export function remapLines(lines: readonly number[], changes: ChangeSet, before: Text, after: Text): number[] {
  const mapped = new Set<number>()
  for (const n of lines) {
    if (n > before.lines) continue
    const line = before.line(n)
    let next = after.lineAt(changes.mapPos(line.from, 1)).number
    changes.iterChanges((a, b, start, _end, inserted) => {
      if (a > line.from || b <= line.from) return
      if (a === line.from && b <= line.to) {
        next = after.lineAt(start).number
      } else if (b > line.to || (b === before.length && a < line.from)) {
        // A formatter may replace a whole block. Retain a matching line in
        // that block, falling back to its relative line when it was edited.
        next = 0
        if (!inserted.length) return
        const relative = n - before.lineAt(a).number
        const first = after.lineAt(start).number
        if (relative < inserted.lines) next = first + relative
        if (line.text.trim() && (!next || after.line(next).text.trim() !== line.text.trim())) {
          for (let i = 1; i <= inserted.lines; i++) {
            if (inserted.line(i).text.trim() === line.text.trim()) { next = first + i - 1; break }
          }
        }
      }
    })
    if (next) mapped.add(next)
  }
  return [...mapped].sort((a, b) => a - b)
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

export class Breakpoints {
  constructor(private readonly storage?: () => Store) {}
  readonly storageFailed = createChannel<void>()
  private prefix = ''
  private warned = false

  private warn(): void {
    if (!this.warned) this.storageFailed.publish()
    this.warned = true
  }

  // A key per file prevents a mark in one window overwriting changes to
  // another source file. Only paths and line numbers are stored.
  private restore(store: Store, key: string): void {
    const path = key.slice(this.prefix.length)
    if (!debuggable(path) || !path.split('/').every(isValidName)) return
    const value = store.getItem(key)
    let lines: number[] | null = null
    if (value) {
      try { lines = breakpointLines(JSON.parse(value)) } catch { /* Ignore a damaged record. */ }
    }
    if (lines) this.files.set(path, lines)
    else this.files.delete(path)
  }

  // Read the latest value, even if a later storage event is already queued.
  refresh(key: string | null): void {
    if (!this.root || !this.storage || (key !== null && !key.startsWith(this.prefix))) return
    try {
      const store = this.storage()
      if (key !== null) this.restore(store, key)
      else {
        this.files.clear()
        for (let i = 0; i < store.length; i++) {
          const entry = store.key(i)
          if (entry?.startsWith(this.prefix)) this.restore(store, entry)
        }
      }
    } catch { this.warn() }
    this.changed.publish(key === null ? null : key.slice(this.prefix.length))
  }

  private root: string | null = null
  private files = new Map<string, number[]>()
  readonly changed = createChannel<string | null>()

  setRoot(root: string | null): void {
    if (root === this.root) return
    this.root = root
    this.prefix = 'stemma.breakpoints.v1:' + JSON.stringify(root) + ':'
    this.warned = false
    this.files.clear()
    if (root && this.storage) this.refresh(null)
    else this.changed.publish(null)
  }

  lines(path: string): readonly number[] {
    return this.files.get(path) ?? []
  }

  update(path: string, lines: readonly number[]): void {
    const next = breakpointLines(lines) ?? []
    const previous = this.lines(path)
    if (next.length === previous.length && next.every((n, i) => n === previous[i])) return
    if (next.length) this.files.set(path, next)
    else this.files.delete(path)
    if (this.root && this.storage) {
      try {
        if (next.length) this.storage().setItem(this.prefix + path, JSON.stringify(next))
        else this.storage().removeItem(this.prefix + path)
      } catch { this.warn() }
    }
    this.changed.publish(path)
  }

  toggle(path: string, line: number): boolean {
    const current = this.lines(path)
    if (current.includes(line)) this.update(path, current.filter(n => n !== line))
    else if (current.length >= MAX_BREAKPOINTS) return false
    else this.update(path, [...current, line])
    return true
  }

  relocate(from: string, to?: string): void {
    for (const [path, lines] of [...this.files]) {
      if (!isSameOrInside(path, from)) continue
      this.update(path, [])
      const next = to && pathAfterMove(path, from, to)
      if (next && debuggable(next)) this.update(next, lines)
    }
  }
}

export const breakpoints = new Breakpoints(() => localStorage)
