<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">Stemma</h1>

<p align="center">
  <b>A homework editor for math, physics, chemistry and code.</b><br>
  Write in Markdown and LaTeX, check your working as you go, and keep every formula, structure and function you have written one search away.
</p>

<p align="center">
  <a href="https://github.com/Driver066/stemma/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Driver066/stemma?label=download&color=2f7fe0"></a>
  <img alt="macOS (Apple silicon), Windows and Linux" src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey">
  <a href="LICENSE"><img alt="GPL-3.0 license" src="https://img.shields.io/github/license/Driver066/stemma"></a>
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

![A physics homework note with typeset math beside the Python that checks it, with its output below](docs/images/en/overview.png)

Stemma is a free desktop app for STEM coursework. You write notes and problem sets in Markdown with LaTeX math, the way you would in Obsidian, draw molecules and plots in the same notes, and run Python and C++ beside them. On top of that, Stemma treats what you have already written as something to reuse and check: formulas you can search and fill in, steps it checks for you, equations it balances, functions you can find again weeks later.

Everything stays in plain files on your computer (`.md`, `.tex`, `.ipynb`, `.py`, `.cpp`, `.mol`, `.cdxml`), so you can open the same folder in Obsidian, VS Code, Jupyter or ChemDraw at any time. There is no account and nothing is uploaded.

## Highlights

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="#it-checks-your-working"><img src="docs/images/en/checking.gif" alt="A wrong step in a derivation marked, explained and fixed"></a><br>
      <b><a href="#it-checks-your-working">It checks your working</a></b><br>
      Every <code>=</code> is tested, units included; a wrong step is marked with values where it fails.
    </td>
    <td width="33%" valign="top">
      <a href="#plots-from-the-math-you-write"><img src="docs/images/en/plotting.gif" alt="A point dragged along a sine curve, with its tangent and the area under the curve following"></a><br>
      <b><a href="#plots-from-the-math-you-write">Plots from the math you write</a></b><br>
      Sliders, draggable points, regions, tangents and areas, and exact intersections from SymPy.
    </td>
    <td width="33%" valign="top">
      <a href="#a-formula-library-you-can-fill-in"><img src="docs/images/en/formulas.gif" alt="The projectile range formula found in the library, filled in and worked out"></a><br>
      <b><a href="#a-formula-library-you-can-fill-in">A formula library you can fill in</a></b><br>
      Over 600 formulas and theorems, worked out with your values and written into the note.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <a href="#chemistry-in-the-same-notes"><img src="docs/images/en/balance.gif" alt="An unbalanced reaction marked and balanced with one click"></a><br>
      <b><a href="#chemistry-in-the-same-notes">Chemistry in the same notes</a></b><br>
      Reactions balanced, molar masses, structures, mechanisms and lab calculations.
    </td>
    <td width="33%" valign="top">
      <a href="#symbolic-math-from-calculus-to-galois-groups"><img src="docs/images/en/upper-math.png" alt="Residues, a Laurent series and domain coloring beside a commutative diagram and the Cayley table of S3"></a><br>
      <b><a href="#symbolic-math-from-calculus-to-galois-groups">Symbolic math, up to Galois groups</a></b><br>
      Integrals, matrices, series, residues and Cayley tables, exact, in place.
    </td>
    <td width="33%" valign="top">
      <a href="#a-scratchpad-beside-every-note"><img src="docs/images/en/calculator.gif" alt="Calculations with physical constants in the scratchpad, one put into the note"></a><br>
      <b><a href="#a-scratchpad-beside-every-note">A scratchpad beside every note</a></b><br>
      A calculator, plot, structure and code drafts that keep until you clear them.
    </td>
  </tr>
</table>

## What it does

