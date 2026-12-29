/** All crop coordinates are integer pixels in the upright image, after any manual turns. */
export interface Size { width: number; height: number }
export interface Point { x: number; y: number }
export type Crop = Point & Size
export const grips = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const
export type Drag = typeof grips[number] | 'move' | 'draw'

export function whole({ width, height }: Size): Crop {
  return { x: 0, y: 0, width, height }
}

export function turned(size: Size, turns: number): Size {
  return turns % 2 ? { width: size.height, height: size.width } : size
}

/** Turn the selected content together with the picture. */
export function turnCrop(box: Crop, size: Size, clockwise: boolean): Crop {
  return {
    x: clockwise ? size.height - box.y - box.height : box.y,
    y: clockwise ? box.x : size.width - box.x - box.width,
    width: box.height,
    height: box.width
  }
}

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, Math.round(n)))

/** Work from the start of the gesture to avoid rounding drift. Drawing can go in any direction. */
export function dragCrop(box: Crop, size: Size, mode: Drag, start: Point, end: Point): Crop {
  const dx = end.x - start.x
  const dy = end.y - start.y
  if (mode === 'move') {
    return { ...box, x: clamp(box.x + dx, 0, size.width - box.width), y: clamp(box.y + dy, 0, size.height - box.height) }
  }
  if (mode === 'draw') {
    const x = clamp(Math.min(start.x, end.x), 0, size.width - 1)
    const y = clamp(Math.min(start.y, end.y), 0, size.height - 1)
    return {
      x, y,
      width: clamp(Math.max(start.x, end.x), x + 1, size.width) - x,
      height: clamp(Math.max(start.y, end.y), y + 1, size.height) - y
    }
  }
  const right = box.x + box.width
  const bottom = box.y + box.height
  const x = mode.includes('w') ? clamp(box.x + dx, 0, right - 1) : box.x
  const y = mode.includes('n') ? clamp(box.y + dy, 0, bottom - 1) : box.y
  return {
    x, y,
    width: (mode.includes('e') ? clamp(right + dx, x + 1, size.width) : right) - x,
    height: (mode.includes('s') ? clamp(bottom + dy, y + 1, size.height) : bottom) - y
  }
}
