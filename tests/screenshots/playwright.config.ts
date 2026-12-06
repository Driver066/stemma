import { defineConfig } from '@playwright/test'

// Takes the pictures in the README. They are not tests: run them with
// `npm run screenshots` after `npm run build`, and look at what changed in
// docs/images before committing it.
export default defineConfig({
  testDir: '.',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: { trace: 'off' }
})
