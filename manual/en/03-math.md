# Math and snippets

## Writing math

`$...$` is inline math and `$$...$$` is display math on lines of its own, both typeset by KaTeX.

- In Live Preview, math shows its source while the cursor is in it and the typeset result when the cursor leaves.
- With the cursor in inline math, a typeset preview floats above it; when editing display math in a callout, the preview is below.
- The source of math is colored by its structure: commands, brackets, sub- and superscripts and numbers each have a color, so unmatched brackets stand out.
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
- In matrices and aligned environments: Tab to the next cell, Enter for a new row, Shift+Enter out of the environment.
- With part of the math selected, typing a character such as `/` or `(` wraps the selection.

## Your own snippets

Under Settings > Math you can:

- write snippets of your own, in LaTeX Suite's format, with regular expressions and replacement functions;
- import them from Obsidian LaTeX Suite's `data.json`, with its switches (automatic fractions, automatic big brackets and so on);
- turn off Use the snippets that come with Stemma, to use only your own;
- turn off Use math snippets, to expand none.

Importing a `data.json` also turns the built-in snippets off, so from then on your own snippets decide what you get. If yours have `([a-zA-Z])vec` commented out, for example, `xvec` gives `x\vec{}`, as it does in Obsidian. For `\vec{x}`, uncomment that line, or turn on Use the snippets that come with Stemma.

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
