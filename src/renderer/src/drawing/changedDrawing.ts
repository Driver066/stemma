import type { FileContent, StemmaApi } from '../../../shared/api'

/** A save can trigger the watcher's own notification. Check its version
 * before transferring the whole drawing, including embedded pictures. */
export async function changedDrawing(
  fs: Pick<StemmaApi['fs'], 'mtime' | 'read'>,
  path: string,
  basis: number | null,
  current: () => boolean
): Promise<FileContent | null> {
  if (!current()) return null
  if (basis !== null) {
    const time = await fs.mtime(path).catch(() => null)
    if (!current() || time === basis) return null
  }
  const file = await fs.read(path).catch(() => null)
  return file && current() && file.mtimeMs !== basis ? file : null
}
