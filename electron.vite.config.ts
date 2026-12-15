import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'
import { buildWordnet } from './src/shared/dictionary/wordnet'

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

/**
 * The WebAssembly of Harper, the spelling and grammar checker, copied beside
 * the built page: its worker loads it from stemma-file://harper/, which the
 * main process serves from there, and from node_modules while developing.
 */
function harperWasm(): Plugin {
  return {
    name: 'stemma-harper-wasm',
    apply: 'build',
    writeBundle(options) {
      if (!options.dir) return
      mkdirSync(join(options.dir, 'harper'), { recursive: true })
      copyFileSync(resolve('node_modules/harper.js/dist/harper_wasm_bg.wasm'), join(options.dir, 'harper/harper_wasm_bg.wasm'))
    }
  }
}

/**
 * The offline English dictionary, WordNet, made from the database files of
 * the `wordnet-db` package into one smaller text and written beside the main
 * process, which reads it the first time a word is looked up. Made again
 * only when the package is newer than what is there.
 */
function wordnetText(): Plugin {
  return {
    name: 'stemma-wordnet',
    apply: 'build',
    writeBundle(options) {
      if (!options.dir) return
      const dict = resolve('node_modules/wordnet-db/dict')
      const out = join(options.dir, 'wordnet.txt.gz')
      if (existsSync(out) && statSync(out).mtimeMs > statSync(join(dict, 'data.noun')).mtimeMs) return
      const names = { noun: 'noun', verb: 'verb', adjective: 'adj', adverb: 'adv' } as const
      const files = (Object.keys(names) as (keyof typeof names)[]).map((pos) => ({
        pos,
        data: readFileSync(join(dict, `data.${names[pos]}`), 'utf8'),
        index: readFileSync(join(dict, `index.${names[pos]}`), 'utf8')
      }))
      writeFileSync(out, gzipSync(buildWordnet(files), { level: 9 }))
    }
  }
}

export default defineConfig({
  main: { plugins: [wordnetText()] },
  preload: {},
  renderer: {
    plugins: [react(), excalidrawFonts(), harperWasm()],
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
