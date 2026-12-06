# Changelog

[中文](CHANGELOG.zh-CN.md)

All of these versions were made in December 2026. 0.1.0, 0.5.0, 0.6.0, 0.6.1 and 0.6.2 were published as releases; 0.2, 0.3 and 0.4 were stages of work on main, and what they added is in 0.5.0.

## 0.6.2: Symbolic math and plots

- **Symbolic math:** Edit > Symbolic Math works math out exactly with SymPy: Simplify (⌥⌘E, also derivatives and integrals written in the math), Expand, Factor, Differentiate, Integrate, Solve (a system, for the unknowns you pick), matrix products, inverses, transposes and determinants, Eigenvalues and Eigenvectors, and Characteristic Polynomial. The answer is written into the note. With SymPy installed, the step check also asks it before marking a step as wrong. It uses the Python of the settings; without SymPy, a notice says how to install it.
- **Plots:** a ` ```plot ` block draws graphs, curves in t or θ, parametric curves, equations in x and y, vector fields and points, written as the note's math is written. Parameters get sliders, and the picture can be dragged and zoomed. Edit > Plot Math (⌥⌘P) adds a block that draws the formula at the cursor. Plots print in PDF export.
- **Editing in link previews:** a click in a link or footnote preview edits that note there, saved like a tab, and a link inside a preview opens another preview on top.
- **Offline documentation in Chinese:** with the interface in Chinese, the Python and cppreference documentation downloads in Chinese where there is a Chinese version. cppreference has Open C++ and Open C.
- **Google sign-in in the built-in browser:** Google's sign-in pages are no longer turned away. If Google still refuses, a bar offers to sign in in the system browser.
- **Sandbox:** new folders 16 (symbolic math) and 17 (plotting).

## 0.6.1: Checking units

- **Units in the working:** give units to symbols in a problem's `> [!given]` callout, as `[m] = \mathrm{kg}` or `[v] = LT^{-1}`, or with a value, as `g = 9.8\,\mathrm{m/s^2}`. Symbols defined from them take their units. A step whose two sides have different units, terms of different units added together, and a unit inside a function or an exponent are marked, like the step check, under the same setting and Ignore action.
- **Sandbox:** a new folder 15 with a guide and a homework sample for the step check and the unit check.
- **Fix:** display math indented under a list item shows inside the item, in live preview and while it is edited.

## 0.6.0: Sandbox, step checking and themes

- **Sandbox:** File > Open Sandbox (also on the welcome screen) opens a temporary folder of samples, one numbered folder per feature, each with a guide and files to try it on, in English or Chinese to match the interface. A Sandbox badge in the title bar has a Leave button. The sandbox is deleted when you leave it, open another folder or quit.
- **Checking the working:** each step of a chain of `=` in a note is checked by putting numbers in for the symbols, using what the section says earlier and what a `> [!given]` callout gives. A wrong step gets a red mark, and one that only holds for positive values an orange one, with actions to ignore it or to add the assumption. `:=` marks a definition. Settings > Formulas can turn it off.
- **Theme:** Settings > Appearance > Theme chooses light, dark or the system's look. It applies at once, also to menus and the built-in browser.
- **Dropping files into the file tree:** files and folders dragged from Finder or another file manager are copied in, onto a folder or into the top of the open folder. A name already taken gets a number, so nothing is replaced.
- **Fix:** line numbers stay beside their lines after the font size or note width changes.

## 0.5.0: Programming

### Notebooks and running code

- Jupyter notebooks (`.ipynb`) open as cells and run in a Jupyter kernel, with Jupyter's keys, rich outputs (tables, pictures, formulas), `input()`, Interrupt and Restart. Files are saved as Jupyter writes them.
- Click the kernel name in a notebook to switch to another installed kernel or to any Python on the computer.
- C programs run like C++ ones, linked to the math library. clangd reads `.c` files as C, and completion in C files and `c` code blocks offers C headers and functions.
- Settings list the Pythons, conda and pyenv environments, virtual environments and compilers found on the computer, with their versions.
- The app finds programs on the PATH of your login shell, also when opened from the Finder, before the copies that come with macOS.

### Code

- A Functions page in the sidebar lists the functions of the file or of the folder, with usage cards.
- Python and C/C++ documentation can be downloaded once and read offline.
- A format bar, and a menu for each language with its common commands.

### Notes and Obsidian

- Footnotes, highlights, comments, tags, HTML, and previews of wiki links on hover.
- Outline, backlinks, more callout kinds, templates, table editing, file history and a word count.
- Pictures from the web, tables and properties in live preview, and file search by type with excluded folders.
- In callouts, code blocks edit as they do outside them, and `---` under a callout title is a rule.
- Typing `】】` with a Chinese input method steps out of a wiki link.

### Formulas, PDF and LaTeX

- The formula calculator works with vectors, explains why a formula cannot be worked out, checks equations, and reads units.
- PDF export lets you choose the paper, margins, text, header and footer.
- PDFs can be marked with a highlighter and a pen, and their web links open in the browser.
- Exported LaTeX works with picture names that have spaces or Chinese in them, and notes with Chinese text switch to a ctex profile.

### Other

- A built-in browser with an ad blocker and Chrome extensions.
- The sidebar can be resized by its edge.
- Fixes: tabs closed from the overflow list leave the list, and the delete button shows on PDF marks.

## 0.4.0: LaTeX

- Build `.tex` files with latexmk or Tectonic, and see the PDF beside the source. It rebuilds on save and marks errors on their lines.
- SyncTeX: jump from a source line to the PDF, and Cmd/Ctrl+click in the PDF to return.
- Export a note to LaTeX by profiles you can edit in the settings, with Article and ctex (XeLaTeX) built in.

## 0.3.0: Formula library

- Formula packs for the courses' subjects, searchable in a sidebar panel (also by pinyin initials), inserted with their symbols as Tab stops.
- Your own formulas, marked in notes with a `> [!formula]` callout.
- Work out formulas with numbers, and check their units.

## 0.2.0: Obsidian compatibility

- Wiki links: shown, followed, completed, and updated when notes are renamed or moved.
- Embedded pictures in notes. Pasted or dropped files are saved to the attachment folder of `.obsidian/app.json`.
- Pictures and PDFs open in tabs of their own; PDFs can be searched.
- Export a note to PDF as it reads.
- Code blocks, formulas and nested callouts work inside callouts, and imported LaTeX Suite snippets behave as in Obsidian.
- Tests on Windows, macOS and Linux in CI, which also builds a Windows installer and a Mac disk image.

## 0.1.0: First version

- Files and panels: open a folder, a file tree, quick open, search across files, and panels side by side.
- Markdown with four editing modes, an inline title, foldable callouts, and a choice of note width.
- Math typeset with KaTeX, with LaTeX Suite style snippets, your own snippets, and import from LaTeX Suite.
- Run Python and C++ files and code blocks, with input and an output panel.
- Terminals in the bottom panel.
- Code completion for Python, C++ and LaTeX, also from libraries through pyright and clangd.
- Settings in English and Simplified Chinese, switchable without a restart, and an app icon in Liquid Glass on macOS 26.
