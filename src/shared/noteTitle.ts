/**
 * Only the opening heading may stand in for the file name. Keep the check
 * independent of the rendered HTML: editing, reading and printing must agree.
 * The editor passes a lazy sequence so typing does not copy the whole note.
 */
export function hasMatchingTitle(text: string | Iterable<string>, stem: string): boolean {
  let first = true
  let properties = false
  for (const raw of typeof text === 'string' ? text.split('\n') : text) {
    const line = (first ? raw.replace(/^\uFEFF/, '') : raw).trimEnd()
    if (first && line === '---') properties = true
    else if (properties) {
      if (line === '---' || line === '...') properties = false
    } else if (line) {
      const match = /^ {0,3}#[ \t]+(.+?)(?:[ \t]+#+)?$/.exec(line)
      return !!match && match[1].normalize() === stem.normalize()
    }
    first = false
  }
  return false
}
