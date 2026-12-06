import type { IDockviewPanelProps } from 'dockview-react'
import type { Ketcher } from 'ketcher-core'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { joinElectrons, keepsElectrons, splitCdx, splitElectrons } from '../../../shared/chemistry/electrons'
import type { Electrons } from '../../../shared/chemistry/electrons'
import { baseName } from '../../../shared/paths'
import { describeError } from '../errors'
import { addSaver } from '../editor/registry'
import { createPath, notices, openPath } from '../fileOps'
import { t, useLocale } from '../i18n'
import { readStructureFile } from './indigo'
import { ElectronToolbar } from './ElectronToolbar'
import type { ElectronLayer, ElectronSettings } from './electronLayer'
import { fromBase64, structureFormat } from './structureFiles'
import { show3d } from './viewer3d'
import type { StructureFormat } from './structureFiles'

/**
 * A structure file in a tab of its own, drawn and changed in Ketcher:
 * molecules with wedge bonds and stereo labels, reactions with their
 * arrows and conditions, from Ketcher's own files, MDL files and ChemDraw's
 * CDXML and CDX. Each change is saved to the file in its own format; the
 * lone pairs, charges and curved arrows drawn over it go into a .ket or
 * .cdxml file with it.
 */

const KetcherEditor = lazy(() => import('./KetcherEditor'))

/** As in KetcherEditor, which is loaded later. */
const VIEW_3D = 'stemma-3d'

type Props = IDockviewPanelProps<{ path: string }>

const SAVE_DELAY_MS = 800

async function writeStructure(ketcher: Ketcher, path: string, format: StructureFormat, mtimeMs: number, electrons: Electrons | null) {
  const data = await format.save(ketcher)
  return format.binary
    ? window.stemma.fs.writeBinary(path, fromBase64(data), mtimeMs)
    : window.stemma.fs.write(path, joinElectrons(path, data, electrons), mtimeMs)
}

/** A file beside `path` with another extension, under a name not yet taken. */
async function freePath(path: string, extension: string): Promise<string> {
  const stem = path.replace(/\.[^./\\]+$/, '')
  for (let n = 1; ; n++) {
    const candidate = `${stem}${n === 1 ? '' : ` ${n}`}.${extension}`
    if ((await window.stemma.fs.mtime(candidate)) === null) return candidate
  }
}

