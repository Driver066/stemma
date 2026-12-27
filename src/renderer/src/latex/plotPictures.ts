import { joinPath } from '../../../shared/paths'
import { plotPictureName } from '../../../shared/texExport'
import { readPlot } from '../../../shared/plot/read'
import { buildScene } from '../../../shared/plot/scene'
import { sceneSvg } from '../../../shared/plot/svg'
import { buildSolidScene } from '../../../shared/plot/solid'
import { SOLID_HEIGHT, SOLID_WIDTH, solidSvg } from '../../../shared/plot/solidDraw'
import type { PlotFence } from '../../../shared/plot/messages'

/** How many pixels of the picture to each of the plot's own units: enough for print. */
const SCALE = 3

/** An SVG picture as PNG bytes, on white, `SCALE` times its size. */
async function svgToPng(svg: string, width: number, height: number): Promise<Uint8Array> {
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * SCALE)
  canvas.height = Math.round(height * SCALE)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('no canvas')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('no picture')
  return new Uint8Array(await blob.arrayBuffer())
}

export interface PlotPicture {
  path: string
  bytes: Uint8Array
  mtime: number | null
}

/**
 * The pictures of a note's ```plot blocks for its LaTeX, written beside
 * the `.tex` file as `<name>-plot-1.png` and on: for each block, in order,
 * its file name, or null for one with nothing to draw. A picture that the
 * LaTeX of an earlier export (`previous`) put in is replaced; any other
 * file of that name is left alone, and the picture takes another name.
 * Plan files in memory so cancellation leaves even the old PNGs untouched.
 */
export async function planPlotPictures(
  pending: PlotPicture[],
  blocks: readonly { source: string; known: ReadonlyMap<string, number>; fence?: PlotFence }[],
  folder: string,
  stem: string,
  previous: string | null,
  /** Only plots in three dimensions, which TikZ cannot draw: for LaTeX that draws the others itself. */
  only3d = false
): Promise<(string | null)[]> {
  const names: (string | null)[] = []
  for (const [index, { source, known, fence }] of blocks.entries()) {
    const spec = readPlot(source, known, fence)
    // Only those in three dimensions, where the LaTeX draws the others itself.
    if ((spec.items.length === 0 && spec.solids.length === 0) || (only3d && !spec.three)) {
      names.push(null)
      continue
    }
    let bytes: Uint8Array
    if (spec.three) bytes = await svgToPng(solidSvg(buildSolidScene(spec)), SOLID_WIDTH, SOLID_HEIGHT)
    else {
      const scene = buildScene(spec)
      bytes = await svgToPng(sceneSvg(scene), scene.width, scene.height)
    }
    let written: string | null = null
    for (let copy = 0; copy < 100 && written === null; copy++) {
      const name = plotPictureName(stem, index, copy)
      const path = joinPath(folder, name)
      const mtime = await window.stemma.fs.mtime(path)
      if (mtime !== null && !previous?.includes(`{${name}}`)) continue
      pending.push({ path, bytes, mtime })
      written = name
    }
    names.push(written)
  }
  return names
}
