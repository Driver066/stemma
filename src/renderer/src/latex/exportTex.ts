import { isTextNote } from '../../../shared/drawing'
import { baseName, splitExtension, parentDir, joinPath } from '../../../shared/paths'
import { isExported, noteToTex, plotFences, typesetsCjk } from '../../../shared/texExport'
import type { TexProfile } from '../../../shared/texProfiles'
import { handlesCjk } from '../../../shared/texProfiles'
import { defaultTitle } from '../editor/callouts'
import { flushDocument, hasUnsavedChanges } from '../editor/registry'
import { describeError } from '../errors'
import { notices, openPathBeside, toasts } from '../fileOps'
import { t } from '../i18n'
import { notePlotValues, valuesInOrder } from '../print/plotValues'
import { getSettings } from '../settings'
import { buildTex } from './builds'
import { writePlotPictures } from './plotPictures'

/**
 * File > Export to LaTeX: writes the open note as a `.tex` file beside it,
 * by the export profile chosen in the settings, and opens that file beside
 * the note, ready to build. A file of that name that an export did not
 * make is left alone.
 *
 * With `build`, as File > Export to LaTeX and Build PDF does, the LaTeX is
 * built straight away instead of opened: the PDF opens beside the note, and
 * a build that goes wrong shows its problems in the panel below.
 */
export async function exportTex(path: string | null, { build = false }: { build?: boolean } = {}): Promise<void> {
  if (path === null || !isTextNote(path)) {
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
    // Only what the LaTeX puts on the page counts, not front matter, comments or the names of pictures.
    // Plots use the values the note gives before them, as the editor draws them.
    const blocks = await notePlotValues(note.content, settings.valueScope)
    // Every plot as a picture, or with TikZ only those in three dimensions, which it cannot draw.
    const pictures: { all?: (string | null)[]; solid?: (string | null)[] } = {}
    const convert = async (using: TexProfile): Promise<string> => {
      const all = using.plots === 'picture'
      if (!pictures.all && !(all ? pictures.all : pictures.solid)) {
        const lookup = valuesInOrder(blocks)
        const sources = plotFences(note.content).map(({ source, fence }) => ({ source, fence, known: lookup(source) }))
        const written = await writePlotPictures(sources, parentDir(target), splitExtension(baseName(target)).stem, existing?.content ?? null, !all)
        if (all) pictures.all = written
        else pictures.solid = written
      }
      const made = pictures.all ?? pictures.solid
      return noteToTex(note.content, using, {
        translate: t,
        notePath: path,
        files,
        calloutTitle: defaultTitle,
        plotValues: valuesInOrder(blocks),
        plotPicture: (index) => made?.[index] ?? null,
        macros: settings.mathMacros
      })
    }
    let profile = chosen
    let switched = false
    let tex = await convert(chosen)
    if (!handlesCjk(chosen) && typesetsCjk(tex)) {
      const other = settings.texExportProfiles.find((candidate) => candidate.standalone && handlesCjk(candidate))
      if (other) {
        profile = other
        switched = true
        tex = await convert(other)
      } else {
        notices.publish(t('exportTex.noCjk', { profile: chosen.name }))
      }
    }
    const written = await window.stemma.fs.write(target, tex, existing?.mtimeMs)
    if (!written.ok) {
      notices.publish(t('exportTex.exists', { file: baseName(target) }))
      return
    }
    if (!build) openPathBeside(target, path)
    toasts.publish(
      switched
        ? t('exportTex.doneWithCjk', { file: baseName(target), profile: profile.name, chosen: chosen.name })
        : t(build ? 'exportTex.building' : 'export.done', { file: baseName(target) })
    )
    if (build) await buildTex(target, { beside: path })
  } catch (error) {
    notices.publish(t('export.failed', { file: baseName(path), reason: describeError(error) }))
  }
}
