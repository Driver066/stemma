import type { Ketcher } from 'ketcher-core'
import { forwardRef, lazy, Suspense, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { joinElectrons, splitElectrons } from '../../../shared/chemistry/electrons'
import { isTextNote } from '../../../shared/drawing'
import { ElectronToolbar } from '../chemistry/ElectronToolbar'
import type { ElectronLayer, ElectronSettings } from '../chemistry/electronLayer'
import type { HotkeyLayer } from '../chemistry/hotkeyLayer'
import { useStructureLook } from '../chemistry/structureLook'
import { show3d } from '../chemistry/viewer3d'
import { editDocument } from '../editor/registry'
import { describeError } from '../errors'
import { notices } from '../fileOps'
import { t, useLocale } from '../i18n'
import { chemistryDraft, DRAFT_KET } from './chemistryDraft'
import type { DraftPageHandle, DraftPageProps } from './types'

const KetcherEditor = lazy(() => import('../chemistry/KetcherEditor'))

/** As in KetcherEditor, which is loaded later. */
const VIEW_3D = 'stemma-3d'
const STRUCTURE_LOOK = 'stemma-look'

const KEEP_DELAY_MS = 300

/** Whether Ketcher's drawing has nothing on it. */
function blank(ketcher: Ketcher): boolean {
  const struct = ketcher.editor.struct() as unknown as { isBlank?(): boolean; atoms?: { size: number } }
  return struct.isBlank ? struct.isBlank() : (struct.atoms?.size ?? 0) === 0
}

/**
 * Puts `structure` on Ketcher's canvas. Nothing clears the canvas at once:
 * Ketcher would take an empty text for SMILES to convert, and if that never
 * comes back its loading dots stay over the drawing that was cleared.
 */
function showStructure(ketcher: Ketcher, structure: string): Promise<void> {
  if (structure.trim() !== '') return ketcher.setMolecule(structure)
  ketcher.editor.clear()
  return Promise.resolve()
}

/**
 * The structure draft: Ketcher in the scratchpad, as in a structure file's
 * tab, with the electron tools. What is drawn is kept as the draft a
 * moment after each change, and it can go into the note in front as a
 * ```smiles block.
 */
const ChemistryDraftPage = forwardRef<DraftPageHandle, DraftPageProps>(function ChemistryDraftPage({ activePath }, ref) {
  useLocale()
  const [ready, setReady] = useState(chemistryDraft.loaded())
  const root = useRef<HTMLDivElement>(null)
  const ketcherRef = useRef<Ketcher | null>(null)
  const look = useStructureLook()
  const editorRef = useRef<unknown>(null)
  const layer = useRef<ElectronLayer | null>(null)
  const hotkeys = useRef<HotkeyLayer | null>(null)
  const [electrons, setElectrons] = useState<ElectronSettings | null>(null)
  /** What this page last kept as the draft: anything else came from the bar, which cleared it. */
  const kept = useRef<string | null>(null)
  const loading = useRef(true)
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null)
  const keeping = useRef<Promise<void>>(Promise.resolve())
  /** Why the last snapshot failed, until one works. */
  const failure = useRef<unknown>(null)
  /** Counts the clears from the bar: a drawing read before one is not kept after it. */
  const clears = useRef(0)

  useImperativeHandle(ref, () => ({ focus: () => root.current?.querySelector<HTMLElement>('[class*="canvas"], svg')?.focus() }), [])

  useEffect(() => {
    if (!ready) void chemistryDraft.ready().then(() => setReady(true))
  }, [ready])

  /** Keeps what is drawn as the draft, after any keeping still under way. */
  const keep = (): Promise<void> => {
    pending.current = null
    const run = keeping.current.then(snapshot).then(
      () => {
        failure.current = null
      },
      (error: unknown) => {
        failure.current = error
        throw error
      }
    )
    keeping.current = run.catch((error: unknown) => console.error('Could not keep the structure draft:', error))
    return run
  }

  const snapshot = async (): Promise<void> => {
    const ketcher = ketcherRef.current
    if (!ketcher) return
    const empty = blank(ketcher) && (layer.current?.isEmpty ?? true)
    const at = clears.current
    const text = empty ? '' : joinElectrons(DRAFT_KET, await ketcher.getKet(), layer.current?.export() ?? null)
    if (at !== clears.current) return
    kept.current = text
    chemistryDraft.set(text)
  }

  /** Keeps at once what is waiting to be kept, and waits for keeping under way. */
  const keepNow = async (): Promise<void> => {
    if (pending.current !== null) {
      clearTimeout(pending.current)
      await keep()
    } else await keeping.current
    // The drawing of the last moment is not kept until a snapshot works again.
    if (failure.current !== null) throw failure.current
  }

  const changed = (): void => {
    if (loading.current) return
    if (pending.current !== null) clearTimeout(pending.current)
    pending.current = setTimeout(() => void keep().catch(() => undefined), KEEP_DELAY_MS)
  }

  /** Puts the electron layer over the drawing, with what was kept of it. */
  const layOver = (ketcher: Ketcher, electronsKept: ReturnType<typeof splitElectrons>['electrons']): void => {
    void import('../chemistry/electronLayer').then(({ ElectronLayer }) => {
      if (!root.current || ketcherRef.current !== ketcher) return
      layer.current?.dispose()
      layer.current = new ElectronLayer(ketcher, root.current, electronsKept, changed, (settings) => setElectrons({ ...settings }))
      setElectrons({ ...layer.current.current })
    })
  }

  /** Shows the draft as kept. */
  const load = (ketcher: Ketcher): void => {
    const text = chemistryDraft.get()
    kept.current = text
    const split = text ? splitElectrons(DRAFT_KET, text) : { structure: '', electrons: null }
    loading.current = true
    void showStructure(ketcher, split.structure)
      .catch((error: unknown) => notices.publish(describeError(error)))
      .finally(() => {
        // Loading is not a change to keep.
        setTimeout(() => (loading.current = false), 0)
        layOver(ketcher, split.electrons)
      })
  }

  // Cleared from the bar: the drawing starts over.
  useEffect(
    () =>
      chemistryDraft.subscribe(() => {
        const ketcher = ketcherRef.current
        if (!ketcher || chemistryDraft.get() === kept.current) return
        clears.current += 1
        failure.current = null
        if (pending.current !== null) clearTimeout(pending.current)
        pending.current = null
        load(ketcher)
      }),
    []
  )

  // Closing the window, or saving as a file, takes the drawing of the last moment too.
  useEffect(() => chemistryDraft.catchUpWith(keepNow), [])

  useEffect(
    () => () => {
      hotkeys.current?.dispose()
      layer.current?.dispose()
      if (pending.current !== null) {
        clearTimeout(pending.current)
        void keep().catch(() => undefined)
      }
    },
    []
  )

  const onInit = (ketcher: Ketcher): void => {
    if (ketcherRef.current === ketcher && editorRef.current === ketcher.editor) return
    ketcherRef.current = ketcher
    editorRef.current = ketcher.editor
    load(ketcher)
    void import('../chemistry/hotkeyLayer').then(({ HotkeyLayer }) => {
      if (!root.current || ketcherRef.current !== ketcher) return
      hotkeys.current?.dispose()
      hotkeys.current = new HotkeyLayer(ketcher, root.current)
    })
    ketcher.eventBus.on('CUSTOM_BUTTON_PRESSED', (name: string) => {
      if (name === STRUCTURE_LOOK) look.toggleRef.current()
      if (name !== VIEW_3D) return
      void ketcher.getMolfile().then(
        (molfile) => show3d({ data: molfile }, t('drafts.chemistry')),
        (error: unknown) => notices.publish(t('structure.cannot3d', { error: describeError(error) }))
      )
    })
    ketcher.editor.subscribe('change', changed)
  }

  /** Puts what is drawn into the note in front, as a ```smiles block at the cursor. */
  const insertIntoNote = async (): Promise<void> => {
    const ketcher = ketcherRef.current
    if (!ketcher || !activePath) return
    let smiles: string
    try {
      smiles = (await ketcher.getSmiles()).trim()
    } catch (error) {
      notices.publish(t('drafts.chemistry.noSmiles', { error: describeError(error) }))
      return
    }
    if (!smiles) return
    editDocument(activePath, (state) => {
      const { from, to } = state.selection.main
      const line = state.doc.lineAt(from)
      const before = from === line.from ? '' : '\n'
      const block = `${before}\`\`\`smiles\n${smiles}\n\`\`\`\n`
      return { changes: { from, to, insert: block }, selection: { anchor: from + block.length }, scrollIntoView: true }
    })
  }

  const ketcherEditor = useMemo(() => <KetcherEditor onInit={onInit} />, [])
  const canInsert = activePath !== null && isTextNote(activePath)

  return (
    <div className="draft-chemistry">
      <div className="draft-toolbar">
        <button
          type="button"
          className="draft-text-button"
          disabled={!canInsert}
          title={canInsert ? t('drafts.chemistry.insertHint') : t('drafts.noNote')}
          onClick={() => void insertIntoNote()}
        >
          {t('drafts.chemistry.insert')}
        </button>
      </div>
      <div className="structure-panel draft-structure" data-look={look.dark ? 'dark' : 'light'} ref={root}>
        {!ready ? (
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
                notKept={null}
                held={null}
              />
            )}
          </Suspense>
        )}
      </div>
    </div>
  )
})

export default ChemistryDraftPage
