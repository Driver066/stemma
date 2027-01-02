import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import type { Plugin } from 'vite'
import { parsePack } from './src/shared/formulas/pack'
import { buildWordnet } from './src/shared/dictionary/wordnet'
import { packWordnet } from './src/main/dictionaryPages'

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
 * process. A directory of gzip members lets the offline worker decompress
 * just the pages a lookup needs. Rebuild both outputs together.
 */
function wordnetText(): Plugin {
  return {
    name: 'stemma-wordnet',
    apply: 'build',
    writeBundle(options) {
      if (!options.dir) return
      const dict = resolve('node_modules/wordnet-db/dict')
      const out = join(options.dir, 'wordnet.txt.gz')
      const pages = join(options.dir, 'wordnet.pages.json')
      const names = { noun: 'noun', verb: 'verb', adjective: 'adj', adverb: 'adv' } as const
      if (existsSync(out) && existsSync(pages)) {
        const built = Math.min(statSync(out).mtimeMs, statSync(pages).mtimeMs)
        const sources = [
          'electron.vite.config.ts', 'src/main/dictionaryPages.ts', 'src/shared/dictionary/wordnet.ts',
          ...Object.values(names).flatMap((name) => [join(dict, 'data.' + name), join(dict, 'index.' + name)])
        ]
        if (sources.every((file) => statSync(file).mtimeMs < built)) return
      }
      const files = (Object.keys(names) as (keyof typeof names)[]).map((pos) => ({
        pos,
        data: readFileSync(join(dict, `data.${names[pos]}`), 'utf8'),
        index: readFileSync(join(dict, `index.${names[pos]}`), 'utf8')
      }))
      const packed = packWordnet(buildWordnet(files))
      writeFileSync(out, packed.data)
      writeFileSync(pages, JSON.stringify(packed.pages))
    }
  }
}

/**
 * Safari gets just this standalone page. It never loads the editor, the Vite
 * development server, a remote font, or a file from the open workspace.
 */
function ipadPage(): Plugin {
  return {
    name: 'stemma-ipad',
    async writeBundle(options) {
      if (!options.dir) return
      await build({
        configFile: false,
        publicDir: false,
        logLevel: 'warn',
        build: {
          target: 'safari15',
          outDir: join(options.dir, 'ipad'),
          emptyOutDir: false,
          lib: {
            entry: resolve('src/renderer/src/ipad/page.ts'),
            formats: ['iife'],
            name: 'StemmaPaper',
            fileName: () => 'page.js',
            cssFileName: 'page'
          }
        }
      })
    }
  }
}

/** Parse each built-in pack when Vite loads it. The glob still tracks additions and edits in development. */
function formulaPacks(): Plugin {
  return {
    name: 'stemma-formula-packs',
    enforce: 'pre',
    load(id) {
      const [file, query] = id.split('?')
      if (!file.endsWith('.yaml') || !new URLSearchParams(query).has('formula-pack')) return
      this.addWatchFile(file)
      try {
        const pack = parsePack(readFileSync(file, 'utf8'), file.slice(file.lastIndexOf('/') + 1))
        return 'export default JSON.parse(' + JSON.stringify(JSON.stringify(pack)) + ')'
      } catch (error) {
        // While a pack is being edited, leave the other packs usable.
        this.warn(String(error))
        return 'export default null'
      }
    }
  }
}

// Capture the checkout that produced the bundle, including a PR's merge commit.
// A source archive may have no Git metadata or sit inside an unrelated repository.
function buildInfo() {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  const unknown = { version, commit: null, dirty: false }
  if (!existsSync('.git')) return unknown
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    const commit = git('rev-parse', '--verify', 'HEAD')
    const dirty = git('status', '--porcelain', '--untracked-files=normal') !== ''
    return { version, commit, dirty }
  } catch {
    return unknown
  }
}

export default defineConfig(() => ({
  main: { plugins: [wordnetText(), ipadPage()] },
  preload: {},
  renderer: {
    define: { __STEMMA_BUILD__: JSON.stringify(buildInfo()) },
    plugins: [react(), formulaPacks(), excalidrawFonts(), harperWasm()],
    build: {
      rolldownOptions: {
        input: {
          index: resolve('src/renderer/index.html'),
          capture: resolve('src/renderer/capture.html'),
          print: resolve('src/renderer/print.html')
        }
      }
    },
    // Indigo's worker is a module, and its WebAssembly a file beside it.
    worker: { format: 'es' as const },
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
}))
