import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'

// Indigo's worker, which Ketcher's engine starts under a name with a hash in it.
const indigo = resolve('node_modules/ketcher-standalone/dist/binaryWasm')
const indigoWorker = readdirSync(indigo).find((name) => /^indigoWorker-\w+\.js$/.test(name))
if (!indigoWorker) throw new Error(`No Indigo worker in ${indigo}`)

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    plugins: [react()],
    // Indigo's worker is a module, and its WebAssembly a file beside it.
    worker: { format: 'es' },
    resolve: {
      alias: [
        // Ketcher draws with paper.js. Its full build compiles PaperScript with
        // new Function, which the page's security policy forbids; the core
        // build is the same without PaperScript.
        { find: /^paper$/, replacement: 'paper/dist/paper-core.js' },
        // Node's event emitter, which Ketcher uses, as a package for the page.
        { find: /^events$/, replacement: 'events/' },
        // OpenChemLib's data for working out 3D shapes, which its package does not export.
        { find: /^openchemlib-resources$/, replacement: resolve('node_modules/openchemlib/dist/resources.json') },
        // A worker of Indigo's for pictures in notes, apart from the editors'.
        { find: /^indigo-worker(?=\?)/, replacement: resolve(indigo, indigoWorker) }
      ]
    }
  }
})
