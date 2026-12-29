// Printed line endings are usually soft wraps. Keep visible list markers, blank
// lines and hyphens, since an OCR result cannot tell us which hyphens are optional.
const startsItem = /^(?:[•●▪◦‣]|[-*+]\s|[0-9]+[.)]\s|[0-9一二三四五六七八九十]+、|[（(]\d+[）)])/u

function separator(before: string, after: string): string {
  if (!before || !after || startsItem.test(after)) return '\n'
  if (/[（【「『“‘(\[{-]$/u.test(before) || /^[，。、；：？！）】」』”’.,;:?!%)\]}]/u.test(after)) return ''
  if (/[\p{Script=Han}，。、；：？！）】」』]$/u.test(before) && /^[\p{Script=Han}（【「『]/u.test(after)) return ''
  return ' '
}

/** Format the preview and output, leaving the editable transcription intact. */
export function joinTextLines(text: string): string {
  const lines = text.split(/\r?\n/).map(line => line.trim())
  return lines.map((line, i) => i ? separator(lines[i - 1], line) + line : line).join('')
}
