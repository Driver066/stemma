import { isEmptyScene, parseScene, serializeScene } from '../../../shared/drawing'
import type { DrawingScene } from '../../../shared/drawing'
import { t } from '../i18n'
import { storedDraft } from './storedDraft'

const EMPTY: DrawingScene = { elements: [], appState: {}, files: {} }

/**
 * The drawing draft: an Excalidraw board, kept as Excalidraw's JSON (with
 * any pictures in it), and saved as a `.excalidraw` file.
 */
export const drawingDraft = storedDraft<DrawingScene>('drawing', {
  empty: EMPTY,
  isEmpty: isEmptyScene,
  parse: parseScene,
  serialize: serializeScene,
  toFile: (scene) => ({ name: `${t('drafts.drawing.fileName')}.excalidraw`, content: serializeScene(scene) })
})
