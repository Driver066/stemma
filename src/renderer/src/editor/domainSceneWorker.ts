import { buildScene } from '../../../shared/plot/scene'
import type { SceneOptions } from '../../../shared/plot/scene'
import type { PlotSpec } from '../../../shared/plot/read'

// Use the same sampling, evaluation and PNG encoder as the initial image.
self.onmessage = (event: MessageEvent<{ id: number; spec: PlotSpec; options: SceneOptions }>) => {
  const { id, spec, options } = event.data
  try {
    self.postMessage({ id, scene: buildScene(spec, options) })
  } catch {
    self.postMessage({ id, scene: null })
  }
}
