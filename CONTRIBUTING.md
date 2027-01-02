# Contributing to Stemma

Thank you for helping. Bug reports and ideas are welcome as [issues](https://github.com/Driver066/stemma/issues); you do not need to write code to help. This page is for running Stemma from source and changing it.

## Running from source

You need [Node.js](https://nodejs.org) 22 or later.

```sh
npm install
npm run dev        # start the app with live reload
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run build` | Build the app into `out/` |
| `npm start` | Run the built app |
| `npm run typecheck` | Check types |
| `npm test` | Run unit tests |
| `npm run test:e2e` | Build, then run end-to-end tests against the real app |
| `npm run package` | Build, then package the app for this system into `release/` |
| `npm run screenshots` | Build, then take the pictures in the README again, into `docs/images` |

The symbolic math tests need Python with SymPy. For full end-to-end coverage, install ipykernel and jupyter_client for notebooks, Ruff or Black for Python formatting, a C++ compiler, clangd and clang-format, and both latexmk (with pdfLaTeX) and Tectonic. Some tests skip locally when their tool is missing. CI checks these dependencies before running the suite.

## How the code is organized

The code is split by Electron process: `src/main` (window, menu, file access), `src/preload` (the narrow API exposed to the page), and `src/renderer` (the interface). `src/shared` holds the code and types both sides agree on, such as the formula library, the step checks and the plots. The page never touches the file system directly, and the main process only reads and writes inside the folder you opened.

Interface text lives in `src/shared/i18n.ts`, in English and Simplified Chinese; text you add needs both. The formula packs are YAML files in [formulas/](formulas/README.md). The samples of File > Open Sandbox are in [sandbox/](sandbox/README.md), and the manual in `manual/`, each in both languages: a new feature usually wants a sample and a section of the manual.

## Packaging

`npm run package` makes the app for the system you run it on, in `release/`: on a Mac `release/mac-arm64/Stemma.app` and a disk image, on Windows an installer, on Linux an AppImage and a .deb (and `release/linux-unpacked/stemma`). It is not signed by a registered developer.

Each pull request also builds an installer for Windows, a disk image for Apple silicon Macs and an AppImage and a .deb for Linux, kept with the run of the CI workflow under **Artifacts**.

On a Mac, the icon is the Icon Composer bundle in `build/icons/AppIcon.icon`, which macOS 26 and later draw in Liquid Glass. Compiling it needs full Xcode 26 or later, not only the Command Line Tools. Earlier macOS versions use `build/icon.icns`. When you run from the sources, the Dock shows the plain icon in `build/icon.png`. See [build/icons/README.md](build/icons/README.md).

To run the end-to-end tests against a packaged app, set `STEMMA_APP` to its executable, for example `STEMMA_APP=release/mac-arm64/Stemma.app/Contents/MacOS/Stemma npx playwright test`.

## The README pictures

`npm run screenshots` starts the app on a sample folder of coursework and takes each picture in the README, in English and in Chinese, from [tests/screenshots/readme.spec.ts](tests/screenshots/readme.spec.ts). It needs Python 3 with SymPy, to run the sample program and work out the symbolic math and exact plot points, and `ffmpeg` for the animated pictures (GIFs). Run it on Linux under `xvfb-run -a` if there is no display. Look at what changed in `docs/images` before committing it, since a picture can change with the interface.

## License of contributions

Stemma is licensed under the [GNU General Public License](LICENSE), version 3 or (at your option) any later version (GPL-3.0-or-later). By sending a contribution, you agree that it is licensed under the same terms. Code adapted from another project needs a license compatible with GPL-3.0 (MIT, BSD, ISC, Apache-2.0, MPL-2.0 and the like), and a note in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) when its license asks for one.

The independent Stemma Rill and Stemma Mono Beta font files in [src/renderer/public/stemma-fonts](src/renderer/public/stemma-fonts/LICENSE.txt) are separately licensed for noncommercial use. Keep their notices with them. To redistribute the application without those fonts, omit that directory before building. The application code and its font settings remain GPL-3.0-or-later.
