import { invertedEffects, isolateHistory } from '@codemirror/commands'
import { StateEffect, StateField } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { attachmentName } from '../../../shared/links'
import { attachmentUrl, availableAttachmentName } from '../../../shared/notebook'
import { attachments, embedPictures } from '../editor/attachments'
import { resolveAttachment } from '../editor/notePath'
import { t } from '../i18n'

type Pictures = Record<string, unknown> | undefined
const replacePictures = StateEffect.define<Pictures>()

/** nbformat stores raster pictures as base64, but SVG as text. */
function readPicture(file: File): Promise<string> {
  if (file.type === 'image/svg+xml') return file.text()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const data = String(reader.result).split(',')[1]
      if (data) resolve(data)
      else reject(new Error(t('ctx.pictureFailed')))
    }
    reader.readAsDataURL(file)
  })
}

/** Store the image and its Markdown in the same undoable edit. Existing
 * attachments, including unknown MIME bundles, must survive a round trip. */
export function notebookAttachments(get: () => unknown, set: (attachments: Pictures) => void): Extension {
  function current(): Pictures {
    const value = get()
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
  }
  const pictures = StateField.define<Pictures>({
    create: current,
    update(value, tr) {
      for (const effect of tr.effects) if (effect.is(replacePictures)) return effect.value
      return tr.docChanged ? current() : value
    }
  })
  return [
    pictures,
    resolveAttachment.from(pictures, (files) => {
      // A cursor movement should not have to decode a large pasted picture again.
      const cache = new Map<string, string | null>()
      return (name) => {
        if (!cache.has(name)) cache.set(name, attachmentUrl(files, name))
        return cache.get(name) ?? null
      }
    }),
    invertedEffects.of((tr) => tr.effects.some((effect) => effect.is(replacePictures))
      ? [replacePictures.of(tr.startState.field(pictures))] : []),
    EditorView.updateListener.of((update) => {
      if (update.transactions.some((tr) => tr.effects.some((effect) => effect.is(replacePictures)))) {
        set(update.state.field(pictures))
      }
    }),
    attachments,
    embedPictures.of(async (view, files, target) => {
      const contents = await Promise.all(files.map(({ file }) => readPicture(file)))
      const place = target()
      if (!place) return
      const attachments = { ...current() }
      const links = files.map(({ file, name }, index) => {
        // Keep the destination a single Markdown token in Jupyter too.
        const safe = attachmentName(name).replace(/[^\p{L}\p{N}_.-]+/gu, '-')
        const given = availableAttachmentName(safe, attachments)
        attachments[given] = { [file.type]: contents[index] }
        return `![${given}](attachment:${given})`
      })
      const insert = links.join(' ')
      const { from, to } = place
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + insert.length },
        effects: replacePictures.of(attachments),
        annotations: isolateHistory.of('full'),
        userEvent: 'input.paste',
        scrollIntoView: true
      })
    })
  ]
}
