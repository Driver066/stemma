import { describeError } from '../errors'
import { t } from '../i18n'
import { toMolfile } from './indigo'

/**
 * A molecule in three dimensions, to turn with the mouse: its shape is
 * worked out by OpenChemLib's conformer generator (bond lengths and angles
 * from crystal structures, then the MMFF94 force field), and drawn by
 * 3Dmol.js. Both load the first time a molecule is looked at this way.
 */

type Style = 'ballStick' | 'stick' | 'sphere'

const STYLES: Record<Style, Record<string, unknown>> = {
  ballStick: { stick: { radius: 0.14 }, sphere: { scale: 0.25 } },
  stick: { stick: { radius: 0.2 } },
  sphere: { sphere: { scale: 1 } }
}

let chemistry: Promise<typeof import('openchemlib')> | null = null

function openChemLib(): Promise<typeof import('openchemlib')> {
  chemistry ??= Promise.all([import('openchemlib'), import('openchemlib-resources')]).then(([lib, resources]) => {
    lib.Resources.register(resources.default)
    return lib
  })
  return chemistry
}

/** Keep a diagram distinct from a calculated conformer, even in the same viewer. */
export async function conformer(source: { smiles: string } | { data: string }): Promise<{ molfile: string; atoms: number; diagram: boolean }> {
  const lib = await openChemLib()
  const molecule = 'smiles' in source ? lib.Molecule.fromSmiles(source.smiles) : lib.Molecule.fromMolfile(await toMolfile(source.data))
  if (molecule.getAllAtoms() === 0) throw new Error(t('structure.nothing3d'))
  molecule.addImplicitHydrogens()
  // The generator modifies its input and can throw instead of returning null
  // for small rings with consecutive double bonds (e.g. C1=C=C=C=1).
  let shaped = null
  try {
    shaped = new lib.ConformerGenerator(42).getOneConformerAsMolecule(molecule.getCompactCopy())
  } catch {
    // Use the untouched connectivity below.
  }
  if (!shaped) {
    try {
      molecule.inventCoordinates({ keepHydrogens: true })
      // The layout uses unit bonds. Leave room for the viewer's fixed-size spheres.
      molecule.scaleCoords(1.5)
      return { molfile: molecule.toMolfile(), atoms: molecule.getAllAtoms(), diagram: true }
    } catch {
      throw new Error(t('structure.no3d'))
    }
  }
  // The force field settles what the conformer generator left rough.
  try {
    const field = new lib.ForceFieldMMFF94(shaped, lib.ForceFieldMMFF94.MMFF94SPLUS, {})
    field.minimise()
  } catch {
    // Some atoms, such as those of metals, have no MMFF94 types: the shape stays as it was made.
  }
  return { molfile: shaped.toMolfile(), atoms: shaped.getAllAtoms(), diagram: false }
}

let open: HTMLElement | null = null

/** Opens a window over the page with the molecule in 3D. */
export function show3d(source: { smiles: string } | { data: string }, title: string): void {
  open?.remove()
  const dialog = document.createElement('div')
  dialog.className = 'viewer3d'
  dialog.setAttribute('role', 'dialog')
  dialog.setAttribute('aria-label', t('structure.view3d'))
  const box = document.createElement('div')
  box.className = 'viewer3d-box'
  const bar = document.createElement('div')
  bar.className = 'viewer3d-bar'
  const name = document.createElement('span')
  name.className = 'viewer3d-title'
  name.textContent = title
  const styles = document.createElement('div')
  styles.className = 'viewer3d-styles'
  styles.setAttribute('role', 'radiogroup')
  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'viewer3d-close'
  close.textContent = '×'
  close.title = t('structure.close3d')
  close.setAttribute('aria-label', t('structure.close3d'))
  bar.append(name, styles, close)
  const stage = document.createElement('div')
  stage.className = 'viewer3d-stage'
  const status = document.createElement('p')
  status.className = 'viewer3d-status'
  status.textContent = t('structure.shaping')
  stage.append(status)
  const hint = document.createElement('p')
  hint.className = 'viewer3d-hint'
  hint.setAttribute('role', 'status')
  box.append(bar, stage, hint)
  dialog.append(box)
  document.body.append(dialog)
  open = dialog

  let viewer: { setStyle(selection: object, style: object): void; render(): void; resize(): void; clear(): void } | null = null
  const dismiss = (): void => {
    viewer?.clear()
    dialog.remove()
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('resize', onResize)
    if (open === dialog) open = null
  }
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    dismiss()
  }
  const onResize = (): void => viewer?.resize()
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('resize', onResize)
  close.addEventListener('click', dismiss)
  dialog.addEventListener('mousedown', (event) => {
    if (event.target === dialog) dismiss()
  })

  void (async () => {
    try {
      const [shape, $3Dmol] = await Promise.all([conformer(source), import('3dmol')])
      if (!dialog.isConnected) return
      dialog.dataset.atoms = String(shape.atoms)
      hint.textContent = t(shape.diagram ? 'structure.diagram3d' : 'structure.hint3d')
      status.remove()
      // The paper of the color theme, as the dialog around it.
      const dark = document.documentElement.dataset.theme === 'dark'
      const surface = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim()
      const paper = /^#[0-9a-f]{6}$/i.test(surface) ? surface : dark ? '#1e1e1e' : 'white'
      let created
      try {
        created = $3Dmol.createViewer(stage, { backgroundColor: paper, antialias: true })
      } catch {
        // 3Dmol may throw during initialization when there is no WebGL context.
        throw new Error(t('structure.noWebGl'))
      }
      if (!created) throw new Error(t('structure.noWebGl'))
      viewer = created
      created.addModel(shape.molfile, 'sdf')
      let style: Style = 'ballStick'
      const buttons = (Object.keys(STYLES) as Style[]).map((each) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.setAttribute('role', 'radio')
        button.textContent = t(`structure.style.${each}`)
        button.addEventListener('click', () => {
          style = each
          created.setStyle({}, STYLES[style])
          created.render()
          for (const other of buttons) other.setAttribute('aria-checked', String(other === button))
        })
        button.setAttribute('aria-checked', String(each === style))
        return button
      })
      styles.append(...buttons)
      created.setStyle({}, STYLES[style])
      created.zoomTo()
      created.render()
    } catch (error) {
      if (!dialog.isConnected) return
      hint.textContent = ''
      styles.replaceChildren()
      stage.replaceChildren(status)
      status.textContent = t('structure.cannot3d', { error: describeError(error) })
      status.setAttribute('role', 'alert')
    }
  })()
}
