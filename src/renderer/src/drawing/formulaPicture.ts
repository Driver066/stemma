import { expandMacros } from '../../../shared/mathMacros'

/**
 * Formulas on a drawing, as pictures: LaTeX set by MathJax as SVG, which is
 * how Obsidian's Excalidraw plugin draws the `$$…$$` of a drawing's
 * "Embedded Files", so that a formula looks the same in both. MathJax is
 * loaded the first time a formula is drawn.
 */

type Typesetter = (tex: string) => { svg: string; width: number; height: number; error?: string }

/** MathJax measures in ex. Use the x-height of the board's default text. */
function pixels(value: string): number {
  const match = /^([\d.]+)ex$/.exec(value)
  if (!match) throw new Error('Missing formula dimensions')
  return Math.max(1, Math.round(Number(match[1]) * 10))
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
    // Let unknown commands produce a real error, not just red lettering.
    const packages = AllPackages.filter((name: string) => name !== 'bussproofs' && name !== 'noundefined')
    return (tex: string) => {
      // A preview's definitions must not leak into the next preview or another board.
      const document = mathjax.document('', {
        InputJax: new TeX({ packages }),
        OutputJax: new SVG({ fontCache: 'local' })
      })
      const node = document.convert(tex, { display: true })
      const svg = adaptor.tags(node, 'svg')[0]
      // Numbered equations use 100% with a minimum width. A picture needs
      // a definite size, independent of the viewport in which it is shown.
      const measure = adaptor.getAttribute(svg, 'width')
      const width = pixels(measure === '100%' ? adaptor.getStyle(svg, 'min-width') : measure)
      const height = pixels(adaptor.getAttribute(svg, 'height'))
      adaptor.setAttribute(svg, 'width', width)
      adaptor.setAttribute(svg, 'height', height)
      adaptor.removeAttribute(svg, 'style')
      const error = adaptor.tags(node, 'g').find((group) => adaptor.hasAttribute(group, 'data-mjx-error'))
      return {
        svg: adaptor.outerHTML(svg).replace(/currentColor/g, '#000000'),
        width,
        height,
        error: error ? adaptor.getAttribute(error, 'data-mjx-error') : undefined
      }
    }
  })()
  loading.catch(() => (loading = null))
  return loading
}

export interface FormulaPicture {
  /** The SVG as a data: URL, as Excalidraw keeps pictures. */
  dataURL: string
  width: number
  height: number
  /** Keep imported errors visible on the board, but don't commit one from the editor. */
  error?: string
}

/** The SVG for `tex`, with a size in pixels, black (the board turns it light in the dark look). */
export async function formulaPicture(tex: string): Promise<FormulaPicture> {
  const typeset = await typesetter()
  const { svg, width, height, error } = typeset(expandMacros(tex.trim()))
  const bytes = new TextEncoder().encode(svg)
  let binary = ''
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  const dataURL = `data:image/svg+xml;base64,${btoa(binary)}`
  return { dataURL, width, height, error }
}
