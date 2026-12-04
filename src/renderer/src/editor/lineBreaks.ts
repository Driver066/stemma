export type LineBreak = '\n' | '\r\n'

/**
 * Finds the line ending a file uses, so that saving does not rewrite every
 * line of a file that came from Windows. A file with mixed endings is saved
 * with whichever ending is more common.
 */
export function detectLineBreak(text: string): LineBreak {
  let crlf = 0
  let lf = 0
  for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) {
    if (index > 0 && text[index - 1] === '\r') crlf++
    else lf++
  }
  return crlf > lf ? '\r\n' : '\n'
}
