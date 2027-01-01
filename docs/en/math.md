# Stemma for math students

[简体中文](../zh-CN/math.md) · [Back to the README](../../README.md)

Work through a derivation, test a missing assumption and plot the result in the same note. The examples below go from typing a fraction to exploring a surface intersection or a Galois group.

- [Typing math](#typing-math)
- [Numbered equations, theorems and proofs](#numbered-equations-theorems-and-proofs)
- [Checking a derivation](#checking-a-derivation)
- [Results in one key](#results-in-one-key)
- [Symbolic math](#symbolic-math)
- [Linear algebra](#linear-algebra)
- [Complex analysis](#complex-analysis)
- [Abstract algebra](#abstract-algebra)
- [Plots](#plots)
- [Experiments, data and surfaces](#experiments-data-and-surfaces)
- [The formula and theorem library](#the-formula-and-theorem-library)
- [Handing it in](#handing-it-in)

For units, constants and mechanics, see the [physics guide](physics.md). For layout and submission, see [Writing and the workspace](writing.md).

## Typing math

![Typing mk, K = 1/2, m v sr turns into the typeset formula K = ½mv²](../images/en/snippets.gif)

- Math between `$…$` and `$$…$$` is typeset in place. Its source comes back when the cursor reaches it, with a live preview above while you edit.
- **Snippets** in the style of Obsidian's LaTeX Suite: `mk` starts a formula, `dm` a display formula, `1/` becomes a fraction, `sr` a square, `@a` α, and Tab moves on to the next place to fill. Bring your own snippets from LaTeX Suite's `data.json`, or write new ones in the settings.
- **Tab in `align` and matrices** first leaves the bracket you are in or goes into an empty `{}`, and only then writes `&`, so a row can be typed without reaching for the mouse.
- LaTeX commands are suggested as you type, typeset in the list, and the source is colored by its parts so you can see which brace closes what.
- **Your own commands**, written once in the settings as in a preamble: `\newcommand{\R}{\mathbb{R}}`, `\newcommand{\abs}[1]{\left\lvert #1 \right\rvert}`, `\DeclareMathOperator{\Hom}{Hom}`. They work in every note, the checks and SymPy understand them, and LaTeX export writes them into the preamble.
- `:=` shows as ≔ and marks a definition.

## Numbered equations, theorems and proofs

![Display math numbered as in LaTeX, with references to it in the text](../images/en/equations.png)

- Display math is **numbered as LaTeX numbers it**: each row of `equation`, `align`, `gather` and `alignat`, and any formula with a `\label`. `\notag`, `\tag{★}` and starred environments work as in LaTeX, and a setting numbers every formula or none.
- `\eqref{eq:name}` shows "(3)" and `\ref{eq:name}` shows "3", in the text or in math; a click goes to the formula. An unknown name shows a red **(??)**, and the Problems panel lists it with labels used twice.
- **Callouts for mathematics:** `> [!theorem]`, `lemma`, `proposition`, `corollary`, `definition`, `proof`, `remark`, `exercise`, `problem` and `solution`, each with its own color. A proof ends with ∎ on its own.
- Theorems and definitions you write in callouts join your personal library, searchable next to the built-in one.
- A `` ```tikzcd `` block draws a **commutative diagram** in place, written as for the tikz-cd package, with labels, hooks, two heads, dashes and bends. It exports to LaTeX as tikz-cd.

## Checking a derivation

![A step of a derivation marked wrong, with values at which its two sides differ; fixing sin θ to sin 2θ takes the mark away](../images/en/checking.gif)

Try `$y = \sqrt{x^2} = x$` for real x. The last step gets an orange mark. Set x to −2 and the two sides give 2 and −2. The step holds for $x \ge 0$. Without that condition, write $|x|$. **Assume positive** adds the stronger condition $x > 0$, so use it only when the problem gives you that condition.

- In a symbolic chain such as `a = b = c`, the first equality states the claim. Stemma tests subsequent steps it can read with sample values and earlier definitions. For plain arithmetic it also checks the first equality, so `7 + 5 = 13` gets a mark.
- Hover over a mark for a counterexample or a missing condition. With SymPy installed, Stemma also tries an exact check before reporting an inequality. Sampling cannot prove an identity, and unsupported expressions may pass without a mark.
- Derivatives in a step (`\frac{d}{dx}`, partial derivatives, dots for time) are worked out before it is checked.
- **Complex numbers** are checked at complex points, with Log, Arg and √ held to their principal values; where `\log` or a power differs only by a choice of branch, you get a gray hint instead of a mark. A Given can choose another branch, as `0 < \arg z \le 2\pi`.
- **Permutations** in cycle notation, as $(1\,2\,3)(1\,2) = (1\,3)$, are checked as permutations, with sgn, ord and inverses worked out.
- A value solved for after `\implies` is put back into the equation before it, so $x^2 = 4 \implies x = 3$ is marked.
- Put givens in a `> [!given]` callout to keep them separate from the steps being checked. See [what gets checked](../../manual/en/08-checking.md).

![The Variables and Assumptions panel beside a note, listing the values, functions, matrices and conditions the math at the cursor can use](../images/en/variables.png)

The **Variables and Assumptions** panel follows the cursor and lists what the math there can use: values, functions, named matrices, conditions such as $n \in \mathbb{Z}$, equations to solve, solutions with ±, and checks of inequalities with ✓ or ✗. It reads them by the same rules as the step check and SymPy, so what it shows is what they take.

## Results in one key

Put the cursor after an `=` and press **Work Out Result** (⇧⌘E, or Ctrl+Shift+E). Numbers are worked out at once; what numbers cannot do goes to SymPy, and the answer is written after the equals sign.

| You write | You get |
| --- | --- |
| `\lim_{x\to0}\frac{\sin x}{x} =` | $1$ |
| `\sum_{k=1}^{\infty} \frac{1}{k^2} =` | $\frac{\pi^2}{6}$ |
| `\sum_{k=1}^{n} k =` | $\frac{n(n+1)}{2}$ |
| `(x+1)^2 - x^2 =` | $2x + 1$ |
| `x^2 - 5x + 6 = 0` | $\Rightarrow x = 2$ or $x = 3$ |
| after `f(x) = x^2 + 1`: `f'(2) =` | $4$ |
| `\arctan 1 =` | $\frac{\pi}{4}$ (end with `\approx` for a decimal) |
| `\binom{5}{2} =`, `\gcd(12,18) =` | $10$, $6$ |
| `(1+2i)(3-i) =` | $5 + 5i$ |

Exact numbers give exact answers; decimals give decimals. Values and functions defined earlier in the section are put in, and the status bar names any symbol that has no value.

## Symbolic math

![Eigenvalues and eigenvectors of a matrix, its inverse, an integral and a Taylor series, each written after its formula](../images/en/symbolic.png)

Use **Symbolic Math** from Edit, Markdown > Math or the formula's context menu. It uses SymPy in the selected Python environment.

Try **Analyze Rational Function** on `\frac{x^2-1}{x-1}`. Cancelling the common factor gives $x+1$ with $x\ne 1$. Analyzing the original expression shows the hole at $(1,2)$ and the missing value 2 in the range. [See the domain rules](../../manual/en/09-symbolic.md#analyze-a-rational-function).

- Simplify, expand and factor; differentiate and integrate by a variable you choose, definite integrals with their bounds, and $+C$ on indefinite ones.
- Limits, one-sided too, and **Taylor or Laurent series** about any point, `\infty` included.
- **Solve** systems of equations for the unknowns you pick.
- Number theory: `3^{-1} \bmod 7`, `2^{1000000} \bmod 13` without the huge power, gcd, lcm and φ(n), and systems of congruences by the Chinese remainder theorem.

## Linear algebra

- Matrices written with `pmatrix` or `bmatrix` are worked out as written: products, sums, powers, $A^{-1}$, $A^T$, $A^\dagger$, $\det$, trace and rank. A matrix named earlier, as `A = \begin{pmatrix}…\end{pmatrix}`, can be used by name in later math: `A^T B =`, `\det A =`.
- **Symbolic Math > Matrix**: inverse, transpose, determinant, rank, trace, reduced row echelon form, kernel and image (as spans with whole-number vectors where possible), eigenvalues and eigenvectors, the characteristic polynomial, diagonalization $A = PDP^{-1}$ (the Jordan form when it cannot be diagonalized), and the matrix exponential $e^{tA}$ for systems of differential equations.
- Tab inside a matrix moves from cell to cell, leaving brackets first.

## Complex analysis

![A complex analysis note with a residue, a Laurent series and the domain coloring of a Möbius map, beside group theory notes with a commutative diagram and the Cayley table of S3](../images/en/upper-math.png)

- **Residues**: `\operatorname{Res}_{z = i} \frac{1}{z^2 + 1}` simplifies to $-\frac{i}{2}$.
- **Laurent series** about a point, in powers of $z - a$.
- **Plots of complex functions** by domain coloring (`w = \frac{z-1}{z+1}` in a plot block), or as the picture of a grid (`w = z^2, \quad \text{grid}`).
- Step checks at complex points with principal values and branch hints, as above.
- A formula pack of 35 entries: Cauchy–Riemann, Cauchy's integral formula, the residue theorem, Rouché, Liouville, Möbius maps and more.

## Abstract algebra

- **Cayley tables** for $S_n$, $A_n$, $D_{2n}$ (as in Dummit and Foote), $Q_8$, $V_4$, $\mathbb{Z}/n$, $(\mathbb{Z}/n)^\times$, products, and groups generated by cycles, up to 24 elements. No SymPy needed.
- Permutations checked as permutations in your working.
- Arithmetic modulo $n$ and modulo a polynomial; `2^{100} \pmod{13}` becomes $2^{100} \equiv 3 \pmod{13}$.
- **Factoring over finite fields**: `x^4 + 1 \in \mathbb{F}_3[x]`.
- **Minimal polynomials** of algebraic numbers such as $\sqrt 2 + \sqrt 3$ over $\mathbb{Q}$, and **Galois groups** of polynomials up to degree 6.
- Commutative diagrams with `` ```tikzcd ``.

## Plots

![A point dragged along a sine curve: the dashed tangent and the shaded area under the curve follow it](../images/en/plotting.gif)

A `` ```plot `` block draws what you write in it, as you would write it in math, one thing a line:

![A feasible region with a family of parabolas and a purple line, beside sin x and cos x with their intersection labelled exactly as (π/4, √2/2)](../images/en/plot-features.png)

- Graphs, functions by cases, parametric and polar curves, implicit equations such as $x^2 + y^2 = 4$, vector fields, phase portraits, points and complex functions.
- **Regions** from inequalities, as in linear programming, with dashed edges where they are strict; **families** with `c \in \{1, 2, 3\}`; derivatives $f'(x)$ and tangents; **areas** with `\int_a^b f(x)\,dx`, shaded with their value.
- **Sliders** for parameters, **draggable points**, and the values you settle on written back into the note.
- Move the pointer along a curve to read its points, zeros, extrema and intersections, which SymPy gives exactly, as $(\frac{\pi}{4}, \frac{\sqrt 2}{2})$. Click to keep a point, + to write it into the block.
- **Plot Math** (⌥⌘P, or Ctrl+Alt+P) makes a plot block from the formula at the cursor.
- Export a plot in a PDF, include it in LaTeX as an image or TikZ, or copy Wolfram Language code. **File > Export to Mathematica Notebook** writes a `.nb` with headings, text and input cells. [Mathematica export](../../manual/en/10-plotting.md#mathematica).

## Experiments, data and surfaces

Choose **Markdown > Virtual Lab** to insert an experiment in a note. Try **Secants and limits** and press **h ÷ 10**. Compare the slopes from either side of the base point. Do they approach the same value? Record two steps and restore either one to inspect it again.

Three more [math experiments](../../manual/en/26-labs.md) let you transform a function, compare sequence terms with partial sums, or track a rotating phasor on a unit circle and a time plot. In the sandbox, open **B Math and plots** for 17 Plotting and 20 Upper-level math, or **C Chemistry and labs > 33 Motion, fields and waves** for the phasor.

For a first plot in three dimensions, paste this into a note.

```plot3d
x^2 + y^2 + z^2 = 4
z = 1
```

Select **Intersections**. Follow the circle with the pointer and check that its points satisfy $x^2+y^2=3$. For supported surfaces, SymPy can also find an exact description. [More 3D examples](../../manual/en/10-plotting.md#three-dimensions).

Use a `plot` block to shade the central 95% of a standard normal distribution.

```plot
Z \sim N(0, 1)
P(-1.96 \le Z \le 1.96)
```

Fit a least-squares line to three points and look for the equation, correlation and R² in the legend. For more examples of [distributions and data](../../manual/en/10-plotting.md#distributions-and-data), try **B Math and plots > 27 Probability and statistics** in the sandbox.

```plot
S = \{(1,2),(2,2.9),(3,4.1)\}
\operatorname{scatter}(S), \text{fit}
```

To summarize measurements with units, select a row or column in a Markdown table. [Compare repeated readings](physics.md#labs-and-data).

## The formula and theorem library

![The projectile range formula found in the formula sidebar, filled in with v₀ = 20 and θ = 0.785, worked out to R = 40.77 m and written into the note](../images/en/formulas.gif)

- About 300 entries for mathematics, by course: calculus I to III, analysis I and II, linear algebra and differential equations, complex analysis, abstract algebra, probability and statistics, and mathematical methods. Theorems come as cards with their statement and hypotheses.
- Search by name, by the formula itself, or in Chinese and by pinyin initials. Hold ⌘ (Ctrl) over an entry to preview it whole.
- Click an entry to see its details and its arrow to insert it, then Tab through the symbols to put in your own letters. Fill in all symbols but one and Stemma works out the last.
- Your own `> [!formula]`, `> [!theorem]` and `> [!definition]` callouts join the library under **My notes**.

## Handing it in

- **Export to PDF** with paper, margins, fonts, header and footer, and a live preview of the pages. Numbers, references, callouts, diagrams and plots come out as in the editor, and the dialog warns you if the step check still finds mistakes.
- **Export to LaTeX** with rules you set (document class, preamble, which environment each callout becomes, so `[!theorem]` can be `\begin{theorem}`), and build with latexmk or Tectonic. `.tex` files can be edited and built directly, with SyncTeX both ways.
- [Export a Word document](writing.md#handing-in-your-work) to keep supported equations editable. Review the formulas that will stay as LaTeX text before exporting.

Read the manual on [entering math](../../manual/en/03-math.md), [checking](../../manual/en/08-checking.md), [symbolic math](../../manual/en/09-symbolic.md) and [plotting](../../manual/en/10-plotting.md).
