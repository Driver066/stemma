# Stemma

**English** | [简体中文](README.zh-CN.md)

Stemma is a local-first editor for math, physics, and programming coursework. Its goal is to make everything you have already written, such as formulas, derivations, and functions, quick to find and reuse.

> **Status:** early development. The app works as a plain editor when run from source: open a folder; create, rename, move, and delete files in the sidebar, and drop files and folders on it from Finder or another file manager to copy them in; and edit them in tabs that you can split and arrange. Notes show their name as a title you can edit in place, and changes made by other programs show up on their own. A note can be edited in four modes, from a live preview that hides Markdown markers such as `**` until the cursor reaches them to plain source; a button on the tab bar switches mode, and the settings, arranged in pages such as Editor, Appearance and Run, set the default along with the text size, how wide notes are (a readable column, the full width, or a percentage of it), line numbers, and the language. Math written as `$...$` or `$$...$$` is typeset in place with KaTeX, and snippets expand as you type it: `mk` starts a formula, `sr` becomes `^{2}`, `a/` becomes a fraction, and Tab moves on through the formula and out of it. While the cursor is in a formula inside a line, the typeset result shows above it, and the source of every formula is colored by its parts: commands, braces, scripts and numbers. Code blocks in notes are highlighted by language, and callouts written as in Obsidian (`> [!tip]`) show as colored boxes, with extra kinds such as `theorem`, `definition` and `proof`; `[!tip]-` starts folded and `[!tip]+` can be folded. Callouts can sit inside callouts, and code blocks and formulas inside them work as anywhere else: Enter in a code block keeps the new line in the callout, and the formula being edited shows typeset below it. Python, C and C++ files, and Python, C and C++ code blocks in notes, run with one click or Cmd/Ctrl+Enter: the output panel below the editors shows what they print, takes their input, and links errors to their line. A check button only looks for mistakes, without running anything. The same panel holds terminals: Ctrl+` opens your shell in the open folder, with colors and programs that ask for input working as in a terminal app, and you can keep several. Completion suggests names as you type: in Python and C++ files a language server reads the code, so names from libraries and your own modules are suggested too (`np.lins` offers `linspace`), with the parameters shown while you type a call and documentation on hover; Python uses pyright, which comes with the app, and C++ uses clangd if it is installed (on a Mac it comes with the Xcode command line tools). Without a server, and in code blocks of notes, the editor suggests built-ins, keywords and the names in the file. In math and in `.tex` files, LaTeX commands are suggested after a backslash, with braces placed for commands such as `\frac`. You can write snippets of your own in the settings, in the format of LaTeX Suite and with replacement functions, or import them from LaTeX Suite's `data.json`, which also brings its switches for fractions, brackets that grow around `\sum`, `\int` and `\frac`, Tab and matrix keys; yours replace a built-in snippet with the same trigger, and the built-in ones can be turned off. The settings list the keyboard shortcuts and every math snippet in use, and let you pick the Python and the C and C++ compilers from those found on the computer, conda and pyenv environments and a virtual environment in the folder included, or type a command or path. The search field in the title bar finds files by name or path and lines of text inside files, and each editor has its own find and replace bar. The interface is available in English and Simplified Chinese, follows your system language unless you choose otherwise, and switches language at once, without a restart. Everything under "Planned features" is still to come.

## Trying it out

File > Open Sandbox opens a temporary folder of samples, with a folder for each feature, such as math and snippets, callouts, running code or LaTeX, and in each a guide to what to try and files to try it on. It comes in English and in Chinese, after the language of the interface, and is deleted, with everything changed in it, when you leave it, open another folder or quit. The samples are in [sandbox/](sandbox/README.md).

To look something up without leaving your own folder, Manual at the left of the status bar (or Help > Stemma Manual, F1) opens the manual in a tab: a chapter for each part of the app, which can be searched, in the language of the interface. It works before a folder is open too. Its chapters are in [manual/](manual/README.md).

## Why

Two things slow down STEM work again and again:

- While writing a problem set, you keep flipping back through earlier pages to find a derivation or a formula.
- While programming, you spend a long time hunting for a function you wrote weeks ago in a long notebook or project.

Stemma treats formulas and functions as things you can search, insert, and reuse, on top of the plain files you already have.

## Planned features

**Writing**

- Markdown as the main format, with math rendered in place as you type (done) and a plain source mode when you want it (done)
- Snippets in the style of Obsidian LaTeX Suite (done: the default set, your own snippets, and importing them from LaTeX Suite)
- Callouts as in Obsidian, with kinds for theorems, definitions and proofs, folding, and callouts inside callouts (done), kinds of your own with a color and an icon, read from Obsidian's Callout Manager plugin or made in the settings, and every kind suggested as you type `> [!` (done)
- What popular Obsidian plugins add (done): an outline of the note's headings and a links view with backlinks, outgoing links and unlinked mentions in the sidebar (View > Outline, View > Links); Edit > Insert Template…, which fills `{{title}}`, `{{date}}`, `{{time}}` and `{{folder}}` into a note from the templates folder, or a homework or lecture template that comes with the app, and merges its properties into the note's; tables whose columns line up as you press Tab or Enter, with rows and columns added, removed, moved and aligned from Markdown > Table, as in Advanced Tables; File > File History…, which keeps a snapshot of each file as it is saved, for 14 days, shows each against the file as it is now and puts one back, deleted files included; and a word count in the status bar, with Chinese counted by character
- Works with an Obsidian vault: `[[links]]` between notes that you can click and complete, and that follow a note when it is renamed or moved (done), and pictures shown in notes, with pasted and dropped pictures saved in the attachment folder (done); pictures and PDFs open in tabs, and PDFs can be searched and placed beside a note (done), and export of a note to PDF as it reads, from File > Export to PDF, with a dialog for paper, margins, font, header and footer, page breaks and bookmarks beside a live preview of the pages (done); the rest of Obsidian's syntax: footnotes (`[^1]` and `^[inline]`) shown as numbers that lead to their text, `==highlights==`, `%%comments%%`, `#tags`, block ids and formatting HTML such as `<u>` and `<br>`, also in the exported PDF and LaTeX (done); typing `【【` with a Chinese input method writes `[[`, and `】】` steps out of the link as `]]` does (done); and a preview of the linked note, section, picture or footnote while you hold Cmd (Ctrl) over a link, or on hover alone if you choose so in the settings (done)
- Configurable Markdown to LaTeX conversion, with export profiles you edit in a settings screen (done: File > Export to LaTeX writes the note as a `.tex` file beside it and opens it there, ready to build, and File > Export to LaTeX and Build PDF builds it straight away and opens the PDF beside the note; a profile sets the class, preamble and engine, the command for each level of heading, how display math and code blocks are written, and the environment each kind of callout becomes, and two come with the app: an English article and a Chinese one with ctex and XeLaTeX)
- Side-by-side panes that you can split and arrange freely, for example Markdown on the left and the generated LaTeX or the compiled PDF on the right
- Full LaTeX editing and compilation for `.tex` files, with a choice of engine (done: Cmd/Ctrl+Enter builds with latexmk or Tectonic, the PDF opens beside the source and follows each save, and errors and warnings are marked on their lines and listed in the panel below; `% !TeX root` and `% !TeX program` are understood; Opt+Cmd+J (Ctrl+Alt+J) or the button beside the build button shows the line under the cursor in the PDF, and Cmd/Ctrl+click on the PDF opens the line it comes from, through SyncTeX)
- A format bar and language menus (done: a narrow strip beside notes and `.tex` files has buttons for common syntax, formulas, Greek letters, symbols and matrices, and can be turned off in the settings; the menu bar gains a Python, C++, Markdown or LaTeX menu for the file in front, with running in a terminal or with a command of your own, the Python interpreter, the C++ standard, formatting, common code, the build engine, document templates and documentation; clicking the language name in the status bar opens the same menu)

**Formula library**

- A searchable sidebar of formulas, each with a name, aliases, several forms, and the meaning and unit of every symbol (done: search by name or alias in English or Chinese, by the first letters of the pinyin, or by the formula itself; open it with Cmd/Ctrl+Shift+M)
- Packs for calculus I to III, university physics I and II, intermediate mechanics, analysis I and II, and linear algebra with differential equations (done; see [formulas/](formulas/README.md))
- Click to insert, then replace any symbol with another expression or with a value: each symbol is a stop that Tab visits (done)
- Vectors written with arrows or in bold, as you choose (done)
- Mark a formula in your own notes with a `> [!formula] Name` callout to add it to your personal library (done)
- Numeric and dimensional checks: fill in values to work out the remaining symbol, see whether the units of both sides agree, and work out the math at the cursor with Cmd/Ctrl+Shift+E (done)
- Step-by-step checking of the working in notes: each `=` after the first in a chain, and what follows `\Rightarrow`, is compared at random values with the definitions and equations written earlier under the same headings, and a step that is wrong, or only right for positive values, is marked with an example. Math in a `> [!given]` callout is taken as known, `:=` marks a definition and shows as ≔, and `%%nocheck%%` after a formula leaves it alone (done)
- Unit checks of the working: give units to the basic symbols, as `[m] = \mathrm{kg}` or `[v] = LT^{-1}` in a `> [!given]` callout; symbols defined from them, as `p = mv`, take their units, and both sides of every equation, the terms of every sum and what goes into a function or exponent are checked, with a warning when a symbol is defined again with another unit (done)
- Symbolic math with SymPy, from Edit > Symbolic Math, in the Python of the settings: simplify (⌥⌘E), expand and factor the expression before the cursor, work out derivatives and integrals written in it, differentiate and integrate by a chosen variable, solve the equations of a formula for chosen unknowns, and find determinants, inverses, eigenvalues and characteristic polynomials of matrices, with exact fractions and roots written back into the note; with SymPy installed, the step checks confirm a step is wrong exactly before marking it (done)
- Plots: a `` ```plot `` block draws graphs (`y = …`, `f(x) = …`, `x(t) = …`), polar and parametric curves, equations in x and y, vector fields and points, one per line as math is written in the note, with sliders for parameters that write their values back, dragging and pinch zoom, and ticks in π where the range is; Edit > Plot Math (⌥⌘P) makes one from the formula at the cursor, and PDF export prints them (done)

**Programming**

- An index of the functions in a file or a whole project, across Python, Jupyter notebooks, C, and C++ (done: the Functions view of the sidebar lists them by file, finds them by name, signature or documentation, and goes to a definition, in a notebook to its cell)
- Usage cards built from docstrings and your own notes (cards from docstrings and doc comments are done, with parameters, return values, exceptions and examples shown apart and math typeset; Google, NumPy, reStructuredText and Doxygen styles are read; your own notes are still to come)
- Run Python and notebooks, compile and run C and C++ (done for Python, C and C++ files and code blocks, with C linked to the math library, and for Jupyter notebooks: `.ipynb` files open as cells that run in a Jupyter kernel of the Python in Settings (click the kernel name to switch to another installed kernel or Python for that notebook), with Jupyter's keys, outputs such as tables, pictures and formulas, `input()`, Interrupt and Restart, and files saved as Jupyter writes them; the Python needs `ipykernel`)
- Completion as you type, from language servers that understand imported libraries (done for Python, C and C++ files; code blocks in notes get the editor's own suggestions)
- An offline documentation pane (done: View → Documentation, Cmd/Ctrl+Shift+D, downloads the Python documentation for the version of the Python in Settings and the cppreference book for C and C++ when you first ask for them, or installs them from a zip you downloaded, then searches their names and shows their pages without a connection; names from installed Python packages, such as `numpy.linspace`, are looked up from their own docstrings without downloading anything)

**Browsing**

- A web browser in tabs beside your notes, with an address bar that also searches, find in page, and web links from notes and PDFs opening there (done: File > New Browser Tab, Cmd/Ctrl+T)
- A built-in ad and tracker blocker, from EasyList and EasyPrivacy (done; it can be turned off under Settings, Browser)
- Chrome extensions, installed from the Chrome Web Store or loaded from a folder, `.zip` or `.crx` file, with their buttons in the toolbar (done; extensions that block with Chrome's newer `declarativeNetRequest` rules, such as uBlock Origin Lite, do not work, but uBlock Origin's Chromium release does)

## Principles

- **Local first.** Everything runs on your machine.
- **Plain files.** Your work stays in `.md`, `.tex`, `.ipynb`, `.py`, and `.cpp` files that any other tool can open. The formula library and the function index are layers on top of those files.

## Installing

Download the latest version from [Releases](https://github.com/Driver066/stemma/releases): an installer for Windows and a disk image for Apple silicon Macs. What changed in each version is in [CHANGELOG.md](CHANGELOG.md).

Each pull request also builds an installer for Windows (`Stemma Setup <version>.exe`) and a disk image for Apple silicon Macs (`Stemma-<version>-arm64.dmg`), kept with the run of the CI workflow under **Artifacts**. None of them is signed by a registered developer, so the system asks once before the first start:

- **macOS:** drag Stemma to Applications and open it. When macOS says it cannot check the app, open **System Settings > Privacy & Security**, scroll to the message about Stemma, and click **Open Anyway**. Or, in Terminal: `xattr -dr com.apple.quarantine /Applications/Stemma.app`.
- **Windows:** when SmartScreen says it protected your PC, click **More info**, then **Run anyway**.

Python runs and completion use the Python on your computer. C and C++ need a compiler and, for completion from libraries, clangd, which reads `.c` files as C unless a `compile_commands.json` or `compile_flags.txt` says otherwise: on a Mac both come with the Xcode command line tools (`xcode-select --install`), and on Windows with LLVM or MinGW.

## Development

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

### Packaging

`npm run package` makes the app for the system you run it on, in `release/`: on a Mac `release/mac-arm64/Stemma.app` and a disk image, on Windows an installer. It is not signed by a registered developer; see Installing for what that means for others.

On a Mac, the icon is the Icon Composer bundle in `build/icons/AppIcon.icon`, which macOS 26 and later draw in Liquid Glass. Compiling it needs full Xcode 26 or later, not only the Command Line Tools. Earlier macOS versions use `build/icon.icns`. When you run from the sources, the Dock shows the plain icon in `build/icon.png`. See [build/icons/README.md](build/icons/README.md).

To run the end-to-end tests against a packaged app, set `STEMMA_APP` to its executable, for example `STEMMA_APP=release/mac-arm64/Stemma.app/Contents/MacOS/Stemma npx playwright test`.

The code is split by Electron process: `src/main` (window, menu, file access), `src/preload` (the narrow API exposed to the page), and `src/renderer` (the interface). `src/shared` holds the types both sides agree on. The page never touches the file system directly, and the main process only reads and writes inside the folder you opened.

## License

[MIT](LICENSE). Work adapted from other projects is listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
