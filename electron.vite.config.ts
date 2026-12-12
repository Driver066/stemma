import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { cpSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'

// Indigo's worker, which Ketcher's engine starts under a name with a hash in it.
const indigo = resolve('node_modules/ketcher-standalone/dist/binaryWasm')
const indigoWorker = readdirSync(indigo).find((name) => /^indigoWorker-\w+\.js$/.test(name))
if (!indigoWorker) throw new Error(`No Indigo worker in ${indigo}`)

/**
 * Excalidraw's fonts, which it loads by address rather than importing them,
 * copied beside the built page: the main process serves them to it as
 * stemma-file://excalidraw/fonts/…, and from node_modules while developing.
 */
function excalidrawFonts(): Plugin {
  return {
    name: 'stemma-excalidraw-fonts',
    apply: 'build',
    writeBundle(options) {
      if (!options.dir) return
      cpSync(resolve('node_modules/@excalidraw/excalidraw/dist/prod/fonts'), join(options.dir, 'excalidraw/fonts'), { recursive: true })
    }
  }
}

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    plugins: [react(), excalidrawFonts()],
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
