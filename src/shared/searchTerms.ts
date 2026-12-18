/** Literal, case-insensitive words shared by filtering and highlighting. */
export function searchTerms(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean)
}

/** Ranges in the original text, in reading order. For previews, find just the first hit of each term. */
export function termRanges(text: string, terms: readonly string[], firstOnly = false): [number, number][] {
  const lower = text.toLowerCase()
  const ranges: [number, number][] = []
  for (const term of terms) {
    if (!term) continue
    for (let at = lower.indexOf(term); at !== -1; at = lower.indexOf(term, at + term.length)) {
      ranges.push([at, at + term.length])
      if (firstOnly) break
    }
  }
  // Lowercasing can expand a character (e.g. İ). Map both ends back before slicing or marking the DOM.
  if (lower.length !== text.length && ranges.length) {
    const offsets: number[] = []
    for (let i = 0; i < text.length; i++) {
      for (let j = 0; j < text[i].toLowerCase().length; j++) offsets.push(i)
    }
    for (const range of ranges) {
      range[0] = offsets[range[0]]
      range[1] = offsets[range[1] - 1] + 1
    }
  }
  return ranges.sort((a, b) => a[0] - b[0])
}
