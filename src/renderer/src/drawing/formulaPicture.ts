import { expandMacros } from '../../../shared/mathMacros'

/**
 * Formulas on a drawing, as pictures: LaTeX set by MathJax as SVG, which is
 * how Obsidian's Excalidraw plugin draws the `$$…$$` of a drawing's
 * "Embedded Files", so that a formula looks the same in both. MathJax is
 * loaded the first time a formula is drawn.
 */

interface Typesetter {
  svg(tex: string): string
}

let loading: Promise<Typesetter> | null = null

function typesetter(): Promise<Typesetter> {
  loading ??= (async () => {
    const [{ mathjax }, { TeX }, { SVG }, { liteAdaptor }, { RegisterHTMLHandler }, { AllPackages }] = await Promise.all([
      import('mathjax-full/js/mathjax.js'),
      import('mathjax-full/js/input/tex.js'),
      import('mathjax-full/js/output/svg.js'),
      import('mathjax-full/js/adaptors/liteAdaptor.js'),
      import('mathjax-full/js/handlers/html.js'),
      import('mathjax-full/js/input/tex/AllPackages.js')
    ])
    const adaptor = liteAdaptor()
    RegisterHTMLHandler(adaptor)
    const document = mathjax.document('', {
      InputJax: new TeX({ packages: AllPackages.filter((name: string) => name !== 'bussproofs') }),
      // Each picture stands alone, so the shapes of its letters go in it.
      OutputJax: new SVG({ fontCache: 'local' })
    })
    return {
      svg(tex: string): string {
        const node = document.convert(tex, { display: true })
        return adaptor.innerHTML(node)
      }
    }
  })()
  loading.catch(() => (loading = null))
  return loading
}

/** How many pixels an `ex` of MathJax's measures is drawn as: near the x-height of the board's own text, 20 pixels high. */
const EX = 10

export interface FormulaPicture {
  /** The SVG as a data: URL, as Excalidraw keeps pictures. */
  dataURL: string
  width: number
  height: number
}

/** The SVG for `tex`, with a size in pixels, black (the board turns it light in the dark look). */
export async function formulaPicture(tex: string): Promise<FormulaPicture> {
  const { svg: typeset } = await typesetter()
  let svg = typeset(expandMacros(tex.trim()))
  // MathJax tells of a mistake in the picture itself, in red.
  const sized = (name: 'width' | 'height'): number => {
    const match = new RegExp(`${name}="([\\d.]+)ex"`).exec(svg)
    return match ? Math.max(1, Math.round(Number(match[1]) * EX)) : 0
  }
  const width = sized('width')
  const height = sized('height')
  svg = svg
    .replace(/width="[\d.]+ex"/, `width="${width}"`)
    .replace(/height="[\d.]+ex"/, `height="${height}"`)
    .replace(/currentColor/g, '#000000')
    .replace(/style="vertical-align:[^"]*"/, '')
  if (!/xmlns="http:\/\/www.w3.org\/2000\/svg"/.test(svg)) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
  const bytes = new TextEncoder().encode(svg)
  let binary = ''
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  const dataURL = `data:image/svg+xml;base64,${btoa(binary)}`
  return { dataURL, width, height }
}