export function StructurePanel({ params, api }: Props) {
  useLocale()
  const { path } = params
  const format = structureFormat(path)
  const [state, setState] = useState<'loading' | 'ready' | { failed: string }>('loading')
  const initial = useRef<string | null>(null)
  const ketcherRef = useRef<Ketcher | null>(null)
  const editorRef = useRef<unknown>(null)
  const mtime = useRef(0)
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)
  const loading = useRef(true)
  const root = useRef<HTMLDivElement>(null)
  const kept = useRef<Electrons | null>(null)
  const layer = useRef<ElectronLayer | null>(null)
  const [electrons, setElectrons] = useState<ElectronSettings | null>(null)
  /** What ChemDraw drew that saving here would lose, until a way on is picked: nothing is saved meanwhile. */
  const [held, setHeld] = useState<{ marks: boolean; arrows: boolean } | null>(null)
  const holding = useRef(false)
  const heldChanges = useRef(false)

  useEffect(() => {
    api.setTitle(baseName(path))
  }, [api, path])

  useEffect(() => {
    let current = true
    if (!format) {
      setState({ failed: t('structure.unknownFormat') })
      return
    }
    Promise.all([window.stemma.fs.mtime(path), readStructureFile(path)]).then(
      ([mtimeMs, data]) => {
        if (!current) return
        const split = format.binary ? (/\.cdx$/i.test(path) ? splitCdx(data) : { structure: data, electrons: null }) : splitElectrons(path, data)
        initial.current = split.structure
        kept.current = split.electrons
        // A .cdx file keeps none of them; a .cdxml file all but the curved arrows, for ChemDraw.
        const losing = split.chemDraw && (format.binary ? split.chemDraw : { marks: 0, arrows: split.chemDraw.arrows })
        if (losing && (losing.marks > 0 || losing.arrows > 0)) {
          holding.current = true
          setHeld({ marks: losing.marks > 0, arrows: losing.arrows > 0 })
        }
        mtime.current = mtimeMs ?? 0
        setState('ready')
      },
      (error: unknown) => current && setState({ failed: describeError(error) })
    )
    return () => {
      current = false
    }
    // Read once: a rename keeps what is drawn.
  }, [])

  const pathNow = (): string => (api.getParameters() as { path?: string } | undefined)?.path ?? path

  /** The save under way, and whether the last one failed: its changes are still not on disk. */
  const saving = useRef<Promise<void>>(Promise.resolve())
  const failed = useRef(false)

  const write = async (): Promise<void> => {
    const ketcher = ketcherRef.current
    const target = pathNow()
    const kind = structureFormat(target)
    if (!ketcher || !kind) return
    try {
      const result = await writeStructure(ketcher, target, kind, mtime.current, layer.current?.export() ?? null)
      failed.current = !result.ok
      if (result.ok) mtime.current = result.mtimeMs
      else notices.publish(t('structure.saveConflict', { file: baseName(target) }))
    } catch (error) {
      failed.current = true
      notices.publish(t('structure.saveFailed', { file: baseName(target), error: describeError(error) }))
    }
  }

  // One save at a time, each after the one before, so that the file ends as drawn last.
  const save = (): Promise<void> => {
    pending.current = null
    saving.current = saving.current.then(write)
    return saving.current
  }

  useEffect(() => {
    // Before the window closes or another folder opens, what is drawn is saved, and the file named if it could not be.
    const removeSaver = addSaver(async () => {
      if (pending.current !== null) {
        clearTimeout(pending.current)
        await save()
      } else await saving.current
      return failed.current ? [pathNow()] : []
    })
    return () => {
      removeSaver()
      // What is not saved yet is saved when the tab closes.
      if (pending.current !== null) {
        clearTimeout(pending.current)
        void save().finally(() => layer.current?.dispose())
      } else layer.current?.dispose()
    }
  }, [])

  /** A change to save, a moment after the last. */
  const changed = (): void => {
    if (loading.current) return
    if (holding.current) {
      heldChanges.current = true
      return
    }
    if (pending.current !== null) clearTimeout(pending.current)
    pending.current = setTimeout(() => void save(), SAVE_DELAY_MS)
  }

  /** Saving here after all, with what it loses. */
  const keepHere = (): void => {
    holding.current = false
    setHeld(null)
    if (heldChanges.current) changed()
  }

  /** What is drawn, as a file that keeps the electrons too: CDXML for ChemDraw's files, otherwise KET. */
  const copyKeeping = async (): Promise<void> => {
    const ketcher = ketcherRef.current
    if (!ketcher) return
    const extension = /\.cdx(ml)?$/i.test(pathNow()) ? 'cdxml' : 'ket'
    try {
      const target = await freePath(pathNow(), extension)
      const data = extension === 'cdxml' ? await ketcher.getCDXml() : await ketcher.getKet()
      const failed = await createPath(target, 'file')
      if (failed) throw new Error(failed)
      const written = await window.stemma.fs.write(target, joinElectrons(target, data, layer.current?.export() ?? null), (await window.stemma.fs.mtime(target)) ?? 0)
      if (!written.ok) throw new Error(baseName(target))
      openPath(target)
    } catch (error) {
      notices.publish(t('electrons.copyFailed', { error: describeError(error) }))
    }
  }

  const onInit = (ketcher: Ketcher): void => {
    // Ketcher may say it is ready more than once for the same editor: it is set up once.
    if (ketcherRef.current === ketcher && editorRef.current === ketcher.editor) return
    ketcherRef.current = ketcher
    editorRef.current = ketcher.editor
    loading.current = true
    void ketcher
      .setMolecule(initial.current ?? '')
      .catch((error: unknown) => setState({ failed: describeError(error) }))
      .finally(() => {
        // Loading the file is not a change to save.
        setTimeout(() => (loading.current = false), 0)
        void import('./electronLayer').then(({ ElectronLayer }) => {
          if (!root.current || ketcherRef.current !== ketcher) return
          // What an earlier editor had drawn is kept.
          if (layer.current) kept.current = layer.current.export()
          layer.current?.dispose()
          layer.current = new ElectronLayer(ketcher, root.current, kept.current, changed, (settings) => setElectrons({ ...settings }))
          setElectrons({ ...layer.current.current })
        })
      })
    ketcher.eventBus.on('CUSTOM_BUTTON_PRESSED', (name: string) => {
      if (name !== VIEW_3D) return
      void ketcher.getMolfile().then(
        (molfile) => show3d({ data: molfile }, baseName(pathNow())),
        (error: unknown) => notices.publish(t('structure.cannot3d', { error: describeError(error) }))
      )
    })
    ketcher.editor.subscribe('change', changed)
  }

  // Made once: Ketcher starts over when its props change, as they would each time the toolbar does.
  const ketcherEditor = useMemo(() => <KetcherEditor onInit={onInit} />, [])

  const extension = /\.([a-z]+)$/i.exec(pathNow())?.[1].toLowerCase() ?? ''
  const notKept =
    electrons && layer.current && !layer.current.isEmpty && !keepsElectrons(pathNow())
      ? { format: extension, copyAs: extension === 'cdx' ? 'cdxml' : 'ket', onCopy: () => void copyKeeping() }
      : null

  return (
    <div className="structure-panel" data-path={path} ref={root}>
      {typeof state === 'object' ? (
        <p className="muted structure-message" role="alert">
          {t('structure.cannotOpen', { file: baseName(path), error: state.failed })}
        </p>
      ) : state === 'loading' ? (
        <p className="muted structure-message">{t('structure.loading')}</p>
      ) : (
        <Suspense fallback={<p className="muted structure-message">{t('structure.loading')}</p>}>
          {ketcherEditor}
          {electrons && (
            <ElectronToolbar
              settings={electrons}
              onTool={(tool) => layer.current?.setTool(tool)}
              onAuto={(on) => layer.current?.setAutoLonePairs(on)}
              onStyle={(style) => layer.current?.setStyle(style)}
              notKept={notKept}
              held={
                held && {
                  text: t(/\.cdx$/i.test(pathNow()) ? 'electrons.chemDrawHeldCdx' : 'electrons.chemDrawHeldCdxml', {
                    things: [held.marks && t('electrons.chemDrawMarks'), held.arrows && t('electrons.chemDrawArrows')]
                      .filter(Boolean)
                      .join(t('electrons.chemDrawAnd'))
                  }),
                  copyAs: 'cdxml',
                  onCopy: () => void copyKeeping(),
                  onKeep: keepHere
                }
              }
            />
          )}
        </Suspense>
      )}
    </div>
  )
}
