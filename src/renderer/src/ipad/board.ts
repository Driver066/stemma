import type { DrawingScene } from '../../../shared/drawing'
import type { InkStroke, IpadStatus, IpadUpdate } from '../../../shared/ipad'
import { createChannel } from '../events'
import { t } from '../i18n'

export const showIpad = createChannel<void>()

/** Keep the sheet alive even when its originating tab or sidebar is hidden. */
let unsaved = false
export function markIpadUnsaved(value: boolean): void {
  unsaved = value
}

export function canLeaveIpad(): boolean {
  return !unsaved || window.confirm(t('ipad.discard'))
}

/** Keep the same strokes array on preview updates so the permanent layer stays painted. */
export function mergeUpdate(previous: IpadStatus, change: IpadUpdate): IpadStatus {
  const { strokes, order, ...status } = change
  if (!order || !strokes) return { ...status, strokes: previous.strokes }
  const byId = new Map([...previous.strokes, ...strokes].map((line) => [line.id, line]))
  return { ...status, strokes: order.map((id) => byId.get(id)!) }
}

/** Excalidraw stores pressure separately and coordinates relative to the first sample. */
export function inkDrawing(strokes: InkStroke[]): DrawingScene {
  const updated = Date.now()
  const elements = strokes.map(({ id, points, color, width }, index) => {
    const [[x, y]] = points
    const offsets: number[][] = []
    const pressures: number[] = []
    for (const [i, [px, py, pressure]] of points.entries()) {
      // A fast sweep can leave a long gap between Safari samples. Preserve the
      // tip of an arrow or a sharp corner when Excalidraw smooths that gap.
      if (i) {
        const [ax, ay, ap] = points[i - 1]
        const steps = Math.min(6, Math.ceil(Math.hypot(px - ax, py - ay) / 24))
        for (let j = 1; j < steps; j++) {
          offsets.push([ax + (px - ax) * j / steps - x, ay + (py - ay) * j / steps - y])
          pressures.push(ap + (pressure - ap) * j / steps)
        }
      }
      offsets.push([px - x, py - y])
      pressures.push(pressure)
    }
    // A single tap is a dot, not an empty path.
    if (offsets.length === 1) {
      offsets.push([0.01, 0.01])
      pressures.push(pressures[0])
    }
    const xs = offsets.map((p) => p[0])
    const ys = offsets.map((p) => p[1])
    return {
      type: 'freedraw', id, x, y, points: offsets, pressures, simulatePressure: false,
      width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys),
      lastCommittedPoint: offsets[offsets.length - 1], strokeColor: color,
      // At medium pressure Excalidraw's radius is 4.25 × sin(π/4) times
      // strokeWidth. Match the diameter of the pen shown on the tablet.
      strokeWidth: width / (2 * 4.25 * Math.SQRT1_2), strokeStyle: 'solid', backgroundColor: 'transparent', fillStyle: 'solid',
      angle: 0, opacity: 100, roughness: 0, groupIds: [], frameId: null, roundness: null,
      seed: index + 1, version: 1, versionNonce: index + 1, updated,
      isDeleted: false, boundElements: null, link: null, locked: false
    }
  })
  return { elements, appState: { viewBackgroundColor: '#ffffff' }, files: {} }
}
