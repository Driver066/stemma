import { ImagePlus } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MaskedPicture } from '../../../shared/imageTape'
import { t } from '../i18n'
import { importImage, pictureUrl } from './media'
import { PictureTape } from './PictureTape'

export function PictureField({ picture, preview, change }: {
  picture?: MaskedPicture; preview: boolean; change: (picture: MaskedPicture) => void
}) {
  const file = useRef<HTMLInputElement>(null)
  const latestChange = useRef(change)
  useLayoutEffect(() => { latestChange.current = change }, [change])
  const [error, failed] = useState(false)
  const [busy, pending] = useState(false)
  async function take(image?: File) {
    if (!image || busy || preview) return
    pending(true)
    failed(false)
    try {
      const path = await importImage(image)
      if (file.current) latestChange.current({ path, regions: [] })
    } catch { failed(true) } finally { pending(false) }
  }
  useEffect(() => {
    const panel = file.current?.closest<HTMLElement>('.study-panel')
    if (!panel) return
    function paste(event: ClipboardEvent) {
      const image = event.clipboardData?.files[0]
      if (event.defaultPrevented || !image?.type.startsWith('image/') ||
          (event.target as HTMLElement).closest('input, textarea, [contenteditable]')) return
      event.preventDefault()
      void take(image)
    }
    panel.addEventListener('paste', paste)
    return () => panel.removeEventListener('paste', paste)
  })
  return <div className="card-stack">
    {picture && <PictureTape key={picture.path + preview} url={pictureUrl(picture.path)} regions={picture.regions}
      change={preview ? undefined : (regions) => change({ ...picture, regions })}/>}
    {!preview && <>
      <input hidden ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
        onChange={(e) => { void take(e.target.files?.[0]); e.target.value = '' }}/>
      <button type="button" className={picture ? 'card-link' : 'card-image-pick'} disabled={busy}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void take(e.dataTransfer.files[0]) }}
        onClick={() => file.current?.click()}><ImagePlus size={18}/>{t(picture ? 'cards.replaceImage' : 'cards.pickImage')}</button>
      <button type="button" className="card-link" disabled={busy} onClick={async () => {
        try {
          const items = await navigator.clipboard.read()
          const item = items.find((v) => v.types.includes('image/png'))
          if (!item) return failed(true)
          await take(new File([await item.getType('image/png')], 'image.png', { type: 'image/png' }))
        } catch { failed(true) }
      }}>{t('cards.paste')}</button>
    </>}
    {error && <span role="alert">{t('cards.imageFailed')}</span>}
  </div>
}
