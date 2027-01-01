# LaTeX

## Source colors

In a `.tex` file, section commands and environment names appear in bold. Inline math and environments such as `equation` and `align` share a palette. Math commands such as `\frac` and `\theta` stand out from variables and numbers. Words in `\text{…}` use the normal text color. The key `eq:height` has the same color in `\label{eq:height}` and `\eqref{eq:height}`.

Preview and change the colors under Settings > Appearance > LaTeX syntax highlighting. The colors apply only to the source. The PDF stays the same.

## Navigate and fold source

Long lines wrap under a single line number. With **Code editor accents** on, place the cursor inside an environment such as `equation`. A guide in the margin marks its extent. Click the arrow beside a section command to fold or expand the whole section. For a multiline environment with a matching `\end{…}`, use the arrow beside `\begin{…}`.

In a wide editor, [code navigation](19-settings.md#color-themes-note-colors-and-fonts) shows nearby line numbers on the right. Hover over one to see its label. Click to jump to the start of the section or environment, or to a bibliography entry in a `.bib` file. Navigation hides in a narrow split. After scrolling past a heading, click its name in the [heading path](02-editing.md#heading-path) at the top to jump back.

## Building .tex files

Open a `.tex` file and press Cmd/Ctrl+Enter or the build button in its tab bar. The PDF opens in a split to the right; after that every save builds it again, and the PDF stays where it was.

- LaTeX must be installed: latexmk (which comes with MacTeX and TeX Live; on Debian or Ubuntu, `sudo apt install texlive-latex-extra texlive-xetex texlive-lang-chinese latexmk`) or Tectonic (`brew install tectonic`). The Chinese example needs `ctexart.cls`, provided by `texlive-lang-chinese` above. Tectonic usually needs an internet connection to download its bundle on the first build. Choose which under Settings > LaTeX. Help > Check Environment… tells you whether it is installed, and how to install it on this computer if not.
- If you see “Could not read the latexmk version”, Stemma located the program but could not verify its version. Select “Show version check output” to see why. If MiKTeX says it cannot find `perl`, follow the Perl step under How to install, restart Stemma and press Check Again.
- `% !TeX program = xelatex` at the top of a file chooses the engine, and `% !TeX root = main.tex` the main file.
- Errors and warnings are marked on their lines, and the LaTeX view of the panel below lists them all.
- The LaTeX menu in the menu bar has engines, common environments, document templates and documentation.
- Turn off Build again on save under Settings > LaTeX if you would rather build by hand.

> [!info] File names
> With pdfLaTeX, `.tex` file names are best kept to English letters and digits. Chinese documents use XeLaTeX and ctex.

## SyncTeX both ways

- From the source to the PDF: with the cursor on a line, press Cmd/Ctrl+Opt/Alt+J, or the button beside the build button, and the place is marked in the PDF.
- From the PDF to the source: hold Cmd/Ctrl and click in the PDF to go to that line of the source.

## Exporting a note to LaTeX

- File > Export to LaTeX writes a `.tex` file of the same name beside the note and opens it, to change and build.
- Export again to update an unchanged export. If it was edited or Stemma cannot verify the last export, choose Compare changes. Save as new file keeps both versions with separate plot pictures, for example Motion-2.tex. Overwrite… asks for confirmation and is unavailable with unsaved edits. A same-name file that was never exported stays untouched.
- File > Export to LaTeX and Build PDF builds it straight away and opens the PDF beside the note; problems are listed in the panel below.
- Both built-in profiles give `==highlighted text==` a pale yellow background. To change the style, define `\hl` in the profile’s preamble.
- Plot blocks use the values the note gives before them, as in the note, and `:=` is written as `\coloneqq` (with the mathtools package), as the editor shows it.

Export profiles are edited under Settings > LaTeX: the document class, the preamble, the engine, the command for each heading level, heading numbers, how display math, code blocks and plots are written (plots as pictures beside the file or as TikZ), and the environment each kind of callout becomes. Stemma comes with an English article profile and a Chinese one with ctex and XeLaTeX; a note with Chinese in it switches to the Chinese profile when the chosen one cannot typeset Chinese.

[Your own math commands](03-math.md#your-own-commands) are written into the preamble, after the profile's, unless the profile already defines them; `amscd` is added when a note has a `CD` diagram, and `tikz-cd` when it has a ```` ```tikzcd ```` block, which is written as `\begin{tikzcd}`.
