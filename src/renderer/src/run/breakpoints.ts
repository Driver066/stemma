import type { ChangeSet, Text } from '@codemirror/state'
import { breakpointLines, MAX_BREAKPOINTS } from '../../../shared/debugger'
import { isSameOrInside, pathAfterMove } from '../../../shared/paths'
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

export class Breakpoints {
  private root: string | null = null
  private files = new Map<string, number[]>()
  readonly changed = createChannel<string | null>()

  setRoot(root: string | null): void {
    if (root === this.root) return
    this.root = root
    this.files.clear()
    this.changed.publish(null)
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

export const breakpoints = new Breakpoints()
