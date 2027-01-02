export const maxPackageBytes = 256 * 1024 * 1024

export interface AnkiNote {
  key: string
  deck: string
  front: string
  back: string
  cloze: boolean
}

export interface AnkiPackage {
  notes: AnkiNote[]
  media: { name: string; data: Uint8Array; extension: string }[]
  skipped: number
  missing: number
}
