import type { DrawingScene } from '../../../shared/drawing'
import { INK_HEIGHT } from '../../../shared/ipad'
import type { InkPoint, InkStroke, IpadStatus, IpadUpdate } from '../../../shared/ipad'
import { t } from '../i18n'
import { dashPattern } from './ink'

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
  const { changes, ...status } = change
  const pages = changes?.length ? previous.pages.slice() : previous.pages
  for (const { page, strokes, order } of changes ?? []) {
    const byId = new Map([...(pages[page] ?? []), ...strokes].map((line) => [line.id, line]))
    pages[page] = order.map((id) => byId.get(id)!)
  }
  return { ...status, pages, strokes: pages[status.page] }
}

/** Excalidraw fills a freehand outline, ignoring strokeStyle. Split at
 * dash boundaries and group the visible pieces so the stroke still moves
 * as one. Interpolate the pressure where a dash starts or ends mid-sample. */
function dashes({ points, width }: InkStroke, budget: number): InkPoint[][] | null {
  const [dash, gap] = dashPattern(width)
  const parts = [[points[0]]]
  let current: InkPoint[] | null = parts[0]
  let painting = true
  let remaining = dash
  for (let i = 1; i < points.length; i++) {
    const [x, y, pressure] = points[i - 1]
    const [bx, by, bp] = points[i]
    const length = Math.hypot(bx - x, by - y)
    const at = (t: number): InkPoint => [x + (bx - x) * t, y + (by - y) * t, pressure + (bp - pressure) * t]
    let pos = 0
    while (pos < length) {
      // Snap near-equal endpoints so accumulated rounding cannot create
      // a spurious zero-width dash at the end of a gap.
      const boundary = Math.abs(pos + remaining - length) < 1e-8 ? length : pos + remaining
      const end = Math.min(length, boundary)
      if (painting) {
        if (!current) {
          if (parts.length > budget) return null
          current = [at(pos / length)]
          parts.push(current)
        }
        current.push(end === length ? points[i] : at(end / length))
      }
      pos = end
      remaining = boundary - end
      if (remaining === 0) {
        current = null
        painting = !painting
        remaining = painting ? dash : gap
      }
    }
  }
  return parts
}

export function inkDrawing(strokes: InkStroke[]): DrawingScene {
  return inkPages([strokes])
}

/** Stack the nonempty sheets vertically on Excalidraw's continuous board. */
export function inkPages(pages: InkStroke[][]): DrawingScene {
  const updated = Date.now()
  const elements: DrawingScene['elements'] = []
  let top = 0
  // Bound expansion even for repeated corner-to-corner jumps. Once the
  // budget is exhausted, use one editable native dashed line per stroke.
  let extraDashes = 5000
  for (const strokes of pages) {
    if (!strokes.length) continue
    for (const stroke of strokes) {
      const parts = stroke.dashed ? dashes(stroke, extraDashes) : [stroke.points]
      if (!parts) {
        extraDashes = 0
        add(stroke, stroke.points, stroke.id, [], true)
        continue
      }
      extraDashes -= parts.length - 1
      // A period cannot occur in a received stroke ID.
      const groupIds = parts.length > 1 ? [stroke.id + '.dash'] : []
      parts.forEach((points, i) => add(stroke, points, i ? stroke.id + '.' + i : stroke.id, groupIds))
    }
    top += INK_HEIGHT + 80
  }
  return { elements, appState: { viewBackgroundColor: '#ffffff' }, files: {} }

  // Excalidraw stores pressure separately and coordinates relative to the first sample.
  function add({ color, width }: InkStroke, points: InkPoint[], id: string, groupIds: string[], nativeLine = false) {
    const index = elements.length
    const [[x, y]] = points
    const offsets: number[][] = []
    const pressures: number[] = []
    for (const [i, [px, py, pressure]] of points.entries()) {
      // A fast sweep can leave a long gap between Safari samples. Preserve the
      // tip of an arrow or a sharp corner when Excalidraw smooths that gap.
      if (i && !nativeLine) {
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
    elements.push({
      type: nativeLine ? 'line' : 'freedraw', id, x, y: y + top, points: offsets, pressures, simulatePressure: false,
      width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys),
      lastCommittedPoint: offsets[offsets.length - 1], strokeColor: color,
      // At medium pressure Excalidraw's radius is 4.25 × sin(π/4) times
      // strokeWidth. Match the diameter of the pen shown on the tablet.
      strokeWidth: nativeLine ? width - 0.5 : width / (2 * 4.25 * Math.SQRT1_2),
      strokeStyle: nativeLine ? 'dashed' : 'solid', backgroundColor: 'transparent', fillStyle: 'solid',
      angle: 0, opacity: 100, roughness: 0, groupIds, frameId: null, roundness: null,
      seed: index + 1, version: 1, versionNonce: index + 1, updated,
      isDeleted: false, boundElements: null, link: null, locked: false
    })
  }
}
