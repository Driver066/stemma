import { isValidName } from './paths'

/** Source paths are always workspace-relative. No compiler flags or commands
 * can come from a profile. The entry is implicit and cannot be removed. */
export interface CppProfile {
  name: string
  sources: string[]
}

export function isCppSource(path: string): boolean {
  return /\.(?:cpp|cxx|cc)$/i.test(path)
}

export function parseProfile(entry: string, value: unknown): CppProfile | undefined {
  if (value === undefined) return
  const { name, sources } = (value ?? {}) as Partial<CppProfile>
  if (!isCppSource(entry) || typeof name !== 'string' || !name.trim() || name.length > 80 || /[\x00-\x1f]/.test(name)
    || !Array.isArray(sources) || !sources.length || sources.length > 128 || new Set(sources).size !== sources.length
    || sources.some((p) => typeof p !== 'string' || !isCppSource(p) || !p.split('/').every(isValidName) || p === entry)) {
    throw new Error('Invalid C++ build profile')
  }
  return { name: name.trim(), sources: [...sources] }
}

export function sameProfile(a?: CppProfile, b?: CppProfile): boolean {
  return a === b || (!!a && !!b && a.name === b.name && a.sources.length === b.sources.length &&
    a.sources.every((source, i) => b.sources[i] === source))
}
