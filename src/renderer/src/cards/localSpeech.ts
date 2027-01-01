import { pinyin } from 'pinyin-pro'

/** Run synthesis off the UI thread and release both the worker and audio
 * device on completion, cancellation, or a failed decode. */
export async function localSpeech(term: string, chinese: boolean, signal: AbortSignal): Promise<void> {
  // The bundled Mandarin voice expects numbered pinyin. Passing Han
  // characters directly returns a valid but completely silent WAV.
  const spoken = chinese ? pinyin(term, { toneType: 'num', separator: '', v: true }) : term
  const worker = new Worker(new URL('./speech.worker.ts', import.meta.url), { type: 'module' })
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const abort = () => reject(new Error('Cancelled'))
    signal.addEventListener('abort', abort, { once: true })
    worker.onmessage = (e) => {
      signal.removeEventListener('abort', abort)
      if (e.data instanceof ArrayBuffer && e.data.byteLength > 44) resolve(e.data)
      else reject(new Error('No audio'))
    }
    worker.onerror = reject
    worker.postMessage({ term: spoken, chinese })
  }).finally(() => worker.terminate())
  if (signal.aborted) return
  const context = new AudioContext()
  const close = () => { if (context.state !== 'closed') void context.close() }
  signal.addEventListener('abort', close, { once: true })
  try {
    const sound = await context.decodeAudioData(bytes)
    if (signal.aborted) return
    if (!sound.getChannelData(0).some((sample) => Math.abs(sample) > 0.001)) throw new Error('Silent speech')
    const source = context.createBufferSource()
    source.buffer = sound
    source.connect(context.destination)
    source.onended = () => {
      signal.removeEventListener('abort', close)
      close()
    }
    source.start()
  } catch (error) {
    close()
    throw error
  }
}
