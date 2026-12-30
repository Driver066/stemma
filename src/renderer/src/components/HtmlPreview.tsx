import type { EditorView } from '@codemirror/view'
import DOMPurify from 'dompurify'
import { useEffect, useState } from 'react'
import { workspaceFileUrl } from '../../../shared/api'
import { isSameOrInside } from '../../../shared/paths'
import { previewAssetPath, styleText } from '../editor/htmlAssets'
import { documentText, subscribeStatus } from '../editor/registry'
import { diskChanges } from '../fileOps'
import { fileVersion } from '../links/fileIndex'
import './htmlPreview.css'

interface Props {
  view: EditorView
  path: string
  locale: 'zh-CN' | 'en'
  revision: number
}

// Even CSS (including @import, url(), fonts and image-set) gets no network or filesystem access.
const policy = "default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:"

async function picture(file: string, remaining: number, signal: AbortSignal): Promise<string> {
  const response = await fetch(workspaceFileUrl(file, fileVersion(file)), { signal })
  // The base64 copy takes four characters per three bytes, plus the data URL header.
  const limit = Math.floor(remaining * 3 / 4)
  if (!response.ok || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    return ''
  }
  const blob = await response.blob()
  if (blob.size > limit || !blob.type.startsWith('image/')) return ''
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.readAsDataURL(blob)
  })
}

async function renderPage(
  source: string, path: string, styles: Map<string, string | null>, images: Set<string>, signal: AbortSignal
): Promise<string> {
  // The template's owner document has no browsing context. No original img, stylesheet,
  // custom element or frame can start loading while the source is being cleaned.
  const doc = document.createElement('template').content.ownerDocument
  const root = doc.createElement('html')
  root.innerHTML = source
  DOMPurify.sanitize(root, {
    IN_PLACE: true,
    WHOLE_DOCUMENT: true,
    ALLOWED_TAGS: [
      'title', 'style', 'link', 'main', 'header', 'footer', 'article', 'section', 'aside', 'nav', 'address',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div', 'span', 'br', 'hr', 'wbr', 'a', 'img', 'figure', 'figcaption',
      'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'th', 'tr', 'td',
      'pre', 'code', 'kbd', 'samp', 'var', 'em', 'strong', 'b', 'i', 'u', 's', 'sub', 'sup', 'small', 'mark', 'abbr',
      'q', 'blockquote', 'cite', 'ins', 'del', 'time', 'details', 'summary', 'ruby', 'rt', 'rp', 'bdi', 'bdo'
    ],
    ALLOWED_ATTR: [
      'class', 'id', 'style', 'title', 'lang', 'dir', 'hidden', 'open', 'width', 'height', 'alt',
      'rel', 'media', 'href', 'src', 'start', 'reversed', 'colspan', 'rowspan', 'scope', 'span'
    ]
  })
  // Consume resource references ourselves. Even ordinary hyperlinks must not navigate the frame.
  for (const node of root.querySelectorAll('[href]:not(link)')) node.removeAttribute('href')
  for (const node of root.querySelectorAll('[src]:not(img)')) node.removeAttribute('src')
  // Bound the amount of material a small document can pull into its serialized preview.
  let remaining = 16 * 1024 * 1024
  let requests = 64
  for (const node of root.querySelectorAll('link, img[src]')) {
    signal.throwIfAborted()
    const sheet = node.localName === 'link'
    const attr = sheet ? 'href' : 'src'
    const file = previewAssetPath(path, node.getAttribute(attr) ?? '', sheet ? 'style' : 'image')
    node.removeAttribute(attr)
    if (!file || remaining <= 0 || requests <= 0 || (sheet && node.getAttribute('rel')?.toLowerCase() !== 'stylesheet')) {
      if (sheet) node.remove()
      continue
    }
    requests--
    if (sheet) {
      const opened = documentText(file)
      styles.set(file, opened)
      const css = opened ?? await window.stemma.fs.read(file).then((result) => result.content, () => '')
      const style = doc.createElement('style')
      style.media = node.getAttribute('media') ?? ''
      if (css.length <= remaining) {
        style.textContent = styleText(css)
        remaining -= css.length
      }
      node.replaceWith(style)
    } else {
      images.add(file)
      const data = await picture(file, remaining, signal).catch(() => '')
      if (data && data.length <= remaining) {
        node.setAttribute('src', data)
        remaining -= data.length
      }
    }
  }
  return '<!doctype html><meta http-equiv="Content-Security-Policy" content="' + policy + '">' + root.innerHTML
}

export function HtmlPreview({ view, path, locale, revision }: Props) {
  // Create a frame only once the sanitized document is ready. Navigating
  // an already mounted empty frame is blocked by the app's navigation guard.
  const [html, setHtml] = useState<string | null>()
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const styles = new Map<string, string | null>()
    const images = new Set<string>()
    let timer: ReturnType<typeof setTimeout> | undefined
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(() => setRefresh((value) => value + 1), 120)
    }
    const offStatus = subscribeStatus(() => {
      for (const [file, previous] of styles) if (documentText(file) !== previous) return later()
    })
    const offDisk = diskChanges.subscribe((paths) => {
      if (paths.some((change) => [...styles.keys(), ...images].some((file) => isSameOrInside(file, change)))) later()
    })
    const show = (page: string | null) => {
      if (!controller.signal.aborted) setHtml(page)
    }
    void renderPage(view.state.doc.toString(), path, styles, images, controller.signal).then(show, () => show(null))
    return () => {
      controller.abort()
      clearTimeout(timer)
      offStatus()
      offDisk()
    }
  }, [view, path, revision, refresh])

  if (html === undefined) return null
  if (html === null) return <p role="alert">{locale === 'zh-CN' ? '无法预览此 HTML 文件。' : 'Could not preview this HTML file.'}</p>
  return (
    <iframe
      key={html}
      className="html-preview"
      title={locale === 'zh-CN' ? 'HTML 静态预览' : 'Static HTML preview'}
      sandbox=""
      referrerPolicy="no-referrer"
      srcDoc={html}
    />
  )
}
