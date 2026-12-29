import type { NotebookOutput } from '../../../shared/notebook'
import { joinText, terminalText } from '../../../shared/notebook'

/** The kinds of data a display can carry, best first. */
const PREFERRED = [
  'text/html',
  'image/svg+xml',
  'image/png',
  'image/jpeg',
  'image/gif',
  'text/markdown',
  'text/latex',
  'application/json',
  'text/plain'
] as const

type Bundle = Record<string, unknown>

export function displayMime(data: Bundle): string | undefined {
  return PREFERRED.find((type) => type in data) ?? Object.keys(data).find((type) => type.startsWith('image/'))
}

export function errorText(output: NotebookOutput): string {
  const traceback = Array.isArray(output.traceback) ? output.traceback.map(String).join('\n') : ''
  return traceback || `${String(output.ename ?? '')}: ${String(output.evalue ?? '')}`
}

/** Only the displayed representation. An image's text/plain fallback is not a second output. */
export function searchableOutput(output: NotebookOutput): string {
  if (output.output_type === 'stream') return terminalText(joinText(output.text))
  if (output.output_type === 'error') return terminalText(errorText(output))
  if (output.output_type !== 'display_data' && output.output_type !== 'execute_result') return ''
  if (!output.data || typeof output.data !== 'object') return ''
  const data = output.data as Bundle
  switch (displayMime(data)) {
    case 'text/markdown': return joinText(data['text/markdown'])
    case 'text/plain': return terminalText(joinText(data['text/plain']))
    default: return ''
  }
}
