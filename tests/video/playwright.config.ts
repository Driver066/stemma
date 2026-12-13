import { defineConfig } from '@playwright/test'

// Records the scenes of the product video. They are not tests: run them with
// `npm run video` after `npm run build`, and watch what comes out.
export default defineConfig({
  testDir: '.',
  timeout: 300_000,
  workers: 1,
  reporter: 'list',
  use: { trace: 'off' }
})
