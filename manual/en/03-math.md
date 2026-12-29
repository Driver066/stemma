# Math and snippets

## Writing math

`$...$` is inline math and `$$...$$` is display math on lines of its own, both typeset by KaTeX.

- In `The book costs $5. Find $x$.`, the price stays as text and `$x$` is a formula. To make a literal dollar sign unambiguous, write `\$5`. In a formula, write `$25\%$` for 25 percent.
- In Live Preview, math shows its source while the cursor is in it and the typeset result when the cursor leaves.
- With the cursor in inline math, a typeset preview floats above it; when editing display math in a callout, the preview is below.
- The source of math is colored by its structure: commands, brackets, sub- and superscripts and numbers each have a color, so unmatched brackets stand out.
- Rainbow brackets: brackets nested inside each other take a color for each level, so each pair of `{}` in `\frac{a}{\sqrt{b^{2}}}` has a color of its own. A `{` or `}` without its partner is red. With the cursor next to a bracket, it and its partner are outlined.
  - Round and square brackets pair with each other, so a half-open interval such as `[0, 1)` is no mistake; `\{ \}`, `\langle \rangle`, `\lvert \rvert`, `\lfloor \rfloor` and the like pair by name.
  - A bracket with one side only, as in `\left\{ … \right.`, is not shown red.
  - To do without the colors, turn off Rainbow brackets under Settings > Math > Typing math; a brace left alone is still red.
- Typing `\` in math offers LaTeX commands; commands such as `\frac` come with their braces and Tab stops.
  - Each command is shown typeset beside its name, as `\omega` with ω and `\frac` with a fraction.
  - Your own commands from Settings → Math are in the list too, marked *your command*.
  - Letters in order find a command without typing all of it: `\lra` finds `\leftrightarrow`.
  - Symbols with subscripts that the note already uses are offered, marked *in this note*: after `v_` the list has `v_{0}` and `v_{max}`, and after `\om` it has `\omega_{n}`.
- Display math indented under a list item is shown indented with the item.

## Snippets

Snippets are abbreviations that expand as you type, as in Obsidian's LaTeX Suite plugin. Some common ones:

| Where | Type | Get |
| --- | --- | --- |
| Text | `mk` | Inline math `$□$`, with the box selected: type to replace it |
| Text, on a line of its own | `dm` | Display math |
| Math | `sr` / `cb` | `^{2}` / `^{3}` |
| Math | `//` | `\frac{}{}`; Tab goes from the numerator to the denominator |
| Math | `a/` | The `a` before it as the numerator: `\frac{a}{}` |
| Math | `@a`, `@b`, `@t` | `\alpha`, `\beta`, `\theta` |
| Math | `xvec`, `xhat`, `xdot` | `\vec{x}`, `\hat{x}`, `\dot{x}` |
| Math | `sq` | `\sqrt{}` |
| Math | `->`, `=>`, `xx`, `ooo` | `\to`, `\implies`, `\times`, `\infty` |
| Math | `RR`, `NN`, `ZZ` | `\mathbb{R}` and so on |
| Display math | `pmat`, `cases`, `align` | Matrices, cases, aligned equations |

Every snippet is in the list under Settings > Math, which you can search.

## Tab stops

- Tab: on to the next blank of a snippet, or out of the brackets and the math.
- Shift+Tab: back to the blank before.
- When the next blank is outside some brackets, Tab leaves the brackets one at a time before going there.
- While you write an environment's name after `beg`, there is a cursor in both `\begin{}` and `\end{}`; Tab or Enter then goes into the environment, and moving away with the arrows, End or the mouse leaves one cursor too.
- In matrices and aligned environments (`align`, `cases`, `array` and the like): Tab first leaves the bracket the cursor is in (`\left( … \right)` too), or goes into an empty `{}` still ahead in the cell; only when there is neither does it start the next cell with `&`. Enter for a new row, Shift+Enter out of the environment. `gather` has no cells, so there Tab leaves brackets and the formula as it does elsewhere.
- With part of the math selected, typing a character such as `/` or `(` wraps the selection.

## Your own snippets

Under Settings > Math you can:

- write snippets of your own, in LaTeX Suite's format, with regular expressions and replacement functions;
- import them from Obsidian LaTeX Suite's `data.json`, with its switches (automatic fractions, automatic big brackets and so on);
- turn off Use the snippets that come with Stemma, to use only your own;
- turn off Use math snippets, to expand none.

