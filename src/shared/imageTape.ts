/** Coordinates in ten-thousandths of the displayed image, independent of its pixel size. */
export interface Region { x: number; y: number; width: number; height: number }
export interface MaskedPicture { path: string; regions: Region[] }
export const extent = 10000
export const plane = { width: extent, height: extent }
export const blankRegion = { x: 0, y: 0, width: 0, height: 0 }
export function relativePoint(rect: Region, x: number, y: number) {
  return { x: (x - rect.x) / rect.width * extent, y: (y - rect.y) / rect.height * extent }
}

export function regionStyle(r: Region) {
  return { left: r.x / 100 + '%', top: r.y / 100 + '%', width: r.width / 100 + '%', height: r.height / 100 + '%' }
}

type Point = { x: number; y: number }

/** Clip a line segment against the rectangle, even for sparse pointer events. */
export function swept(r: Region, from: Point, to: Point): boolean {
  let start = 0, end = 1
  for (const axis of ['x', 'y'] as const) {
    const delta = to[axis] - from[axis]
    const low = r[axis] - from[axis]
    const high = low + (axis === 'x' ? r.width : r.height)
    if (!delta) {
      if (low > 0 || high < 0) return false
    } else {
      start = Math.max(start, (delta > 0 ? low : high) / delta)
      end = Math.min(end, (delta > 0 ? high : low) / delta)
    }
  }
  return start <= end
}

/** Only a complete, valid comment immediately following this embed belongs to it. */
export function tapeText(regions: Region[]): string {
  return regions.length ? '%%image-tape:' + regions.map(({ x, y, width, height }) => [x, y, width, height].join(',')).join(';') + '%%' : ''
}

export function imageTapeAt(suffix: string): { regions: Region[]; length: number } {
  const empty = { regions: [], length: 0 }
  const tag = /^%%image-tape:([0-9,;]+)%%/.exec(suffix)
  if (!tag) return empty
  const regions: Region[] = []
  for (const item of tag[1].split(';')) {
    const numbers = item.split(',')
    if (numbers.length !== 4 || !numbers.every((n) => /^\d{1,5}$/.test(n))) return empty
    const [x, y, width, height] = numbers.map(Number)
    if (!width || !height || x + width > extent || y + height > extent) return empty
    regions.push({ x, y, width, height })
  }
  return { regions, length: tag[0].length }
}
