import { defineConfig } from '@playwright/test'

// End-to-end tests drive the built app, so run `npm run build` first
// (`npm run test:e2e` does both).
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  workers: 1,
  reporter: 'list',
  use: { trace: 'off' }
})
