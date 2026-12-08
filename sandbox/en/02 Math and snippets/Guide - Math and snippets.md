## Typeset math

`$...$` is math in a line and `$$...$$` math on lines of its own; both are typeset in place with KaTeX. With the cursor in a formula you see its source, and the typeset result when the cursor leaves.

- With the cursor in **math in a line**, the typeset result shows above it; in a callout, a formula being edited shows typeset below it.
- The source of a formula is colored by its parts: commands, braces, scripts and numbers, so that unmatched braces stand out.
- Typing `\` in math suggests LaTeX commands; commands such as `\frac` come with their braces and Tab stops. Each one shows typeset beside its name, your own commands from Settings → Math are listed too, and `\lra` finds `\leftrightarrow` by its letters in order.
- Symbols with subscripts that the note already uses are suggested: try the last line of [[Snippet practice]].

Open [[Math samples]] to see formulas of all kinds in live preview, and move the cursor into them to compare with the source.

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

Importing a `data.json` also turns the built-in snippets off, so from then on your own snippets decide what you get. If yours have `([a-zA-Z])vec` commented out, for example, `xvec` gives `x\vec{}`, as it does in Obsidian. For `\vec{x}`, uncomment that line, or turn on Use the snippets that come with Stemma.

The Keyboard shortcuts page of the settings lists the keys for moving between the cells of a matrix, starting a new row and leaving an environment.
