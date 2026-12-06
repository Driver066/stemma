import type { IDockviewPanelProps } from 'dockview-react'
import type { Ketcher } from 'ketcher-core'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { baseName } from '../../../shared/paths'
import { describeError } from '../errors'
import { addSaver } from '../editor/registry'
import { notices } from '../fileOps'
import { t, useLocale } from '../i18n'
import { readStructureFile } from './indigo'
import { fromBase64, structureFormat } from './structureFiles'
import { show3d } from './viewer3d'
import type { StructureFormat } from './structureFiles'

/**
 * A structure file in a tab of its own, drawn and changed in Ketcher:
 * molecules with wedge bonds and stereo labels, reactions with their
 * arrows and conditions, from Ketcher's own files, MDL files and ChemDraw's
 * CDXML and CDX. Each change is saved to the file in its own format.
 */

const KetcherEditor = lazy(() => import('./KetcherEditor'))

/** As in KetcherEditor, which is loaded later. */
const VIEW_3D = 'stemma-3d'

type Props = IDockviewPanelProps<{ path: string }>

const SAVE_DELAY_MS = 800

async function writeStructure(ketcher: Ketcher, path: string, format: StructureFormat, mtimeMs: number) {
  const data = await format.save(ketcher)
  return format.binary
    ? window.stemma.fs.writeBinary(path, fromBase64(data), mtimeMs)
    : window.stemma.fs.write(path, data, mtimeMs)
}

export function StructurePanel({ params, api }: Props) {
  useLocale()
  const { path } = params
  const format = structureFormat(path)
  const [state, setState] = useState<'loading' | 'ready' | { failed: string }>('loading')
  const initial = useRef<string | null>(null)
  const ketcherRef = useRef<Ketcher | null>(null)
  const mtime = useRef(0)
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)
  const loading = useRef(true)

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
        initial.current = data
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
      const result = await writeStructure(ketcher, target, kind, mtime.current)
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
        void save()
      }
    }
  }, [])

  const onInit = (ketcher: Ketcher): void => {
    ketcherRef.current = ketcher
    loading.current = true
    void ketcher
      .setMolecule(initial.current ?? '')
      .catch((error: unknown) => setState({ failed: describeError(error) }))
      .finally(() => {
        // Loading the file is not a change to save.
        setTimeout(() => (loading.current = false), 0)
      })
    ketcher.eventBus.on('CUSTOM_BUTTON_PRESSED', (name: string) => {
      if (name !== VIEW_3D) return
      void ketcher.getMolfile().then(
        (molfile) => show3d({ data: molfile }, baseName(pathNow())),
        (error: unknown) => notices.publish(t('structure.cannot3d', { error: describeError(error) }))
      )
    })
    ketcher.editor.subscribe('change', () => {
      if (loading.current) return
      if (pending.current !== null) clearTimeout(pending.current)
      pending.current = setTimeout(() => void save(), SAVE_DELAY_MS)
    })
  }

  return (
    <div className="structure-panel" data-path={path}>
      {typeof state === 'object' ? (
        <p className="muted structure-message" role="alert">
          {t('structure.cannotOpen', { file: baseName(path), error: state.failed })}
        </p>
      ) : state === 'loading' ? (
        <p className="muted structure-message">{t('structure.loading')}</p>
      ) : (
        <Suspense fallback={<p className="muted structure-message">{t('structure.loading')}</p>}>
          <KetcherEditor onInit={onInit} />
        </Suspense>
      )}
    </div>
  )
}
