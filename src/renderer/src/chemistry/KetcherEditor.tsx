import { ElementColor } from 'ketcher-core'
import type { Ketcher, StructService } from 'ketcher-core'
import { Editor, i18n } from 'ketcher-react'
import 'ketcher-react/dist/index.css'
import { StandaloneStructServiceProvider } from 'ketcher-standalone/dist/binaryWasm'
import { notices } from '../fileOps'
import { t, useLocale } from '../i18n'
import { forDarkCanvas } from '../../../shared/chemistry/darkColors'
import { patchKetcher } from './ketcherPatches'

patchKetcher()

/**
 * In a dark editor, which is the light one inverted, each element's colour
 * is drawn as the one that the inversion turns back into it: on the canvas
 * and on the element buttons. See shared/chemistry/darkColors.ts.
 */
function addDarkColors(): void {
  const rules: string[] = []
  for (const [element, color] of Object.entries(ElementColor as Record<string, string>)) {
    const drawn = forDarkCanvas(color)
    if (drawn === color.toLowerCase()) continue
    const dark = ".structure-panel[data-look='dark']"
    rules.push(`${dark} svg text[fill='${color}' i] { fill: ${drawn}; }`)
    rules.push(`${dark} [data-testid='${element}-button'] { color: ${drawn}; }`)
  }
  const style = document.createElement('style')
  style.dataset.stemma = 'structure-dark-colors'
  style.textContent = rules.join('\n')
  document.head.append(style)
}

addDarkColors()

/** The Ketcher editor, loaded the first time a structure is opened. */

/** The id of the button that shows the structure in 3D. */
export const VIEW_3D = 'stemma-3d'

const ICON_3D =
  'data:image/svg+xml;base64,' +
  btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="1.6" stroke-linejoin="round">' +
      '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/></svg>'
  )

/** The id of the button that switches the editor between light and dark. */
export const STRUCTURE_LOOK = 'stemma-look'

// Half dark, half light, for either way; drawn dark, it shows light on the dark canvas, which is inverted.
const ICON_LOOK =
  'data:image/svg+xml;base64,' +
  btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="1.6">' +
      '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="#333"/></svg>'
  )

let shared: StructService | null = null

/**
 * The engine of every editor. Ketcher's engines all talk to one worker and
 * each new one takes its answers for itself, so the editors share one, kept
 * for as long as the app runs.
 */
function editorService(): StructService {
  if (shared) return shared
  const service = new StandaloneStructServiceProvider().createStructService({})
  type Options = Record<string, unknown> | undefined
  const engine = service as unknown as { getStandardServerOptions(options: Options): Options }
  const options = engine.getStandardServerOptions.bind(engine)
  // It goes by the settings of the editor opened last; once that one is closed, by the usual ones.
  engine.getStandardServerOptions = (given) => {
    try {
      return options(given)
    } catch {
      return {
        'aromaticity-model': 'generic',
        'aromatize-skip-superatoms': true,
        'dearomatize-on-load': given?.['dearomatize-on-load'],
        'smart-layout': given?.['smart-layout'],
        'ignore-stereochemistry-errors': given?.['ignore-stereochemistry-errors']
      }
    }
  }
  shared = service
  return service
}

export default function KetcherEditor(props: { onInit(ketcher: Ketcher): void }) {
  const service = editorService()
  // Ketcher speaks English and Chinese, as Stemma does.
  const language = useLocale() === 'zh-CN' ? 'zh-CN' : 'en'
  if (i18n.language !== language) void i18n.changeLanguage(language)
  return (
    <Editor
      staticResourcesUrl=""
      structServiceProvider={{ mode: 'standalone', createStructService: () => service }}
      disableMacromoleculesEditor
      // Ketcher's own 3D view keeps the flat drawing; Stemma's works out the shape.
      buttons={{ miew: { hidden: true } }}
      customButtons={[
        { id: VIEW_3D, imageLink: ICON_3D, title: t('structure.view3d') },
        { id: STRUCTURE_LOOK, imageLink: ICON_LOOK, title: t('structure.lookButton') }
      ]}
      errorHandler={(message) => notices.publish(message)}
      onInit={props.onInit}
    />
  )
}
