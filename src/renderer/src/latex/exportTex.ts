import { isTextNote } from '../../../shared/drawing'
import { baseName, splitExtension, parentDir, joinPath } from '../../../shared/paths'
import { isExported, noteToTex, plotFences, typesetsCjk } from '../../../shared/texExport'
import type { TexProfile } from '../../../shared/texProfiles'
import { handlesCjk } from '../../../shared/texProfiles'
import { defaultTitle } from '../editor/callouts'
import { copyPath, reviewVersions } from '../components/VersionDialog'
import { documentText, flushDocument, hasUnsavedChanges } from '../editor/registry'
import { describeError } from '../errors'
import { notices, openPathBeside, toasts } from '../fileOps'
import { t } from '../i18n'
import { notePlotValues, valuesInOrder } from '../print/plotValues'
import { getSettings } from '../settings'
import { buildTex } from './builds'
import { planPlotPictures } from './plotPictures'
import type { PlotPicture } from './plotPictures'

/** Store only a fingerprint, scoped to this note in this folder. Missing metadata means ask. */
async function fingerprint(text: string): Promise<string | null> {
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}

function lastExport(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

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
  let target = joinPath(parentDir(path), `${splitExtension(baseName(path)).stem}.tex`)
  try {
    const root = (await window.stemma.workspace.current())?.root
    if (!root) return
    const key = 'stemma.texExport.' + JSON.stringify([root, path])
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
    const unsaved = hasUnsavedChanges(target)
    const live = unsaved ? documentText(target) : null
    const known = lastExport(key)
    const needsReview = unsaved || (existing && (!known || known !== await fingerprint(existing.content)))
    // A note in Chinese would come out without it: a profile that can show it is used instead.
    // Only what the LaTeX puts on the page counts, not front matter, comments or the names of pictures.
    // Plots use the values the note gives before them, as the editor draws them.
    const blocks = await notePlotValues(note.content, settings.valueScope)
    // Every plot as a picture, or with TikZ only those in three dimensions, which it cannot draw.
    const original = target
    const pending: PlotPicture[] = []
    const convert = async (using: TexProfile): Promise<string> => {
      pending.length = 0
      const lookup = valuesInOrder(blocks)
      const sources = plotFences(note.content).map(({ source, fence }) => ({ source, fence, known: lookup(source) }))
      const made = await planPlotPictures(
        pending, sources, parentDir(target), splitExtension(baseName(target)).stem,
        target === original ? existing?.content ?? null : null, using.plots !== 'picture'
      )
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
    if (needsReview) {
      const copy = await copyPath(target)
      if ((await window.stemma.workspace.current())?.root !== root) return
      const choice = await reviewVersions({
        kind: unsaved ? 'unsaved' : 'export',
        path: target, copy, before: live ?? existing?.content ?? '', after: tex
      })
      if (choice === 'cancel') return
      if (choice === 'copy') {
        target = copy
        // Pictures also get the new stem. The original manuscript keeps its original figures.
        tex = await convert(profile)
      }
    }
    const expected = target === original ? existing : null
    const unchanged = async (): Promise<boolean> => {
      if ((await window.stemma.workspace.current())?.root !== root) return false
      if (await window.stemma.fs.mtime(target) !== (expected?.mtimeMs ?? null)) return false
      if (expected && (await window.stemma.fs.read(target)).content !== expected.content) return false
      return !hasUnsavedChanges(target)
    }
    if (!await unchanged()) return notices.publish(t('versions.changed'))
    for (const picture of pending) {
      if (picture.mtime === null) await window.stemma.fs.createBinary(picture.path, picture.bytes)
      else if (!(await window.stemma.fs.writeBinary(picture.path, picture.bytes, picture.mtime)).ok) {
        return notices.publish(t('versions.changed'))
      }
    }
    if (pending.length && !await unchanged()) return notices.publish(t('versions.changed'))
    if (!expected) await window.stemma.fs.createBinary(target, new TextEncoder().encode(tex))
    else if (!(await window.stemma.fs.write(target, tex, expected.mtimeMs)).ok) {
      return notices.publish(t('versions.changed'))
    }
    if (target === original) {
      const hash = await fingerprint(tex)
      try {
        if (hash) localStorage.setItem(key, hash)
        else localStorage.removeItem(key)
      } catch {
        // If storage is unavailable, the next export will ask again.
      }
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
