<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">Stemma</h1>

<p align="center">
  <b>STEM notes, homework and lab reports.</b><br>
  Write in Markdown and LaTeX, check a derivation, run an experiment and hand in the results.
</p>

<p align="center">
  <a href="https://github.com/Driver066/stemma/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Driver066/stemma?label=download&color=2f7fe0"></a>
  <img alt="macOS (Apple silicon), Windows and Linux" src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-lightgrey">
  <a href="LICENSE"><img alt="GPL-3.0 license" src="https://img.shields.io/github/license/Driver066/stemma"></a>
</p>

<p align="center">
  <a href="#download">Download</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#themes">Themes</a> ·
  <a href="#made-for-your-subject">By subject</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

**Why do two balls land in the same spot but at different times?** Launch them from level ground at 8 m/s, one at 30° and the other at 60°. Record both flights in a note and compare the results.

![The projectile report beside a live experiment with two recorded launches](docs/images/en/overview.png)

Both travel **5.650 m**. The steeper shot stays aloft for **1.412 s**, compared with **0.815 s** for the lower one. [Try the experiment](docs/en/physics.md#same-range-different-times) or [check the numbers in Python](docs/en/programming.md#run-code-next-to-your-notes).

Stemma is a free, open-source desktop editor. Your notes, code and notebooks live in ordinary folders on your computer. Open an existing Obsidian vault or start with an empty folder. You can write locally without a Stemma account.

## Highlights

Search more than 600 formulas, theorems and definitions. For a formula like [projectile range](docs/en/physics.md#the-formula-library), fill in the known values and insert the calculation into your note. Or explore the same ideas in one of [19 virtual experiments](manual/en/26-labs.md).

| [Check a derivation](docs/en/math.md#checking-a-derivation) | [Balance a reaction](docs/en/chemistry.md#reactions-and-formulas) |
| --- | --- |
| ![A marked step, its counterexample and a correction](docs/images/en/checking.gif) | ![Balancing a chemical equation in a note](docs/images/en/balance.gif) |
| See where a calculation fails or the units disagree. Can you replace √(x²) with x? Try a negative value first. | Type a reaction with mhchem, check the atom counts and apply the balanced coefficients. Draw the mechanism alongside it. |

- **Run an experiment.** Vary one control at a time, record each trial and restore an earlier setup. Turn simulated readings into a Markdown table, compare units and calculate the mean and standard uncertainty. [Try a titration](docs/en/chemistry.md#one-drop-apart).
- **Test a solution.** Run Python, Java, C or C++ beside a note. Compare sample outputs for Python, Java, C and C++, or open a Jupyter notebook and see which outputs may be out of date. [Check assignment samples](docs/en/programming.md#check-assignment-samples).
- **Write from sources.** Recognize text and math in a PDF selection, clip a web page with its source, rearrange paragraphs and restore a single change from file history. [Work through a draft](docs/en/writing.md#writing).
- **Hand it in.** Start each problem on a new PDF page and get a page list for Gradescope. Export a Word document with editable equations or keep the LaTeX source. [Compare export options](docs/en/writing.md#handing-in-your-work).

## Themes

| Tracing Paper · light | Blueprint · dark |
| --- | --- |
| ![The report on Tracing Paper with a scale in the margin](docs/images/en/theme-blueprint-light.png) | ![The same report in Blueprint with a dark blue background](docs/images/en/theme-blueprint-dark.png) |

Open the palette in the title bar. Hover or use the arrow keys to preview a theme on your own note. Press **Enter** to apply it or **Esc** to cancel. Pick a different theme for each look in **Settings > Appearance**.

[See all 11 themes in light and dark](docs/en/writing.md#theme-gallery) · [Preview the palette](docs/images/en/palette.png)

## Made for your subject

| Illustrated guide | What to try |
| --- | --- |
| [Math](docs/en/math.md) | Find a missing condition, explore limits with a secant, fit data or intersect 3D surfaces. Go further with SymPy, from matrices to Galois groups. |
| [Physics](docs/en/physics.md) | Fill in a formula, check units, compare trajectories and derive equations of motion from a Lagrangian. |
| [Chemistry](docs/en/chemistry.md) | Compare elements, build a molecule from SMILES, inspect it in 3D and judge a titration by color. |
| [Programming](docs/en/programming.md) | Rerun failed cases, time notebook cells, find your own functions and look up APIs offline. |
| [Writing and the workspace](docs/en/writing.md) | Sketch in a shared scratchpad, plan coursework with tasks and timers, annotate PDFs and prepare a submission. |

## Download

Choose a file from the [latest release](https://github.com/Driver066/stemma/releases/latest).

| System | File |
| --- | --- |
| macOS (Apple silicon) | `Stemma-<version>-arm64.dmg` |
| Windows | `Stemma.Setup.<version>.exe` |
| Linux x64 | `Stemma-<version>-x86_64.AppImage` |
| Linux x64<br>Debian, Ubuntu | `stemma_<version>_amd64.deb` |

<details>
<summary>Installation and first launch</summary>

Stemma builds are currently unsigned. Verify that your download came from the release page above before opening it.

- **macOS** — Drag Stemma to Applications and open it. If macOS cannot verify it, go to **System Settings > Privacy & Security**, find Stemma and click **Open Anyway**.
- **Windows** — If SmartScreen appears, click **More info** and then **Run anyway**.
- **AppImage** — Run `chmod +x Stemma-*.AppImage` and open the file. If FUSE 2 is missing, install `libfuse2t64` on Ubuntu 24.04 or `libfuse2` on Ubuntu 22.04 and Debian 12.
- **Debian package** — Run `sudo apt install ./stemma_<version>_amd64.deb` with the downloaded filename. Use the same command to install an update.

Linux requires glibc 2.35 or later, available on Ubuntu 22.04, Debian 12 and Fedora 36 or newer.

</details>

## Getting started

Writing notes, plotting, running virtual experiments and exporting a PDF work out of the box.

1. Choose **File > Open Sandbox**. Start with one of the 12 step-by-step projects in **00 Worked examples** or repeat the launch above in **C Chemistry and labs > 33 Motion, fields and waves**, exercise 1. To keep the files, choose **File > Save a Copy of the Sandbox…** before leaving. Stemma clears the practice files and their history when you leave but remembers your progress.
2. Pick a topic from the six groups (A–F) on the [learning path](manual/en/23-exercises.md), or use **File > Open Folder…** to work on your own files. Press **F1** to search the [manual](manual/en/01-getting-started.md).
3. For code, symbolic math or TeX, start with **Help > Check Environment**. Check formula recognition separately under **Settings > Math**.

<details>
<summary>Optional tools by task</summary>

| Task | What to install |
| --- | --- |
| [Run a program](manual/en/11-running-code.md) | Python 3 for Python, a JDK with `javac` and `java` for Java, or a compiler for C and C++. Add clangd for C and C++ completion. Select tools in Settings > Run. |
| [Symbolic math](manual/en/09-symbolic.md) | Run `python -m pip install sympy` in the selected Python environment. Basic numerical checks work without it. |
| [Notebooks](manual/en/12-notebooks.md) | Python uses `python -m pip install ipykernel jupyter_client`. Java uses the built-in JShell kernel with JDK 17+. For C and C++, install xeus-cpp and select its environment. The interactive C/C++ terminal also uses jupyter-console. |
| [Recognize text and math](manual/en/03-math.md#recognizing-text-and-math-in-pictures) | For printed English and Chinese, install `rapidocr_onnxruntime` in the Python environment used for recognition. It includes the models and works offline. For text with formulas, use Pix2Text. TexTeller and pix2tex can also read individual formulas. Math models may download weights on first use. |
| [Build LaTeX](manual/en/14-latex.md) | Install [Tectonic](https://tectonic-typesetting.github.io) or a TeX distribution with latexmk, such as MacTeX, MiKTeX or TeX Live. |

If your Linux distribution manages the system Python, create a virtual environment with `python3 -m venv .venv`, select it in **Settings > Run** and install packages there. Conda environments also work.

</details>

## Status

See the [changelog](CHANGELOG.md) for updates. To report a problem or suggest a feature, [open an issue](https://github.com/Driver066/stemma/issues).

## Contributing

Stemma is built with Electron, React, CodeMirror 6 and KaTeX. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to run it from source, test it and package it.

## License

Copyright © 2026 Xiaocheng Zhu.

Stemma is free software: you can redistribute it and/or modify it under the terms of the [GNU General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version (GPL-3.0-or-later). It comes with no warranty; see the license for details.

The optional Beta fonts [Stemma Rill and Stemma Mono](src/renderer/public/stemma-fonts/LICENSE.txt) are licensed separately for **noncommercial use only (NC)**. The GPL continues to govern the application.

Versions up to and including 0.10.0 were released under the MIT License, and those releases keep it. Work adapted from other projects is listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
