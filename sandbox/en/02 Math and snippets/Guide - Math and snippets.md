## Typeset math

`$...$` is math in a line and `$$...$$` math on lines of its own; both are typeset in place with KaTeX. With the cursor in a formula you see its source, and the typeset result when the cursor leaves.

- Try pasting `The book costs $5. Find $x$.` in a note. Only `$x$` should be typeset as math. To write a percentage in a formula, try `$25\%$`.
- With the cursor in **math in a line**, the typeset result shows above it; in a callout, a formula being edited shows typeset below it.
- The source of a formula is colored by its parts: commands, braces, scripts and numbers, so that unmatched braces stand out.
- Rainbow brackets: brackets nested inside each other change color with each level, and with the cursor next to a bracket, it and its partner are outlined; a `{` or `}` left alone is red. A half-open interval such as `[0, 1)` is no mistake. Try the part Rainbow brackets at the end of [[Math samples]]; to do without the colors, turn off Rainbow brackets under Settings > Math.
- Typing `\` in math suggests LaTeX commands; commands such as `\frac` come with their braces and Tab stops. Each one shows typeset beside its name, your own commands from Settings → Math are listed too, and `\lra` finds `\leftrightarrow` by its letters in order.
- Symbols with subscripts that the note already uses are suggested: try the last line of [[Snippet practice]].

Open [[Math samples]] to see formulas of all kinds in live preview, and move the cursor into them to compare with the source.

## Numbered equations and references

Display math can be numbered as LaTeX numbers it, and referred to by its number:

- Write `\label{name}` in a display formula and it gets a number, shown at the right, as (1).
- The environments `equation`, `align`, `gather` and `alignat` are numbered without `\label`, a number for each row of `align`; `\notag` leaves a row out and `\tag{★}` gives it a text of its own. Starred environments (`align*` and the like) are not numbered.
- In the text or in math, `\eqref{name}` shows "(1)" and `\ref{name}` shows "1". A click on such a number in the text goes to its formula, and pointing at it with Cmd (Ctrl) held shows the formula in a small box.
- Inside `\eqref{}` the note's labels are suggested, each with its number, and beside the one chosen the formula and its heading. In the text, typing `\eq` gets you there.
- A name no formula has shows a red (??), and the problems panel lists it; a name two formulas share is pointed out too.
- Settings > Math > Number display math can number every display formula instead, or none. Exports to PDF have the numbers and references too; exports to LaTeX keep `\label` and `\eqref`, for LaTeX to number.

> [!example] Try it
> Open [[Numbered equations]]: see which formulas have a number, and move the cursor into them for their source. On the last line, type `\eq`, take `\eqref` and pick `eq:energy` from the labels; then change it to a name that does not exist and see what happens. Hold Cmd (Ctrl) and point at a number in the first line to see its formula.

## Snippets, as in LaTeX Suite

Snippets are abbreviations that expand as you type. Try them in this order in the empty lines of [[Snippet practice]]:

| Where | Type | You get |
| --- | --- | --- |
| Text | `mk` | Math in a line, `$□$`, with the box selected: type to replace it |
| Text, on a line by itself | `dm` | Display math `$$ $$` |
| Math | `sr` / `cb` | `^{2}` / `^{3}` |
| Math | `//` | `\frac{}{}`: Tab goes from the top to the bottom and out |
| Math | `a/` | Makes the `a` before it the top of a fraction: `\frac{a}{}` |
| Math | `@a`, `@b`, `@t` | `\alpha`, `\beta`, `\theta` |
| Math | `xvec`, `xhat`, `xdot` | `\vec{x}`, `\hat{x}`, `\dot{x}` |
| Math | `sq` | `\sqrt{ }` |
| Math | `->`, `=>`, `xx`, `ooo` | `\to`, `\implies`, `\times`, `\infty` |
| Math | `RR`, `NN`, `ZZ` | `\mathbb{R}` and so on |
| Math | `lim`, `dint`, or `par` then Tab | A limit, a definite integral, a partial derivative, with Tab through their blanks |
| Display math | `pmat`, `cases`, `align` | A matrix, cases, an aligned block |

> [!tip] Tab
> - Tab goes to the next blank of a snippet, or out of brackets and math.
> - Shift+Tab goes back to the blank before.
> - In math, typing `/` or `(` over a selection wraps it.

## Snippets of your own

Under Settings > Math you can:

- see every snippet in use;
- write snippets of your own, in LaTeX Suite's format, with replacement functions;
- import them from Obsidian LaTeX Suite's `data.json`, with its switches for fractions, brackets that grow and so on;
- turn the built-in snippets off and use only yours.

The Find and Replace button above the box (or Cmd/Ctrl+F inside it) opens the same find bar as in notes: match case, whole word, regular expressions, replace one at a time or all at once. Drag the box's bottom-right corner to make it taller.

The Keyboard shortcuts page of the settings lists the keys for moving between the cells of a matrix, starting a new row and leaving an environment.
