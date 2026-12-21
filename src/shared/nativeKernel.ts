/** Jupyter uses both language names (C++, cpp, C++17) and versioned spec ids. */
export type NativeLanguage = 'c' | 'cpp'

export function nativeLanguage(language: unknown, name?: unknown): NativeLanguage | null {
  const id = String(language ?? '').trim().toLowerCase()
  if (/^(?:cpp|c\+\+)(?:\d{2})?$/.test(id)) return 'cpp'
  if (/^c(?:\d{2})?$/.test(id)) return 'c'
  const match = /^x(cpp|c)\d{2}(?:-omp)?$/i.exec(String(name))
  if (!match) return null
  return match[1].toLowerCase() === 'cpp' ? 'cpp' : 'c'
}
