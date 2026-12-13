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
| `npm run video` | Build, then record and put together the product video, into `video-out` |

Some end-to-end tests need the tools their features use: Python with SymPy and ipykernel, a C++ compiler, and latexmk or Tectonic. The notebook and LaTeX tests are skipped when their tool is missing; the symbolic math tests need SymPy.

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

## The product video

`npm run video` records the short video that shows what Stemma does, in English and in Chinese, and writes `video-out/stemma-en.mp4` and `video-out/stemma-zh-CN.mp4`. Nothing is recorded in real time, so it comes out the same on a slow machine: [tests/video/video.spec.ts](tests/video/video.spec.ts) drives the app through each scene and takes a screenshot for every frame that changes, noting beside it where the pointer is, which part of the window the camera shows, and the caption. [scripts/video/compose.py](scripts/video/compose.py) then puts the window on a backdrop, moves the camera, draws the pointer, the clicks and the captions, adds the title and end cards, and has `ffmpeg` encode it. The music is made by [scripts/video/music.py](scripts/video/music.py), so it is free to use; `--music` puts another piece under the video instead.

The captions and the coursework shown are in [tests/video/texts.ts](tests/video/texts.ts). It needs what the README pictures need, and Python with Pillow and NumPy. `STEMMA_VIDEO_LOCALES=zh-CN` records one language only, and `compose.py --stills <folder>` writes a picture of each second instead of a video, for a quick look. The video is not kept in the repository: record it again after the interface changes and attach it to the release.

## License of contributions

Stemma is licensed under the [GNU General Public License](LICENSE), version 3 or (at your option) any later version (GPL-3.0-or-later). By sending a contribution, you agree that it is licensed under the same terms. Code adapted from another project needs a license compatible with GPL-3.0 (MIT, BSD, ISC, Apache-2.0, MPL-2.0 and the like), and a note in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) when its license asks for one.
