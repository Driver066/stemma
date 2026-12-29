import { useSyncExternalStore } from 'react'
import type { KernelState } from '../../shared/kernel'
import type { TimingSummary } from './notebook/timing'
import type { CellType } from '../../shared/notebook'

/**
 * What the status bar shows about a tab that is not one text with a cursor
 * in it: a notebook, a PDF or a picture. Each tab tells it here, under the
 * path of its file, and the status bar shows what the tab in front told.
 */

export interface NotebookDetail {
  kind: 'notebook'
  language: import('../../shared/run').RunLanguage
  /** Typing in a cell, or moving between cells with single keys, as in Jupyter. */
  mode: 'edit' | 'command'
  /** Presentation of the whole tab, independent of Jupyter's keyboard mode. */
  notebookMode: import('../../shared/settings').EditingMode
  /** The selected cell, counted from 1, and how many there are; 0 when there are none. */
  cell: number
  cells: number
  cellType: CellType | null
  /** The number the selected code cell last ran as, if it ran. */
  executionCount: number | null
  /** The cursor in the cell being typed in, counted from 1. */
  line?: number
  column?: number
  /** How many characters are selected in it. */
  selected?: number
  /** Cells running now, and waiting to run. */
  running: number
  queued: number
  timing?: TimingSummary
  kernel: KernelState | 'off'
  kernelName: string
  /** Selects the cell at `index`, counted from 0, and shows it. */
  goToCell(index: number): void
  /** Offers the kernels and Pythons to switch to, as the notebook's toolbar does. */
  chooseKernel(): void
}

export interface PdfDetail {
  kind: 'pdf'
  page: number
  pages: number
  /** The zoom, 1 being the size the PDF says. */
  scale: number
  /** Shows the page `page`, counted from 1. */
  goToPage(page: number): void
}

export interface ImageDetail {
  kind: 'image'
  width: number
  height: number
}

export type StatusDetail = NotebookDetail | PdfDetail | ImageDetail

interface Entry {
  path: string
  detail: StatusDetail
  /** When it was last told, so that of two tabs of one file the one used last wins. */
  at: number
}

const entries = new Map<object, Entry>()
const listeners = new Set<() => void>()
let clock = 0

function emit(): void {
  for (const listener of [...listeners]) listener()
}

/**
 * Tells the status bar what the tab `owner` shows about the file at
 * `path`; null takes it away, as when the tab closes.
 */
export function publishDetail(owner: object, path: string, detail: StatusDetail | null): void {
  if (detail === null) {
    if (entries.delete(owner)) emit()
    return
  }
  entries.set(owner, { path, detail, at: ++clock })
  emit()
}

/** What the tab used last of those showing the file at `path` told, if any. */
export function detailOf(path: string | null): StatusDetail | undefined {
  if (path === null) return undefined
  let latest: Entry | undefined
  for (const entry of entries.values()) {
    if (entry.path === path && (!latest || entry.at > latest.at)) latest = entry
  }
  return latest?.detail
}

export function activeNotebookLanguage(path: string | null): NotebookDetail['language'] {
  const detail = detailOf(path)
  return detail?.kind === 'notebook' ? detail.language : 'python'
}

export function subscribeDetails(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useStatusDetail(path: string | null): StatusDetail | undefined {
  return useSyncExternalStore(subscribeDetails, () => detailOf(path))
}

/**
 * A place typed to go to: a line, or line:column (also with a comma or a
 * space between). Null for anything else.
 */
export function parsePlace(typed: string): { line: number; column?: number } | null {
  const match = /^\s*(\d+)\s*(?:[:,，：\s]\s*(\d+))?\s*$/.exec(typed)
  if (!match) return null
  const line = Number(match[1])
  if (line < 1) return null
  if (match[2] === undefined) return { line }
  const column = Number(match[2])
  return column < 1 ? { line } : { line, column }
}
