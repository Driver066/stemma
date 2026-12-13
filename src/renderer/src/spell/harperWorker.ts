import { createBinaryModuleFromUrl, Dialect, LocalLinter } from 'harper.js'
import { checkTexts, configureHarper } from './harperCore'
import type { HarperReply, HarperRequest } from './protocol'

/**
 * Harper, the English spelling and grammar checker, in a worker of its
 * own so that checking never holds up typing. Its WebAssembly comes from
 * the app itself, through stemma-file://harper/: nothing goes over the
 * network.
 */

let linter: LocalLinter | null = null

function harper(wasm: string): LocalLinter {
  linter ??= new LocalLinter({ binary: createBinaryModuleFromUrl(wasm, 'full'), dialect: Dialect.American })
  return linter
}

self.onmessage = async (event: MessageEvent<HarperRequest>) => {
  const request = event.data
  let reply: HarperReply
  try {
    if (request.type === 'configure') {
      await configureHarper(harper(request.wasm), request.config)
      reply = { id: request.id, ok: true, lints: [] }
    } else {
      reply = { id: request.id, ok: true, lints: await checkTexts(harper(request.wasm), request.texts) }
    }
  } catch (error) {
    reply = { id: request.id, ok: false, error: error instanceof Error ? error.message : String(error) }
  }
  ;(self as unknown as { postMessage(message: HarperReply): void }).postMessage(reply)
}
