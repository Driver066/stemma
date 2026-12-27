## Read the source colors

Open [[example.tex]] at Projectile motion. Compare `\theta` in the paragraph and in the equation, then find the matching `eq:height` keys in `\label` and `\eqref`. Under Settings > Appearance > LaTeX syntax highlighting, change a swatch and watch the sample update. You can try this without installing LaTeX.

## Building .tex files

Open `example.tex` and press Cmd/Ctrl+Enter to build it. The PDF opens in a split on the right, and each save builds it again, with the PDF kept where it was.

- It builds with latexmk or Tectonic, chosen under Settings > LaTeX. One of them must be installed first (such as MacTeX, TeX Live, or `brew install tectonic`).
- Before building, choose Help > Check Environment… and look for LaTeX. If Stemma cannot read the version, select “Show version check output” to see why. After fixing the problem, press Check Again.
- `% !TeX program = xelatex` at the top of a file chooses the engine, and `% !TeX root = main.tex` the main file.
- The LaTeX menu in the menu bar has the engines, common environments, document templates and documentation.

> [!example] Try it
> 1. Build `example.tex`. Follow the comment to remove the leading `%` on the next line and save. The LaTeX panel lists errors and warnings. The missing `$` may be reported on the following line.
> 2. Put the cursor in a paragraph and press Opt+Cmd+J (Ctrl+Alt+J on Windows and Linux), or the button beside the build button: the PDF marks where that line went.
> 3. Cmd/Ctrl+click somewhere in the PDF to go back to the line it came from (SyncTeX).

## Exporting a note to LaTeX

Open [[Export practice]] and choose File > Export to LaTeX: a `.tex` of the same name is written beside it and opened, ready to build. To do both at once, choose File > Export to LaTeX and Build PDF: the `.tex` is built straight away with the LaTeX on your computer and the PDF opens beside the note; if the build goes wrong, the panel below lists the problems.

- Export profiles are edited under Settings > LaTeX: the class, the preamble, the engine, the command for each level of heading, how display math, code blocks and plots are written (a picture beside the `.tex` or TikZ), and the environment each kind of callout becomes.
- Two come with the app: an English article, and a Chinese one with ctex and XeLaTeX. A note with Chinese text in it switches to the Chinese one when the profile chosen cannot set Chinese.

Exporting again updates an unchanged export. If you edited it, compare changes and save the new export separately to keep the old manuscript and its plots. With unsaved edits, save a new file or cancel to review your work.
