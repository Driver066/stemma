import type { StemmaApi } from '../../src/shared/api'

declare global {
  interface Window {
    stemma: StemmaApi
  }
}
