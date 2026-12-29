import { SearchQuery } from '@codemirror/search'
import { findMatches, type FindRegion } from './find'

/** A pathological pattern must never stall the renderer, even on very long outputs. */
self.onmessage = (event: MessageEvent<{ regions: FindRegion[]; query: SearchQuery }>) => {
  const { regions, query } = event.data
  self.postMessage(findMatches(regions, new SearchQuery(query)))
}
