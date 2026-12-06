import type { Ketcher } from 'ketcher-core'

/**
 * The structure files Stemma opens in the structure editor and draws in
 * notes, and how each is written back.
 */

export interface StructureFormat {
  /** Whether the file is bytes, read and written as base64. */
  binary: boolean
  /** The structure as the file holds it. */
  save(ketcher: Ketcher): Promise<string>
}

const FORMATS: Record<string, StructureFormat> = {
  ket: { binary: false, save: (ketcher) => ketcher.getKet() },
  mol: { binary: false, save: (ketcher) => ketcher.getMolfile() },
  rxn: { binary: false, save: (ketcher) => ketcher.getRxn() },
  sdf: { binary: false, save: (ketcher) => ketcher.getSdf() },
  cdxml: { binary: false, save: (ketcher) => ketcher.getCDXml() },
  cdx: { binary: true, save: (ketcher) => ketcher.getCDX() }
}

function extension(path: string): string {
  return /\.([a-z]+)$/i.exec(path)?.[1].toLowerCase() ?? ''
}

/** How the file at `path` is read and written, if it is a structure file. */
export function structureFormat(path: string): StructureFormat | null {
  return FORMATS[extension(path)] ?? null
}

export function toBase64(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

export function fromBase64(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}
