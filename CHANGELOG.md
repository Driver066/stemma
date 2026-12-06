# Changelog

[中文](CHANGELOG.zh-CN.md)

All of these versions were made in December 2026. 0.1.0, 0.5.0, 0.6.0, 0.6.1, 0.6.2 and 0.7.0 were published as releases; 0.2, 0.3 and 0.4 were stages of work on main, and what they added is in 0.5.0.

## 0.7.0: Chemistry, upper-level physics and math

### Chemistry

- **Formulas and equations:** `\ce{}` and `\pu{}` (mhchem) are typeset everywhere math is: the editor, previews, notebooks and PDF; LaTeX export adds the package. `cee` and `pu` snippets type them, and the format bar and the language menus have a Chemistry group (arrows, equilibrium, conditions over the arrow, charges, hydrates, states, precipitates, bonds).
- **Balance check:** a reaction that does not keep its atoms or its charge is marked, with the count of each element on each side and a Balance action that fixes the coefficients.
- **Molar masses and the periodic table:** resting the mouse on a formula shows its molar mass and each element's share. The Chemistry sidebar has a periodic table with what is known of each element, a search by name, number, symbol or formula, and Insert Atomic Weight; Open the Full Table shows a large one in a tab.
- **Structure editor:** `.ket`, `.mol`, `.rxn`, `.sdf`, `.cdxml` and `.cdx` files open in Ketcher beside the note and are saved in their own format as you draw, so ChemDraw files stay ChemDraw files. Draw a Structure… in the format bar makes a new one where the cursor is.
- **Structures in notes:** `![[aspirin.mol]]` and ` ```smiles ` blocks (one SMILES per line, with a name, reactions with `>>`) are drawn in the note, in previews, tables and PDF export, with Edit and 3D buttons. A 3D view turns the molecule with its hydrogens. A drawing copied from ChemDraw can be pasted into a note.
- **Lone pairs, charges and mechanism arrows:** a strip in the structure editor shows each atom's lone pairs, counted from its electrons, and adds lone pairs, single electrons, ⊕ ⊖, δ+ δ− and curved arrows (full or fishhook) from a lone pair, a bond or an atom to an atom or a bond. They move with the atoms, are saved in `.ket` and `.cdxml` files and drawn in the note's picture.
- **Orbitals:** the same strip draws s, p and sp³ orbitals on an atom, for pictures of bonding. Drag the end of a lobe to turn it.
- **ChemDraw both ways:** in a `.cdxml` file, ChemDraw's own lone pairs, electrons, charges, δ captions, curved arrows and orbitals open here, and what is drawn here is written as ChemDraw's own symbols, so ChemDraw shows it. A saved file sits on ChemDraw's page. A `.cdx` file with ChemDraw's marks offers a `.cdxml` copy to edit.
- **ChemDraw's hotkeys:** rest the pointer on an atom or a bond and press a key from ChemDraw's Hotkeys sheet: `o`, `n`, `b`, `l` and the rest write a label; `m`, `y`, `Q`, `P` and the rest an abbreviation (Me, Boc, Fmoc, Ph…); `1` grows a bond, `2` a carbonyl, `3` a phenyl, `6` a ring; `+` and `-` change the charge; over a bond, `2` and `3` set its order and `a` fuses a benzene. The pointer's hotspot goes on to what was drawn, so `1 1 2 o` grows a chain, then a carbonyl, then an OH. ⌘Z takes each key back.
- **Significant figures:** a note with `sigfigs: true` (Markdown > Math > Significant Figures in This Note, or the status bar) rounds results as chemistry courses count: products to the fewest figures, sums to the last common decimal place, logarithms such as pH to as many decimals as their argument has figures.
- **Uncertainty and units:** `m = 2.50 \pm 0.02\,\mathrm{g}` carries its uncertainty into results, and results keep the units their symbols were written in (g/L rather than kg/m³).
- **ICE tables:** an ` ```ice ` block solves an equilibrium from the reaction, the starting amounts and the constant: the I, C and E rows, x, the pH and the 5 % rule.
- **Reagent tables:** a ` ```reagents ` block works out molar masses, mmol, masses, volumes, the theoretical yield and the yield.
- **Calibration curves:** a ` ```calibration ` block fits a line to the standards, with the uncertainties of slope and intercept, R², a plot, and the unknowns read off it.
- **TLC plates:** a ` ```tlc ` block draws a plate from each lane's spot distances and the solvent front, gives each spot's Rf, and colours spots of the same Rf alike, so a co-spot shows which is which. Faint spots and streaks are drawn as such.
- **Formula packs** for General Chemistry 1 and 2, Analytical Chemistry and Physical Chemistry, and a chemistry lab template with significant figures on.

### Upper-level physics

- **Step check for mechanics:** derivatives written in the working (`\frac{d}{dt}`, `\frac{\partial L}{\partial \dot\theta}`) are worked out before a step is compared, with dotted names as time derivatives. ħ, unit vectors (Cartesian, polar, cylindrical, spherical), `\sin^{-1}` and units written in words are read too. Run over real homework, it found two real slips and no false ones.
- **Lagrangian mechanics in symbolic math:** Series Expansion, Equations of Motion from L (Lagrange's equations solved for the accelerations) and Hamiltonian from L (the momenta, H and Hamilton's equations).
- **Phase portraits:** in a plot block, lines that give rates (`\dot x = v` and `\dot v = -x`, or one line `\ddot\theta = -\sin\theta`) draw the flow in the phase plane, with a path from each point given.
- **Formula packs:** Theoretical Mechanics, Electrodynamics (checked against Griffiths and Zangwill, 46 entries, SI with Gaussian forms apart), Quantum Mechanics, Mathematical Methods and Lab Data Analysis.

### Upper-level math

- **Your own math commands:** Settings > Math takes `\newcommand`, `\DeclareMathOperator` and the like, as in a LaTeX preamble. They are typeset everywhere, read by the checks and SymPy, and written into exported LaTeX.
- **Theorems and proofs:** formula packs can hold theorems, lemmas and definitions, inserted as `> [!theorem]` callouts; theorem callouts in your notes are listed in the library. Proofs end with ■. New packs: Complex Analysis, Abstract Algebra, and Probability and Statistics. `\operatorname` is read by the step check, and a skipped step says why on hover.
- **Complex analysis:** steps with `i`, conjugates, Log and Arg, or `z \in \mathbb{C}` are checked at complex points; two sides that differ only by a branch get a grey hint instead of a red mark. SymPy works out limits, residues, and Taylor and Laurent series about a point. A plot block draws a complex function by domain coloring, with a grid if asked.
- **Commutative diagrams:** a ` ```tikzcd ` block is drawn in the note and in PDFs, and kept as tikz-cd in LaTeX export.
- **Groups:** Cayley Table writes the table of a group (S_n, A_n, D_2n, Q_8, ℤ/n, U(n), products, groups given by generators). Permutations in cycle notation are checked step by step.
- **Number theory and fields:** Simplify, Expand and Factor work modulo n after `\pmod{n}` or over F_p; Solve on congruences uses the Chinese remainder theorem; gcd, lcm, φ(n) and `\bmod` are worked out. New Minimal Polynomial and Galois Group commands.

