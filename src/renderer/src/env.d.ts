import type { StemmaApi } from '../../shared/api'

declare global {
  interface Window {
    stemma: StemmaApi
  }
}
