import { promises as fs } from 'node:fs'
import path from 'node:path'
import { DEFAULT_SETTINGS, normalizeSettings } from '../shared/settings'
import type { Settings } from '../shared/settings'

/**
 * The settings a first start has: the defaults, with any that
 * `STEMMA_DEFAULT_SETTINGS` gives as JSON in their place. The end-to-end
 * tests start that way with saving by itself on, as most of them expect.
 */
export function defaultSettings(env: NodeJS.ProcessEnv = process.env): Settings {
  const raw = env.STEMMA_DEFAULT_SETTINGS
  if (!raw) return DEFAULT_SETTINGS
  try {
    return normalizeSettings(JSON.parse(raw))
  } catch {
    return DEFAULT_SETTINGS
  }
}

/** Reads the settings file. A missing or unreadable file gives the defaults, as do settings it lacks. */
export async function loadSettings(file: string, base: Settings = defaultSettings()): Promise<Settings> {
  try {
    return normalizeSettings(JSON.parse(await fs.readFile(file, 'utf8')), base)
  } catch {
    return base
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
  await renameWithRetry(temp, file)
}

/**
 * Windows refuses to replace a file that another program has open, such as a
 * virus scanner or an editor reading it, for as long as it stays open. Such a
 * refusal passes, so the rename is tried again for a short while.
 */
export async function renameWithRetry(from: string, to: string, attempts = 20): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await fs.rename(from, to)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      const passing = code === 'EPERM' || code === 'EACCES' || code === 'EBUSY'
      if (!passing || attempt >= attempts) throw error
      await new Promise((resolve) => setTimeout(resolve, 10 * attempt))
    }
  }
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
