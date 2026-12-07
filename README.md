<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">Stemma</h1>

<p align="center">
  <b>A homework editor for math, physics and code.</b><br>
  Write in Markdown and LaTeX, check your working as you go, and keep every formula and function you have written one search away.
</p>

<p align="center">
  <a href="https://github.com/Driver066/stemma/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Driver066/stemma?label=download&color=2f7fe0"></a>
  <img alt="macOS (Apple silicon) and Windows" src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-lightgrey">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/Driver066/stemma"></a>
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

![A physics homework note with typeset math beside the Python that checks it, with its output below](docs/images/en/overview.png)

Stemma is a free desktop app for STEM coursework. You write notes and problem sets in Markdown with LaTeX math, the way you would in Obsidian, and run Python and C++ beside them. On top of that, Stemma treats what you have already written as something to reuse: formulas you can search and fill in, steps it checks for you, functions you can find again weeks later.

Everything stays in plain files on your computer (`.md`, `.tex`, `.ipynb`, `.py`, `.cpp`), so you can open the same folder in Obsidian, VS Code or Jupyter at any time. There is no account and nothing is uploaded.

## What it does

### Write math as fast as you think

<img src="docs/images/en/snippets.gif" alt="Typing mk, K = 1/2, m v sr turns into the typeset formula K = ½mv²" width="620">

- Math between `$…$` and `$$…$$` is typeset in place, and its source comes back when the cursor reaches it, with a live preview above while you edit.
- Snippets in the style of Obsidian's LaTeX Suite: `mk` starts a formula, `1/` becomes a fraction, `sr` becomes a square, and Tab moves on. Bring your own snippets from LaTeX Suite's `data.json`, or write new ones in the settings.
- LaTeX commands are suggested as you type, and the source is colored by its parts so you can see which brace closes what.
- Define your own commands once in the settings, as `\newcommand{\R}{\mathbb{R}}` or `\DeclareMathOperator{\Hom}{Hom}`, and use them in every note.

### A formula library you can fill in

![The formula sidebar with the projectile range formula, its symbols and units, and a calculation of R = 40.77 m](docs/images/en/formulas.png)

- Over 600 formulas and theorems from calculus I to III, linear algebra and differential equations, analysis, complex analysis, abstract algebra, probability and statistics, university physics (mechanics, heat, waves, electricity and magnetism), intermediate and theoretical mechanics, electrodynamics, quantum mechanics, mathematical methods and lab data analysis, each with the meaning and unit of every symbol and its other forms. Search by name, by the formula itself, or in Chinese and by pinyin initials.
- Click to insert, then Tab through the symbols and type your own letters or values.
- Fill in all symbols but one and Stemma works out the last, checking the units on the way, and writes the working into your note.
- Mark a formula in your own notes with a `> [!formula]` callout, or a theorem with `> [!theorem]`, and it joins your personal library.
- The Constants page of the sidebar holds over fifty of the physical constants you use most (CODATA 2022 recommended values, with units and uncertainties). Find one by name, symbol or pinyin initials and put it into your note with its unit in one click; working out math afterwards takes it as a given value.

### It checks your working

![A step marked wrong in a derivation, with a note giving values at which the two sides differ](docs/images/en/checking.png)

- Each `=` in a chain of working is checked at random values against what you defined earlier in the problem. A step that is wrong, or only right for positive values, is marked with an example.
- Working with complex numbers is checked too, with Log and Arg held to their principal values; where log or a power differs only by a choice of branch, you get a hint instead of a mark. Permutations in cycle notation are checked as permutations.
- Give the basic symbols units, as `[v] = \mathrm{m/s}`, and every equation and sum is checked for units too.
- Simplify, expand, factor, differentiate, integrate, solve, take limits, residues and Taylor or Laurent series, and work with matrices through SymPy, with exact results written back into the note.
- For abstract algebra: arithmetic modulo n, congruences by the Chinese remainder theorem, factoring over finite fields, minimal polynomials and Galois groups, and the Cayley table of $S_n$, $D_{2n}$, $Q_8$, $(\mathbb{Z}/n)^\times$ and other small groups. A `` ```tikzcd `` block draws a commutative diagram in place and exports to LaTeX as tikz-cd.

### Plots from the math you write

![A plot of a damped oscillation and its envelope, with sliders for the parameters](docs/images/en/plotting.png)

A `` ```plot `` block draws what you write in it, as you would write it in math: graphs, parametric and polar curves, equations in x and y, vector fields, points, and complex functions by domain coloring or the picture of a grid. Parameters get sliders, and the values you settle on are written back into the note. Exported PDFs include the plots.

### Chemistry in the same notes

