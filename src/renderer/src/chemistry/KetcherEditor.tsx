import type { Ketcher, StructService } from 'ketcher-core'
import { Editor, i18n } from 'ketcher-react'
import 'ketcher-react/dist/index.css'
import { StandaloneStructServiceProvider } from 'ketcher-standalone/dist/binaryWasm'
import { notices } from '../fileOps'
import { t, useLocale } from '../i18n'
import { patchKetcher } from './ketcherPatches'

patchKetcher()

/** The Ketcher editor, loaded the first time a structure is opened. */

/** The id of the button that shows the structure in 3D. */
export const VIEW_3D = 'stemma-3d'

const ICON_3D =
  'data:image/svg+xml;base64,' +
  btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="1.6" stroke-linejoin="round">' +
      '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/></svg>'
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
      customButtons={[{ id: VIEW_3D, imageLink: ICON_3D, title: t('structure.view3d') }]}
      errorHandler={(message) => notices.publish(message)}
      onInit={props.onInit}
    />
  )
}
