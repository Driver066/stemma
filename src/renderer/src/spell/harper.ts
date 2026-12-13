import { RULES_OFF_BY_DEFAULT } from '../../../shared/spell/prose'
import type { HarperLint } from '../../../shared/spell/prose'
import { STEM_WORDS } from '../../../shared/spell/words'
import type { Settings } from '../../../shared/settings'
import HarperWorker from './harperWorker?worker'
import type { HarperConfig, HarperReply, HarperRequest } from './protocol'

/**
 * The page's side of Harper's worker: it starts the worker the first time
 * something is checked, keeps it set up as the settings say, and keeps
 * what each text was found to have, so that an edit only has the text it
 * changed checked again.
 */

/** Harper's WebAssembly, which the main process serves from the app. */
const WASM = 'stemma-file://harper/harper_wasm_bg.wasm'

/** How many texts' findings are kept. */
const KEPT = 6000

let worker: Worker | null = null
let nextId = 1
const waiting = new Map<number, { resolve(lints: HarperLint[][]): void; reject(error: Error): void }>()
let configured: { key: string; ready: Promise<unknown> } | null = null
const found = new Map<string, HarperLint[]>()
let warned = false

type Outgoing = { type: 'configure'; config: HarperConfig } | { type: 'lint'; texts: string[] }

function send(request: Outgoing): Promise<HarperLint[][]> {
  if (!worker) {
    worker = new HarperWorker()
    worker.onmessage = (event: MessageEvent<HarperReply>) => {
      const reply = event.data
      const handlers = waiting.get(reply.id)
      if (!handlers) return
      waiting.delete(reply.id)
      if (reply.ok) handlers.resolve(reply.lints)
      else handlers.reject(new Error(reply.error))
    }
    worker.onerror = (event) => {
      for (const handlers of waiting.values()) handlers.reject(new Error(event.message))
      waiting.clear()
    }
  }
  const id = nextId++
  const message = { ...request, id, wasm: WASM } as HarperRequest
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject })
    worker!.postMessage(message)
  })
}

/** How Harper is set up for these settings. */
export function harperConfig(settings: Pick<Settings, 'spellDialect' | 'spellWords' | 'grammarRulesOff'>): HarperConfig {
  return {
    dialect: settings.spellDialect,
    words: [...STEM_WORDS, ...settings.spellWords],
    rulesOff: [...new Set([...RULES_OFF_BY_DEFAULT, ...settings.grammarRulesOff])]
  }
}

/**
 * Harper's findings in each of `texts`, with `config`. Texts already
 * checked with the same setup are not checked again.
 */
export async function lintTexts(texts: readonly string[], config: HarperConfig): Promise<HarperLint[][]> {
  const key = JSON.stringify(config)
  if (configured?.key !== key) {
    found.clear()
    configured = { key, ready: send({ type: 'configure', config }) }
  }
  const setup = configured
  const missing = [...new Set(texts.filter((text) => !found.has(text) && text.trim() !== ''))]
  try {
    await setup.ready
    if (missing.length > 0) {
      const lints = await send({ type: 'lint', texts: missing })
      // The settings changed meanwhile: these are the old setup's findings, and the caller checks again.
      if (configured !== setup) return texts.map(() => [])
      missing.forEach((text, index) => found.set(text, lints[index] ?? []))
    }
  } catch (error) {
    if (configured === setup) configured = null
    if (!warned) {
      warned = true
      console.warn('The spelling and grammar check could not run:', error)
    }
    return texts.map(() => [])
  }
  const result = texts.map((text) => found.get(text) ?? [])
  // Keep the texts just asked for, oldest others go first: the limit only affects later reuse.
  for (const text of texts) {
    const lints = found.get(text)
    if (lints === undefined) continue
    found.delete(text)
    found.set(text, lints)
  }
  while (found.size > KEPT) found.delete(found.keys().next().value as string)
  return result
}