![An unbalanced equation marked in a chemistry note, with the counts of each atom and a Balance button, and the periodic table in the sidebar](docs/images/en/chemistry.png)

- Write reactions and quantities with mhchem: `\ce{2H2 + O2 -> 2H2O}` and `\pu{9.0 g}`. Type `cee` for one, or pick arrows, charges, states and hydrates from the format bar.
- An equation that does not keep its atoms or charge is marked, with the count of each side and a fix that balances it.
- Point at a formula to see its molar mass and what share of it each element makes.
- A periodic table in the sidebar and in a tab of its own: atomic weight, electronegativity, electron configuration, ground term and oxidation states of each element, searchable in English or Chinese, and the molar mass of any formula you type.

### Structures, drawn and turned in 3D

![A note on the synthesis of aspirin, with a reaction and structures drawn from SMILES and a molfile, and the structure editor open beside it](docs/images/en/structures.png)

- Draw structures and reactions in Ketcher, the structure editor, beside your notes: bonds and wedges, charges and radicals, reaction and mechanism arrows, R/S labels. It opens and saves `.ket`, `.mol`, `.rxn`, `.sdf`, and ChemDraw's `.cdxml` and `.cdx`.
- Embed a structure file in a note with `![[aspirin.mol]]`, or write SMILES in a `` ```smiles `` block, one structure on each line. Both are drawn in the note and in exported PDFs.
- See any molecule in 3D: its shape is worked out from bond lengths and angles and a force field, to turn with the mouse.
- Paste from ChemDraw: the drawing is saved as a `.cdx` file and embedded.

### Lone pairs and mechanisms

![An SN2 mechanism drawn in the structure editor, with lone pairs counted on hydroxide and bromine, partial charges and two curved arrows, and the same picture in the note beside it](docs/images/en/chemistry-electrons.png)

- Turn on Lone pairs and every atom shows the ones it has, counted from its valence electrons, charge, bonds and hydrogens. Add or take away pairs by hand, drag them where you like, and draw them as dots or bars.
- Add single electrons, circled charges ⊕ ⊖ and partial charges δ+ δ−.
- Draw curved arrows for mechanisms from a lone pair, a bond or an atom to an atom or a bond, full or fishhook. They stay on their atoms when the molecule moves, and bend where you drag them.
- All of it is saved in `.ket` and `.cdxml` files and drawn in your notes and their PDFs.

### Chemistry homework, worked out

![A lab note with a reagent table filled in from equivalents, and an ICE table solved for the pH of acetic acid](docs/images/en/chemistry-calculations.png)

- Turn on significant figures for a note, and Work Out Result keeps them as chemistry courses count them, logarithms and pH included. Values written with `\pm` carry their uncertainty through. Results stay in grams and litres.
- A `` ```reagents `` block is the reagent table of a lab notebook: give the formulas, one amount and the equivalents, and the molar masses, mmol, masses, volumes and yield are worked out.
- An `` ```ice `` block solves an equilibrium exactly, with its I, C and E rows, x and the pH.
- A `` ```calibration `` block fits standards to a line and reads unknowns off it, with their uncertainties and a plot.
- Formula packs for general chemistry 1 and 2, analytical chemistry and physical chemistry.

### Run code next to your notes

![A Python file run from the editor, with its output in the panel below](docs/images/en/code.png)

- Run Python, C and C++ files, or code blocks inside a note, with Cmd/Ctrl+Enter. The output panel takes input and links errors to their line, and a terminal sits in the same panel.
- Completion, signatures and documentation on hover from real language servers: pyright (included) for Python and clangd for C and C++, so names from NumPy or your own modules are suggested too.
- Offline documentation for Python and C++, downloaded once and searchable without a connection.

![A Jupyter notebook with a Matplotlib plot, in the dark theme](docs/images/en/notebook.png)

Jupyter notebooks open as cells that run in a kernel from your own Python, with Jupyter's keys, rich outputs, and files saved the way Jupyter writes them.

### Find the functions you wrote

![The Functions sidebar showing a usage card for projectile_range, with its parameters, return value, formula and example](docs/images/en/functions.png)

The Functions view lists every function in your folder, across Python files, notebooks, C and C++, and finds them by name, signature or words in their documentation. Docstrings in the Google, NumPy, reStructuredText or Doxygen style become usage cards, with math typeset.

### Hand in a clean PDF

![The Export to PDF dialog with paper, margin and font settings beside a preview of the pages](docs/images/en/pdf-export.png)

