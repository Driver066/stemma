import { joinPath } from '../../../shared/paths'
import { readPlot } from '../../../shared/plot/read'
import { buildScene } from '../../../shared/plot/scene'
import { sceneSvg } from '../../../shared/plot/svg'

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

/**
 * The pictures of a note's ```plot blocks for its LaTeX, written beside
 * the `.tex` file as `<name>-plot-1.png` and on: for each block, in order,
 * its file name, or null for one with nothing to draw.
 */
export async function writePlotPictures(
  blocks: readonly { source: string; known: ReadonlyMap<string, number> }[],
  folder: string,
  stem: string
): Promise<(string | null)[]> {
  const names: (string | null)[] = []
  for (const [index, { source, known }] of blocks.entries()) {
    const spec = readPlot(source, known)
    if (spec.items.length === 0) {
      names.push(null)
      continue
    }
    const scene = buildScene(spec)
    const name = `${stem}-plot-${index + 1}.png`
    const path = joinPath(folder, name)
    const bytes = await svgToPng(sceneSvg(scene), scene.width, scene.height)
    // A picture from an earlier export is replaced.
    const written = await window.stemma.fs.writeBinary(path, bytes, (await window.stemma.fs.mtime(path)) ?? undefined)
    names.push(written.ok ? name : null)
  }
  return names
}
