import { isImage, isNote } from '../../../shared/links'
import { baseName, splitExtension, parentDir, joinPath } from '../../../shared/paths'
import { withoutHidden } from '../../../shared/noteMarkdown'
import { isExported, noteToTex } from '../../../shared/texExport'
import { handlesCjk, hasCjk } from '../../../shared/texProfiles'
import { defaultTitle } from '../editor/callouts'
import { flushDocument, hasUnsavedChanges } from '../editor/registry'
import { describeError } from '../errors'
import { notices, openPathBeside, toasts } from '../fileOps'
import { t } from '../i18n'
import { getSettings } from '../settings'

/**
 * File > Export to LaTeX: writes the open note as a `.tex` file beside it,
 * by the export profile chosen in the settings, and opens that file beside
 * the note, ready to build. A file of that name that an export did not
 * make is left alone.
 */
export async function exportTex(path: string | null): Promise<void> {
  if (path === null || !isNote(path)) {
    notices.publish(t('exportTex.onlyNotes'))
    return
  }
  await flushDocument(path)
  // The LaTeX is made from the file on disk: a save that failed would leave out the latest edits.
  if (hasUnsavedChanges(path)) {
    notices.publish(t('export.unsaved', { file: baseName(path) }))
    return
  }
  const settings = getSettings()
  const chosen =
    settings.texExportProfiles.find((candidate) => candidate.id === settings.texExportProfile) ??
    settings.texExportProfiles[0]
  const target = joinPath(parentDir(path), `${splitExtension(baseName(path)).stem}.tex`)
  try {
    // A file there that cannot be read, such as a very large one, is not taken for none.
    const there = (await window.stemma.fs.mtime(target)) !== null
    const [note, files, existing] = await Promise.all([
      window.stemma.fs.read(path),
      window.stemma.fs.files(),
      there ? window.stemma.fs.read(target) : null
    ])
    if (existing && !isExported(existing.content)) {
      notices.publish(t('exportTex.exists', { file: baseName(target) }))
      return
    }
    // A note in Chinese would come out without it: a profile that can show it is used instead.
    let profile = chosen
    let switched = false
    // Only what is exported counts: not front matter or comments, but the title made from the name.
    const shown =
      withoutPictureNames(withoutHidden(note.content)) + (chosen.title ? `\n${splitExtension(baseName(path)).stem}` : '')
    if (hasCjk(shown) && !handlesCjk(chosen)) {
      const other = settings.texExportProfiles.find((candidate) => candidate.standalone && handlesCjk(candidate))
      if (other) {
        profile = other
        switched = true
      } else {
        notices.publish(t('exportTex.noCjk', { profile: chosen.name }))
      }
    }
    const tex = noteToTex(note.content, profile, { notePath: path, files, calloutTitle: defaultTitle })
    const written = await window.stemma.fs.write(target, tex, existing?.mtimeMs)
    if (!written.ok) {
      notices.publish(t('exportTex.exists', { file: baseName(target) }))
      return
    }
    openPathBeside(target, path)
    toasts.publish(
      switched
        ? t('exportTex.doneWithCjk', { file: baseName(target), profile: profile.name, chosen: chosen.name })
        : t('export.done', { file: baseName(target) })
    )
  } catch (error) {
    notices.publish(t('export.failed', { file: baseName(path), reason: describeError(error) }))
  }
}

/**
 * The text without the names of embedded pictures. They are only read as
 * file names, which every profile can do (texFileName), and are not shown,
 * so a picture named in Chinese does not make the note need a profile for
 * Chinese. Embedded notes are shown by name and stay.
 */
function withoutPictureNames(text: string): string {
  return text
    .replace(/!\[\[([^\]|#^]*)[^\]]*\]\]/g, (embed, target: string) => (isImage(target.trim()) ? '' : embed))
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '')
}
