import { useSyncExternalStore } from 'react'
import type { OcrMode } from '../../../shared/formulaOcr'
import { isTexFile } from '../../../shared/latex'
import { isTextNote } from '../../../shared/drawing'

/**
 * Asking for math to be recognized in a picture: the menu, a box drawn on
 * a PDF page and a picture in a browser page open the dialog
 * (FormulaOcrDialog), which shows what the model read before it goes into
 * the note.
 */

export interface PdfSource {
  path: string
  /** One-based page that supplied the pixels, which can differ from the toolbar's page. */
  page: number
}

/** Where the picture comes from. */
export type OcrSource =
  | { kind: 'screenshot' }
  | { kind: 'clipboard' }
  /** The dialog opens empty, for a picture to be pasted, dropped or chosen. */
  | { kind: 'empty' }
  /** A picture already had, with its MIME type when known, as an SVG's. */
  | { kind: 'picture'; data: Uint8Array; type?: string; mode?: OcrMode; pdf?: PdfSource }

export interface OcrRequest {
  replace?: (markdown: string) => void
  card?: (face: 'front' | 'back', markdown: string) => void
  source: OcrSource
  /** The file the math goes into, or null to only copy it. */
  target: string | null
  /** Counts the requests, so that a new one starts the dialog afresh. */
  serial: number
}

let current: OcrRequest | null = null
let serial = 0
const listeners = new Set<() => void>()

function changed(): void {
  for (const listener of [...listeners]) listener()
}

/** The file of the last tab in front that math can go into: a note, or a LaTeX file. */
let lastTarget: string | null = null

/** Follows the tab in front, for where recognized math goes. */
export function followMathTarget(path: string | null): void {
  if (path !== null && (isTextNote(path) || isTexFile(path))) lastTarget = path
}

/** Where math goes when the tab in front cannot take it, as a PDF's: the last note that was in front. */
export function mathTarget(): string | null {
  return lastTarget
}

/** Opens the dialog for a picture from `source`, putting the math into `target`. */
export function recognizeFormula(source: OcrSource, target: string | null = mathTarget(), card?: OcrRequest['card'], replace?: OcrRequest['replace']): void {
  current = { source, target, card, replace, serial: ++serial }
  changed()
}

/**
 * Forgets the note math was to go into and closes the dialog, stopping what
 * it reads, as another folder is opened: a path of the folder left could
 * name another note in the new one.
 */
export function leaveFolderForRecognizer(): void {
  lastTarget = null
  if (current === null) return
  window.stemma.formulas.cancelRecognize()
  closeRecognizer()
}

export function closeRecognizer(): void {
  current = null
  changed()
}

export function useOcrRequest(): OcrRequest | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current
  )
}