While editing your snippets, click Find and Replace above the box (or press Cmd/Ctrl+F inside it) for the same find bar as in notes: match case, whole word, regular expressions, replace one at a time or all at once. Replacements apply once you save. Drag the box's bottom-right corner to make it taller.

## Numbered equations and references

Display math is numbered as LaTeX numbers it, with the number at the right of the formula:

| Written | Gives |
| --- | --- |
| `\label{eq:newton}` in a display formula | A number for the formula, as (1) |
| The environments `equation`, `align`, `gather`, `alignat` | Numbered without `\label`; `align` and the like number each row |
| `\notag` or `\nonumber` at the end of a row | No number for that row |
| `\tag{★}` | A text of its own for the number, which takes no number |
| Starred environments, as `align*` | No numbers |
| `\eqref{eq:newton}` in the text or in math | "(1)" |
| `\ref{eq:newton}` | "1" |

- Formulas are numbered in the order of the note, and numbered again as formulas come and go.
- In Live Preview, a click on a number in the text goes to its formula. A name no formula has shows a red (??); a name two formulas share refers to the first. The [problems panel](08-checking.md#the-problems-panel) lists both.
- Pointing at a number in the text, with Cmd (Ctrl on Windows and Linux) held, shows its formula in a small box, with the heading it is under, as a [link's preview](05-links.md) does; the Preview links setting decides whether Cmd is needed. A click on the box's title goes to the formula.
- Inside `\eqref{}` or `\ref{}`, in the text or in math, the note's labels are suggested in the order of the note, each with the number it will show (a `\tag` of the formula's own too), and beside the one chosen, the formula and the headings it is under. Typing narrows them: any part of the label (`wo` finds `eq:work`), or the number. In the text, `\eq` suggests `\eqref` itself, which goes straight on to the labels.
- Settings > Math > Number display math: As in LaTeX (the table above, at first); All, for every display formula (but rows with `\notag`, starred environments and commutative diagrams); or None, not even `align`.
- [Exports to PDF](15-pdf.md#exporting-a-note-to-pdf) have the numbers and references as the editor shows them. [Exports to LaTeX](14-latex.md#exporting-a-note-to-latex) keep `\label`, `\eqref` and `\ref`, and put a display formula with a `\label` in an `equation` environment, for LaTeX to number.

## Definitions in math

`:=` means a definition. It shows as ≔, also in exported PDF and LaTeX, and [Checking working](08-checking.md) reads it.

## Your own commands

Write the commands you use in every course once, under Your Own Math Commands in Settings > Math, as you would in a LaTeX preamble:

```
\newcommand{\R}{\mathbb{R}}
\newcommand{\abs}[1]{\left\lvert #1 \right\rvert}
\DeclareMathOperator{\Hom}{Hom}
\DeclareMathOperator*{\argmax}{arg\,max}
```

Then `$\abs{z}$` and `$\Hom(V, W)$` typeset in every note. `\newcommand`, `\renewcommand`, `\providecommand`, `\def` and `\DeclareMathOperator` (with `*` for limits below) are read, with up to nine arguments; a line that cannot be read is shown in red under the box. [Checking working](08-checking.md), [Symbolic math](09-symbolic.md) and the calculator see what the commands stand for, and [an export to LaTeX](14-latex.md#exporting-a-note-to-latex) writes them in its preamble.

Of `\operatorname{…}`, Stemma knows Re, Im, Arg, arg, Log, ln, exp and sgn when it works math out; a name it does not know stands for an unknown function, so that the same thing written on both sides of a step still checks.

## Commutative diagrams

A ```` ```tikzcd ```` block is a commutative diagram, written as for the tikz-cd package and drawn in place:

````
```tikzcd
A \arrow[r, "f"] \arrow[d, "g"'] & B \arrow[d, "h"] \\
C \arrow[r, "k"'] & D
```
````

Cells are split by `&` and rows by `\\`. `\arrow[r]` (or `\ar[r]`, `\rar`) points by letters: `r`, `l`, `u`, `d`, and `dr` and the like for diagonals. Labels are in quotes; `'` puts one on the other side, and `description` on the arrow. Arrows can be `hook`, `two heads`, `tail`, `mapsto`, `dashed`, `dotted`, `equal`, `Rightarrow`, `bend left` or `bend right` (with `=30` for an angle), and `shift left` or `shift right`; `phantom` draws no arrow and only its label, as for a pullback corner. `row sep` and `column sep` space it out. Clicking the diagram opens its source; while it is edited the drawing shows below, with anything it cannot read listed in red. It is printed and exported to PDF as drawn, and to LaTeX as `\begin{tikzcd}`.

## Recognizing text and math in pictures

Choose a mode in the recognizer. Switching modes reads the same picture again, so you only need to capture it once.

- **Math only** (default) reads one formula as LaTeX. Keep surrounding text outside the box.
- **Text and math** reads a paragraph as Markdown. Include the words around the formulas. Check the reading order and the boundaries of inline `$…$` and display `$$…$$` math, especially on pages with several columns.
- **Text only** reads printed Chinese and English with RapidOCR. Install `rapidocr_onnxruntime` in the recognition Python with `python -m pip install rapidocr_onnxruntime`. The package includes the models and works offline without PyTorch or a math model. Check digits, spacing and units. Copy gives plain text. In Markdown notes, Insert escapes backslashes and dollar signs to keep prices literal.

For a multi-line Text only result, **Join wrapped lines** changes the preview, clipboard and inserted text. The editor keeps every line and correction. Blank lines separate paragraphs. Uncheck the option for poetry, addresses or a list with no markers.

All three modes work with every picture source.

- Screenshot: Cmd/Ctrl+Opt/Alt+O (Edit > Recognize Text and Math in a Picture > From a Screenshot…), then draw a box round a formula or paragraph on screen.
- Clipboard: Edit > Recognize Text and Math in a Picture > From the Picture on the Clipboard, or Cmd/Ctrl+V in the recognizer.
- Picture file: "Picture file…" in the recognizer, or drag a picture in from the file tree or the Finder.
- To read part of a picture in a note, right-click a local PNG or JPEG, choose [Edit Image…](05-links.md#editing-a-picture), draw a box and click **Recognize math in selection**. This uses **Math only** for this selection without changing your default mode. Only the selection, with any turns and scan effect applied, goes to the recognizer. Review the result before inserting it. No attachment is created and the image link stays the same.
- PDF: "Read selection" in the toolbar, then drag a box on the page; see [PDF](15-pdf.md#reading-pdfs).
- In the built-in browser, right-click a picture and choose Recognize Text and Math in Image.

Edit the result and check the preview. Insert (Cmd/Ctrl+Enter) puts it at the cursor in the current note or `.tex` file. In a note, a single formula goes in as display math on an empty line or inline within a sentence. Text and math goes in as written, with no extra dollar signs. Copy works even without an open note.

Under Settings > Math > Recognizing text and math in pictures, click Check to see which models your Python has. You can change Default recognition model and Default recognition mode after installation. The model setting applies to Math only and Text and math. Automatic prefers TexTeller for formulas alone and Pix2Text for text and math.

Text and math works best on a single column. Install Pix2Text in the same Python to locate formulas and read the surrounding words. Your chosen model reads each formula, and Stemma puts the pieces back in order as Markdown. To use TexTeller or pix2tex for the formulas, install it alongside Pix2Text and select it explicitly. TexTeller alone can still use its own paragraph reader. Stemma also uses Tesseract for English text when the command and English data are available.

If segmentation fails, Stemma tries padding and paragraph recognition. Automatic may also try another installed model. Check punctuation, short variables and formula boundaries before inserting.

Recognition runs on your own computer. Pictures stay on your computer. The model runs in the Python of Settings > Run, or in one of its own set under Settings > Math > Recognizing text and math in pictures (such as the Python of a virtual environment), where you also choose the model:

| Model | Install | Notes |
| --- | --- | --- |
| TexTeller | `pip install texteller` | Larger, requires Python 3.10 or newer |
| Pix2Text | `pip install pix2text` | Recommended for text and math |
| pix2tex | `pip install pix2tex` | The original LaTeX-OCR, small |

For formulas alone, Automatic uses the first model installed in the order above. With none installed, the recognizer lists the commands to install one, to copy or to run at once in a terminal; they bring PyTorch, which is large. Once installed, the first picture downloads the model's files (a few hundred MB), and after that it works offline. Check tells you which ones that Python has.

If Pix2Text reports a missing `resolve_model_key`, check RapidOCR in that Python. For CnOCR 2.3.3 and CnSTD 1.2.8, run `python -m pip install rapidocr==3.9.1` in the dedicated OCR environment and restart Stemma.