- [Math and physics](#math-and-physics): [snippets](#write-math-as-fast-as-you-think), [the formula library and constants](#a-formula-library-you-can-fill-in), [step and unit checks](#it-checks-your-working), [symbolic math](#symbolic-math-from-calculus-to-galois-groups), [plots](#plots-from-the-math-you-write)
- [Chemistry](#chemistry): [reactions](#chemistry-in-the-same-notes), [structures](#structures-drawn-and-turned-in-3d), [mechanisms](#lone-pairs-and-mechanisms), [lab calculations](#chemistry-homework-worked-out)
- [Code](#code): [running it](#run-code-next-to-your-notes), [completion](#completion-that-knows-your-code), [notebooks](#jupyter-notebooks), [your functions](#find-the-functions-you-wrote)
- [Writing and the workspace](#writing-and-the-workspace): [the scratchpad](#a-scratchpad-beside-every-note), [PDF and LaTeX](#hand-in-a-clean-pdf), [Obsidian vaults](#at-home-in-your-obsidian-vault), [and more](#and-also)

## Math and physics

### Write math as fast as you think

<img src="docs/images/en/snippets.gif" alt="Typing mk, K = 1/2, m v sr turns into the typeset formula K = ½mv²" width="620">

- Math between `$…$` and `$$…$$` is typeset in place, and its source comes back when the cursor reaches it, with a live preview above while you edit.
- Snippets in the style of Obsidian's LaTeX Suite: `mk` starts a formula, `1/` becomes a fraction, `sr` becomes a square, and Tab moves on. Bring your own snippets from LaTeX Suite's `data.json`, or write new ones in the settings.
- LaTeX commands are suggested as you type, typeset in the list, and the source is colored by its parts so you can see which brace closes what.
- Define your own commands once in the settings, as `\newcommand{\R}{\mathbb{R}}` or `\DeclareMathOperator{\Hom}{Hom}`, and use them in every note.

### A formula library you can fill in

![The projectile range formula found in the formula sidebar, filled in with v₀ = 20 and θ = 0.785, worked out to R = 40.77 m and written into the note](docs/images/en/formulas.gif)

- Over 600 formulas and theorems from calculus I to III, linear algebra and differential equations, analysis, complex analysis, abstract algebra, probability and statistics, university physics (mechanics, heat, waves, electricity and magnetism), intermediate and theoretical mechanics, electrodynamics, quantum mechanics, mathematical methods, lab data analysis and chemistry, each with the meaning and unit of every symbol and its other forms. Search by name, by the formula itself, or in Chinese and by pinyin initials.
- Click to insert, then Tab through the symbols and type your own letters or values.
- Fill in all symbols but one and Stemma works out the last, checking the units on the way, and writes the working into your note.
- Mark a formula in your own notes with a `> [!formula]` callout, or a theorem with `> [!theorem]`, and it joins your personal library.

![The Constants page of the sidebar beside a note in which Planck's constant and the speed of light were inserted and the energy of a photon worked out from them](docs/images/en/constants.png)

The **Constants** page of the sidebar holds over fifty of the physical constants you use most (CODATA 2022 recommended values, with units and uncertainties). Find one by name, symbol or pinyin initials and put it into your note with its unit in one click: Work Out Result then takes it as a given value.

### It checks your working

![A step of a derivation marked wrong, with values at which its two sides differ; fixing sin θ to sin 2θ takes the mark away](docs/images/en/checking.gif)

- Each `=` in a chain of working is checked at random values against what you defined earlier in the problem. A step that is wrong, or only right for positive values, is marked with an example.
- Give the basic symbols units, as `[v] = \mathrm{m/s}`, and every equation and sum is checked for units too.
- Derivatives in the working (`\frac{d}{dt}`, `\frac{\partial L}{\partial \dot\theta}`) are worked out first, with dotted names as time derivatives, so Lagrangian mechanics can be checked step by step.
- Working with complex numbers is checked at complex points, with Log and Arg held to their principal values; where log or a power differs only by a choice of branch, you get a hint instead of a mark. Permutations in cycle notation are checked as permutations.

### Symbolic math, from calculus to Galois groups

![Eigenvalues and eigenvectors of a matrix, its inverse, an integral and a Taylor series, each written after its formula](docs/images/en/symbolic.png)

- Simplify, expand, factor, differentiate, integrate (definite integrals too), solve, and take limits and Taylor or Laurent series through SymPy, with exact results written back into the note after the formula.
- Matrices: determinant, inverse, rank, transpose, trace, row echelon form, kernel and column space, eigenvalues and eigenvectors, diagonalization and the characteristic polynomial. A matrix named earlier, as `A = \begin{pmatrix}…\end{pmatrix}`, can be used by name.
- For mechanics: the equations of motion and the Hamiltonian from a Lagrangian.
- Work Out Result gives exact fractions when the math has only whole numbers and fractions, and uses the values written earlier in the note.

![A complex analysis note with a residue, a Laurent series and the domain coloring of a Möbius map, beside group theory notes with a commutative diagram and the Cayley table of S3](docs/images/en/upper-math.png)

- Complex analysis: residues, Laurent series about a point, and plots of complex functions by domain coloring or the picture of a grid.
- Abstract algebra: arithmetic modulo n, congruences by the Chinese remainder theorem, factoring over finite fields, minimal polynomials and Galois groups, and the Cayley table of $S_n$, $A_n$, $D_{2n}$, $Q_8$, $(\mathbb{Z}/n)^\times$ and other small groups.
- A `` ```tikzcd `` block draws a commutative diagram in place and exports to LaTeX as tikz-cd.

### Plots from the math you write

![A point dragged along a sine curve: the dashed tangent and the shaded area under the curve follow it](docs/images/en/plotting.gif)

A `` ```plot `` block draws what you write in it, as you would write it in math: graphs, functions by cases, parametric and polar curves, equations and inequalities in x and y, vector fields, phase portraits, points, and complex functions. Parameters get sliders, and the values you settle on are written back into the note.

![A feasible region with a family of parabolas and a purple line, beside sin x and cos x with their intersection labelled exactly as (π/4, √2/2)](docs/images/en/plot-features.png)

- **Move the pointer along a line** to read its points, and see its zeros, highest and lowest points and where it meets other lines. SymPy gives them exactly, as $(\frac{\pi}{4}, \frac{\sqrt 2}{2})$. Click to keep a point, and + to write it into the block.
- **Drag points** whose coordinates are sliders; whatever depends on them follows.
- **Regions** from inequalities, with dashed edges where they are strict; **families** of curves with `c \in \{1, 2, 3\}`; derivatives `f'(x)`; **areas** with `\int_a^b f(x)\,dx`; and `\color{…}`, dashed, dotted and thick lines.
- **Plot Math** (`⌥⌘P`, or `Ctrl+Alt+P`) makes a plot block from the formula at the cursor, with sliders for the symbols the note gives no value.
- Exported PDFs include the plots, LaTeX export writes them as TikZ, and **Mathematica** copies a plot as Wolfram Language; File > Export to Mathematica Notebook writes a whole note as a `.nb`.

## Chemistry

### Chemistry in the same notes

![An unbalanced reaction for burning propane, marked with the count of each atom on each side and a Balance button, balanced with one click](docs/images/en/balance.gif)

- Write reactions and quantities with mhchem: `\ce{2H2 + O2 -> 2H2O}` and `\pu{9.0 g}`. Type `cee` for one, or pick arrows, charges, states and hydrates from the format bar.
- An equation that does not keep its atoms or charge is marked, with the count of each side and a fix that balances it.
- Point at a formula to see its molar mass and what share of it each element makes.

![A chemistry note beside the periodic table in the sidebar, open at iron](docs/images/en/chemistry.png)

A periodic table in the sidebar and in a tab of its own gives the atomic weight, electronegativity, electron configuration, ground term and oxidation states of each element, searchable in English or Chinese, and the molar mass of any formula you type.

### Structures, drawn and turned in 3D

![A note on the synthesis of aspirin, with a reaction and structures drawn from SMILES and a molfile, and the structure editor open beside it](docs/images/en/structures.png)

- Draw structures and reactions in Ketcher, the structure editor, beside your notes: bonds and wedges, charges and radicals, reaction and mechanism arrows, R/S labels, and ChemDraw's hotkeys. It opens and saves `.ket`, `.mol`, `.rxn`, `.sdf`, and ChemDraw's `.cdxml` and `.cdx`.
- Embed a structure file in a note with `![[aspirin.mol]]`, or write SMILES in a `` ```smiles `` block, one structure on each line. Both are drawn in the note and in exported PDFs.
- See any molecule in 3D: its shape is worked out from bond lengths and angles and a force field, to turn with the mouse.
- Paste from ChemDraw: the drawing is saved as a `.cdx` file and embedded.

### Lone pairs and mechanisms

![An SN2 mechanism drawn in the structure editor, with lone pairs counted on hydroxide and bromine, partial charges and two curved arrows, and the same picture in the note beside it](docs/images/en/chemistry-electrons.png)

- Turn on Lone pairs and every atom shows the ones it has, counted from its valence electrons, charge, bonds and hydrogens. Add or take away pairs by hand, drag them where you like, and draw them as dots or bars.
- Add single electrons, circled charges ⊕ ⊖, partial charges δ+ δ−, and s, p and sp³ orbitals.
- Draw curved arrows for mechanisms from a lone pair, a bond or an atom to an atom or a bond, full or fishhook. They stay on their atoms when the molecule moves, and bend where you drag them.
- All of it is saved in `.ket` and `.cdxml` files, opens in ChemDraw as ChemDraw's own symbols, and is drawn in your notes and their PDFs.

### Chemistry homework, worked out

![A lab note with a reagent table filled in from equivalents, and an ICE table solved for the pH of acetic acid](docs/images/en/chemistry-calculations.png)

- Turn on significant figures for a note, and Work Out Result keeps them as chemistry courses count them, logarithms and pH included. Values written with `\pm` carry their uncertainty through. Results stay in grams and litres.
- A `` ```reagents `` block is the reagent table of a lab notebook: give the formulas, one amount and the equivalents, and the molar masses, mmol, masses, volumes and yield are worked out.
- An `` ```ice `` block solves an equilibrium exactly, with its I, C and E rows, x and the pH.
- A `` ```calibration `` block fits standards to a line and reads unknowns off it, with their uncertainties and a plot; a `` ```tlc `` block draws a TLC plate with each spot's Rf.
- Formula packs for general chemistry 1 and 2, analytical chemistry and physical chemistry.

## Code

### Run code next to your notes

![A Python file run from the editor, with its output in the panel below](docs/images/en/code.png)

- Run Python, C and C++ files, or code blocks inside a note, with Cmd/Ctrl+Enter. The output panel takes input and links errors to their line, and a terminal sits in the same panel.
- Offline documentation for Python and C++, downloaded once and searchable without a connection.

### Completion that knows your code

![NumPy's linspace suggested after np.linsp, with its signature beside the list](docs/images/en/completion.png)

- Completion, signatures, parameter hints and documentation on hover from real language servers: pyright (included) for Python and clangd for C and C++, so names from NumPy or your own modules are suggested too. Names are found by the starts of their words, and the ones you pick come first.
- The same works in notebooks, in the code blocks of a note (with what earlier blocks define) and in code drafts. Unknown names are underlined, F12 goes to a definition, and picking a name adds the import it needs.

### Jupyter notebooks

![A Jupyter notebook with a Matplotlib plot, in the dark theme](docs/images/en/notebook.png)

Jupyter notebooks open as cells that run in a kernel from your own Python, with Jupyter's keys, rich outputs, and files saved the way Jupyter writes them.

### Find the functions you wrote

![The Functions sidebar showing a usage card for projectile_range, with its parameters, return value, formula and example](docs/images/en/functions.png)

The Functions view lists every function in your folder, across Python files, notebooks, C and C++, and finds them by name, signature or words in their documentation. Docstrings in the Google, NumPy, reStructuredText or Doxygen style become usage cards, with math typeset.

## Writing and the workspace

### A scratchpad beside every note

![The calculator in the scratchpad works out the speed of a falling stone and the gravity at the Earth's surface from physical constants, and a result goes into the note](docs/images/en/calculator.gif)

A bar on the right (`⌥⌘\` on a Mac, `Ctrl+Alt+\` elsewhere) holds drafts for what you only need for a moment. They keep through a restart until you clear them, and any of them can be saved as a document or put into the note.

- **Calculator:** a scientific calculator that knows the physical constants (`G M_earth / R_earth^2`), degrees and radians, gives fractions and multiples of π exactly, and writes a calculation into the note as math.
- **Plot draft:** the lines of a plot block, drawn below as you type.
- **Structure draft:** the structure editor, for a molecule you want to look at.
- **Code draft:** Python cells in a kernel, or a short Python, C or C++ program.
- **Drawing board:** an Excalidraw board for a quick sketch.

### Hand in a clean PDF

![The Export to PDF dialog with paper, margin and font settings beside a preview of the pages](docs/images/en/pdf-export.png)

- Export a note to PDF as it reads, with paper size, margins, fonts, header and footer, page breaks and bookmarks, and a live preview of the pages.
- Or export it to LaTeX with rules you set (document class, preamble, how each callout becomes an environment), and build it with latexmk or Tectonic. `.tex` files can be edited and built directly, with the PDF beside them and SyncTeX in both directions.

### At home in your Obsidian vault

![A note whose link to projectile.py#projectile_range shows a preview of that function's code](docs/images/en/link-preview.png)

Open your vault as it is. `[[links]]` are clickable, complete as you type and follow a note when you rename or move it; pictures show in place; callouts, footnotes, `==highlights==`, `%%comments%%`, tags and properties all work. Hold Cmd (Ctrl) over a link to preview what it points to: a note, a page of a PDF, a structure, a notebook, or a function or lines of a code file. Stemma also brings in what popular plugins add: an outline and backlinks, templates, tables that line up as you type, your own callout kinds, and a file history that can bring back deleted files.

### And also

- Free drawing with Excalidraw built in: `.excalidraw` files open as a whiteboard, show as pictures in the notes that embed them and in their PDFs, and Obsidian's `.excalidraw.md` drawings open and save as they are.
- Open several folders, each in a window of its own, and get back to recent ones from File > Open Recent.
- Panes you can split and arrange freely, tabs with a right-click menu, file icons for many kinds of file, and four ways to edit a note, from a live preview that hides Markdown marks to plain source.
- A right-click menu in the editor that offers what fits where you click: formatting, Work Out Result and Symbolic Math on a formula, documentation for a name in code.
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

Copyright © 2026 Xiaocheng Zhu.

Stemma is free software: you can redistribute it and/or modify it under the terms of the [GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version (GPL-3.0-or-later). It comes with no warranty; see the license for details.

Versions up to and including 0.10.0 were released under the MIT License, and those releases keep it. Work adapted from other projects is listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
