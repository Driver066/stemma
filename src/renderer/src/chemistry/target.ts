/**
 * The note that chemistry from the periodic table goes into: the file of
 * the last editor tab that was in front, which stays the target while the
 * periodic table's own tab is.
 */
let target: string | null = null

export function followActiveFile(path: string | null): void {
  if (path !== null) target = path
}

export function chemistryTarget(): string | null {
  return target
}