### Symbolic math and results

- **Definite integrals:** Edit > Symbolic Math > Definite Integral… asks for the variable and the limits (`\infty` too) and writes the value; when there is no closed form, it gives a number with `\approx`.
- **Written integrals and derivatives** are worked out by Integrate and Differentiate, instead of being wrapped in another integral or derivative. With part of a formula selected, symbolic math works on that part only.
- **Exact results:** Work Out Result gives an exact fraction when the math has only whole numbers and fractions. Ending the formula with `=` asks for the exact value, with `\approx` for a decimal; when only a decimal can be given, the `=` becomes `\approx`.

### Features that work together

- **One rule for earlier values:** Work Out Result, the step check, the unit check, SymPy and plots take the values written earlier in a note the same way. Settings > Math > Checking > Values to use picks this section or the whole file. Values with `\approx`, chains and several values in one formula count.
- **Settings:** a Checking group turns the step check, the unit check and the chemical equation check on and off one by one.
- **Plots** use the note's values (without sliders for them), are drawn inside callouts, quotes and lists, and are exported to LaTeX as pictures or as TikZ. `:=` is exported as `\coloneqq`.
- **Shortcuts:** one table for every shortcut, listed whole in Settings. ⌘B and ⌘I make text bold and italic (the sidebar moves to ⌘\), ⇧⌘F searches in files, and ⌃⌘1–6 open the sidebar panels.
- **Menus and names:** Markdown > Math gathers Work Out Result, Significant Figures, Symbolic Math, Plot Math and the Formula Library. Evaluate Math is now Work Out Result. The Run menu names F5 and F6 for the file in front.

### Other

- **Manual:** Manual in the status bar, Help > Stemma Manual or F1 opens a manual in English and Chinese, a chapter for each part of the app, with search.
- **Context menu:** right-clicking in a note offers what fits the place: open a link, work out or plot math, run a code block, edit a table, and formatting for a selection.
- **Export to LaTeX and Build PDF:** File > Export to LaTeX and Build PDF writes the `.tex` and builds it, opening the PDF beside the note.
- **Web links** in callouts and quotes look like links and open on a click.
- **Fixes:** link boxes, found words and pen strokes in the PDF viewer stay on their place. The PDF export dialog lists every page break mark.
- **README** rewritten for people who use Stemma, with pictures.
- **Sandbox:** new folders for the context menu (18), chemistry (19) and upper-level math (20), and new steps in the step check, plotting and symbolic math folders.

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
