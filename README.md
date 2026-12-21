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
  <a href="#made-for-your-subject">By subject</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

![A physics homework note with typeset math beside the Python that checks it, with its output below](docs/images/en/overview.png)

Stemma is a free desktop app for STEM coursework. You write notes and problem sets in Markdown with LaTeX math, the way you would in Obsidian, draw molecules and plots in the same notes, and run Python, Java and C++ beside them. On top of that, Stemma treats what you have already written as something to reuse and check: formulas you can search and fill in, steps it checks for you, equations it balances, functions you can find again weeks later.

Everything stays in plain files on your computer (`.md`, `.tex`, `.ipynb`, `.py`, `.java`, `.cpp`, `.mol`, `.cdxml`), so you can open the same folder in Obsidian, VS Code, Jupyter or ChemDraw at any time. There is no account and nothing is uploaded.

## Highlights

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="docs/en/math.md#every-step-checked"><img src="docs/images/en/checking.gif" alt="A wrong step in a derivation marked, explained and fixed"></a><br>
      <b><a href="docs/en/math.md#every-step-checked">It checks your working</a></b><br>
      Every <code>=</code> is tested, units included; a wrong step is marked with values where it fails.
    </td>
    <td width="33%" valign="top">
      <a href="docs/en/math.md#plots"><img src="docs/images/en/plotting.gif" alt="A point dragged along a sine curve, with its tangent and the area under the curve following"></a><br>
      <b><a href="docs/en/math.md#plots">Plots from the math you write</a></b><br>
      Sliders, draggable points, regions, tangents and areas, and exact intersections from SymPy.
    </td>
    <td width="33%" valign="top">
      <a href="docs/en/physics.md#the-formula-library"><img src="docs/images/en/formulas.gif" alt="The projectile range formula found in the library, filled in and worked out"></a><br>
      <b><a href="docs/en/physics.md#the-formula-library">A formula library you can fill in</a></b><br>
      Over 600 formulas and theorems, worked out with your values and written into the note.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <a href="docs/en/chemistry.md"><img src="docs/images/en/balance.gif" alt="An unbalanced reaction marked and balanced with one click"></a><br>
      <b><a href="docs/en/chemistry.md">Chemistry in the same notes</a></b><br>
      Reactions balanced, molar masses, structures, mechanisms and lab calculations.
    </td>
    <td width="33%" valign="top">
      <a href="docs/en/math.md#symbolic-math"><img src="docs/images/en/upper-math.png" alt="Residues, a Laurent series and domain coloring beside a commutative diagram and the Cayley table of S3"></a><br>
      <b><a href="docs/en/math.md#symbolic-math">Symbolic math, up to Galois groups</a></b><br>
      Integrals, matrices, series, residues and Cayley tables, exact, in place.
    </td>
    <td width="33%" valign="top">
      <a href="docs/en/writing.md#the-scratchpad-and-drawing"><img src="docs/images/en/calculator.gif" alt="Calculations with physical constants in the scratchpad, one put into the note"></a><br>
      <b><a href="docs/en/writing.md#the-scratchpad-and-drawing">A scratchpad beside every note</a></b><br>
      A calculator, plot, structure and code drafts that keep until you clear them.
    </td>
  </tr>
</table>

## Made for your subject

Each page below goes through what Stemma does for one subject, with pictures, so you can see whether it fits your courses before you download it.

### If you study math

Every step of a derivation checked as you write it, exact answers from SymPy written after the equals sign, equations numbered and referenced as in LaTeX, and plots you can drag. It goes beyond calculus: matrices and eigenvectors, residues and Laurent series, Cayley tables, finite fields and Galois groups, with theorem, proof and definition callouts and commutative diagrams.

**[Stemma for math students →](docs/en/math.md)**

### If you study physics

Units checked in every equation, numbers worked out with their units, significant figures and uncertainties, over fifty CODATA constants one click away, Lagrangians turned into equations of motion and Hamiltonians, and phase portraits, vector fields and trajectories with sliders. Formula packs run from university physics to electrodynamics and quantum mechanics.

**[Stemma for physics students →](docs/en/physics.md)**

### If you study chemistry

Reactions written with mhchem and balanced in one click, molar masses under the pointer, a periodic table, and structures and mechanisms drawn with ChemDraw's keys, lone pairs and curved arrows, saved as ChemDraw files. ICE tables, reagent tables, calibration curves and TLC plates work themselves out in the note.

**[Stemma for chemistry students →](docs/en/chemistry.md)**

### If you write code

Python, Java, C and C++ run beside your notes with one key, Jupyter notebooks open as cells with Jupyter's keys, completion and errors come from real language servers, documentation works offline, and every function you have written is listed with a usage card made from its docstring.

**[Stemma for programming →](docs/en/programming.md)**

### For every note

Whatever you study, notes get tables edited right in their cells, blocks you drag to move, focus mode and typewriter scrolling, a stopwatch, countdown and pomodoro timer, a command palette that understands pinyin initials, search and replace across files, link previews, one panel for everything the checks find, a scratchpad, Excalidraw drawings, PDFs to read, mark and export (homework a page per problem, with the pages of each problem for Gradescope), a PDF toolbox to merge, split, reorder and turn pages and turn phone photos into PDFs, and a browser in a tab. Your Obsidian vault opens as it is.

**[Writing and the workspace →](docs/en/writing.md)**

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
| Run Java notebooks and JShell | JDK 17+ and the built-in Java (JShell) kernel |
| C and C++ notebooks and interactive terminals | [Install xeus-cpp](manual/en/12-notebooks.md) and jupyter-console. See Help → Check Environment for the command. |
| Run Python notebooks | `python -m pip install ipykernel` |
| Run Java | A JDK with `javac` and `java`. Select your course version in Settings > Run. |
| Run C and C++, and complete their names | A compiler and clangd. On a Mac: `xcode-select --install`. On Windows: [LLVM](https://llvm.org) or MinGW. On Debian or Ubuntu: `sudo apt install build-essential clangd`. |
| Build LaTeX | [Tectonic](https://tectonic-typesetting.github.io) or a TeX distribution with latexmk, such as MacTeX, MiKTeX or TeX Live (on Debian or Ubuntu: `sudo apt install texlive-latex-extra texlive-xetex texlive-lang-chinese latexmk`) |

Newer Linux distributions refuse `pip install` into the system's Python. Use a virtual environment (`python3 -m venv .venv` in your folder: Settings > Run lists it), conda, or the distribution's packages, such as `sudo apt install python3-sympy python3-ipykernel`.

## Status

Stemma is young and changes quickly; see the [changelog](CHANGELOG.md) for what each version brought. If something does not work or you miss a feature, please [open an issue](https://github.com/Driver066/stemma/issues).

## Contributing

Stemma is built with Electron, React, CodeMirror 6 and KaTeX. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to run it from source, test it and package it.

## License

Copyright © 2026 Xiaocheng Zhu.

Stemma is free software: you can redistribute it and/or modify it under the terms of the [GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version (GPL-3.0-or-later). It comes with no warranty; see the license for details.

Versions up to and including 0.10.0 were released under the MIT License, and those releases keep it. Work adapted from other projects is listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
