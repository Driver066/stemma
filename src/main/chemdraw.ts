import { clipboard } from 'electron'

/**
 * ChemDraw's drawings on the clipboard. ChemDraw copies a drawing as its
 * binary CDX: on macOS under the type com.perkinelmer.chemdraw.cdx-clipboard
 * (com.cambridgesoft.chemdraw.cdx in older versions), on Windows under the
 * clipboard format "ChemDraw Interchange Format". With it come a picture
 * and SMILES, which a plain paste would take instead of the drawing.
 * Electron gives such formats as `electron application/osclipboard;format="…"`.
 */

/** Every CDX file starts with these bytes. */
const MAGIC = 'VjCD0100'

/** The CDX on the clipboard, in base64, or null if there is none. */
export async function chemDrawOnClipboard(): Promise<string | null> {
  try {
    for (const item of await clipboard.read()) {
      for (const type of item.types) {
        if (!/osclipboard/i.test(type) || !/chemdraw|cdx/i.test(type)) continue
        const blob = await item.getType(type).catch(() => null)
        if (!(blob instanceof Blob)) continue
        const data = Buffer.from(await blob.arrayBuffer())
        if (data.length > MAGIC.length && data.subarray(0, MAGIC.length).toString('latin1') === MAGIC) return data.toString('base64')
      }
    }
  } catch {
    // The clipboard could not be read: a paste goes on as usual.
  }
  return null
}
