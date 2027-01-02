import { workspaceFileUrl } from '../../../shared/api'
import { markdownAddressFor } from '../../../shared/links'
import { saveAttachments } from '../editor/attachments'
import { fileVersion } from '../links/fileIndex'
import { t } from '../i18n'

export const pictureUrl = (path: string) => /^https?:\/\//i.test(path) ? path : workspaceFileUrl(path, fileVersion(path))
/** Root-relative embeds survive combining selections from different folders. */
export const pictureLink = (path: string) => '![](/' + markdownAddressFor(path, '').replaceAll('(', '%28').replaceAll(')', '%29') + ')'

export async function keepImage(data: Uint8Array, source: string, ext = 'png'): Promise<string> {
  const name = 'Stemma-' + crypto.randomUUID() + '.' + ext
  const [saved] = await saveAttachments([{ name, data }], source)
  if (!saved) throw new Error(t('cards.imageFailed'))
  return saved.path
}

export async function importImage(file: File): Promise<string> {
  const ext = /^image\/(png|jpe?g|webp|gif|bmp)$/i.exec(file.type)?.[1]
  if (!ext || file.size > 64 * 1024 * 1024) throw new Error(t('cards.imageFailed'))
  const image = await createImageBitmap(file)
  image.close()
  return keepImage(new Uint8Array(await file.arrayBuffer()), '', ext)
}
