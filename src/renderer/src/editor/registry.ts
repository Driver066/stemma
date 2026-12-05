import type { DocumentSaver } from './saver'

/** The savers of all open documents, keyed by workspace-relative path. */
const savers = new Map<string, DocumentSaver>()

export function registerSaver(path: string, saver: DocumentSaver): () => void {
  savers.set(path, saver)
  return () => {
    if (savers.get(path) === saver) savers.delete(path)
  }
}

export function flushDocument(path: string): Promise<void> {
  return savers.get(path)?.flush() ?? Promise.resolve()
}

/**
 * Saves every open document. Resolves to the paths that still have unsaved
 * changes afterwards, because of a conflict or a failed write.
 */
export async function flushAllDocuments(): Promise<string[]> {
  await Promise.all([...savers.values()].map((saver) => saver.flush()))
  return [...savers].filter(([, saver]) => saver.isDirty).map(([path]) => path)
}
