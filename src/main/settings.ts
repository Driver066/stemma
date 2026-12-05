import { promises as fs } from 'node:fs'
import path from 'node:path'
import { DEFAULT_SETTINGS, normalizeSettings } from '../shared/settings'
import type { Settings } from '../shared/settings'

/** Reads the settings file. A missing or unreadable file gives the defaults. */
export async function loadSettings(file: string): Promise<Settings> {
  try {
    return normalizeSettings(JSON.parse(await fs.readFile(file, 'utf8')))
  } catch {
    return DEFAULT_SETTINGS
  }
}

/** Applies a change from the settings screen. Invalid values are ignored. */
export function applyChange(current: Settings, change: unknown): Settings {
  const patch = typeof change === 'object' && change !== null ? change : {}
  return normalizeSettings({ ...current, ...patch }, current)
}

async function writeSettings(file: string, settings: Settings): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true })
  // Written to a temporary file first so that a crash cannot leave half a file.
  const temp = `${file}.tmp`
  await fs.writeFile(temp, `${JSON.stringify(settings, null, 2)}\n`, 'utf8')
  await fs.rename(temp, file)
}

/**
 * Returns a function that stores settings in `file`. Writes happen one at a
 * time and in order, and a write that a newer one has overtaken is skipped,
 * so a quick series of changes, such as dragging a slider, always ends with
 * the last one on disk.
 */
export function createSettingsWriter(file: string): (settings: Settings) => Promise<void> {
  let latest: Settings | null = null
  let tail: Promise<void> = Promise.resolve()

  return (settings) => {
    latest = settings
    tail = tail
      // A failed write must not block the ones after it.
      .catch(() => undefined)
      .then(() => (latest === settings ? writeSettings(file, settings) : undefined))
    return tail
  }
}