- Export a note to PDF as it reads, with paper size, margins, fonts, header and footer, page breaks and bookmarks, and a live preview of the pages.
- Or export it to LaTeX with rules you set (document class, preamble, how each callout becomes an environment), and build it with latexmk or Tectonic. `.tex` files can be edited and built directly, with the PDF beside them and SyncTeX in both directions.

### At home in your Obsidian vault

Open your vault as it is. `[[links]]` are clickable, complete as you type and follow a note when you rename or move it; pictures show in place; callouts, footnotes, `==highlights==`, `%%comments%%`, tags and properties all work, and previews show when you hold Cmd (Ctrl) over a link. Stemma also brings in what popular plugins add: an outline and backlinks, templates, tables that line up as you type, your own callout kinds, and a file history that can bring back deleted files.

### And also

- Panes you can split and arrange freely, and four ways to edit a note, from a live preview that hides Markdown marks to plain source.
- A web browser in tabs, with an ad blocker and Chrome extensions, so references and course pages open next to your notes.
- Light and dark themes, and an interface in English and Simplified Chinese.

## Download

| System | Download |
| --- | --- |
| macOS (Apple silicon) | `Stemma-<version>-arm64.dmg` from the [latest release](https://github.com/Driver066/stemma/releases/latest) |
| Windows | `Stemma.Setup.<version>.exe` from the [latest release](https://github.com/Driver066/stemma/releases/latest) |
| Linux (x64), most distributions | `Stemma-<version>-x86_64.AppImage` from the [latest release](https://github.com/Driver066/stemma/releases/latest) |
| Linux (x64), Debian and Ubuntu | `stemma_<version>_amd64.deb` from the [latest release](https://github.com/Driver066/stemma/releases/latest) |

Stemma is not signed by a registered developer yet, so your system asks once before the first start:

- **macOS:** drag Stemma to Applications and open it. When macOS says it cannot check the app, open **System Settings > Privacy & Security**, scroll to the message about Stemma and click **Open Anyway**. Or run `xattr -dr com.apple.quarantine /Applications/Stemma.app` in Terminal.
- **Windows:** when SmartScreen says it protected your PC, click **More info**, then **Run anyway**.

On Linux nothing asks, but the two downloads start differently:

- **AppImage:** make it runnable with `chmod +x Stemma-*.AppImage`, or under Properties > Permissions in the file manager, then open it. It needs FUSE 2: if it does not start, run `sudo apt install libfuse2t64` (`libfuse2` on Ubuntu 22.04 and Debian 12).
- **.deb:** `sudo apt install ./stemma_<version>_amd64.deb` installs it with an entry in the applications menu. Install a newer one the same way to update.

Linux builds need glibc 2.35 or later: Ubuntu 22.04, Debian 12, Fedora 36 or newer.

## Getting started

1. **Open a folder** with File > Open Folder. Any folder of notes works, an Obsidian vault included.
2. **Try the sandbox.** File > Open Sandbox opens a folder of samples with a short guide for each feature. It is thrown away when you leave it, so try anything.
3. **Read the manual.** Help > Stemma Manual (F1), or the button at the left of the status bar, explains every feature and lists the shortcuts. You can also read it here, in [manual/](manual/en/01-getting-started.md).

Writing notes, math, formulas, plots and PDF export need nothing else. Some features use tools you may already have:

| To… | You need |
| --- | --- |
| Run Python, and get completion for it | Python 3. Choose which one in Settings > Run, conda and virtual environments included. |
| Use symbolic math and exact step checks | [SymPy](https://www.sympy.org): `python -m pip install sympy` |
| Run Jupyter notebooks | `python -m pip install ipykernel` |
| Run C and C++, and complete their names | A compiler and clangd. On a Mac: `xcode-select --install`. On Windows: [LLVM](https://llvm.org) or MinGW. On Debian or Ubuntu: `sudo apt install build-essential clangd`. |
| Build LaTeX | [Tectonic](https://tectonic-typesetting.github.io) or a TeX distribution with latexmk, such as MacTeX, MiKTeX or TeX Live (on Debian or Ubuntu: `sudo apt install latexmk texlive-latex-recommended texlive-xetex`) |

Newer Linux distributions refuse `pip install` into the system's Python. Use a virtual environment (`python3 -m venv .venv` in your folder: Settings > Run lists it), conda, or the distribution's packages, such as `sudo apt install python3-sympy python3-ipykernel`.

## Status

Stemma is young and changes quickly; see the [changelog](CHANGELOG.md) for what each version brought. If something does not work or you miss a feature, please [open an issue](https://github.com/Driver066/stemma/issues).

## Contributing

Stemma is built with Electron, React, CodeMirror 6 and KaTeX. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to run it from source, test it and package it.

## License

[MIT](LICENSE). Work adapted from other projects is listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
