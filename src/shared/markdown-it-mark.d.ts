declare module 'markdown-it-mark' {
  import type { PluginSimple } from 'markdown-it'

  /** `==text==` as `<mark>`: tokens `mark_open` and `mark_close`. */
  const highlights: PluginSimple
  export default highlights
}
