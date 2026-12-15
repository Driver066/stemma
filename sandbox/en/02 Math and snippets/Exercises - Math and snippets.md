Each exercise says "To do" beside its title, and turns into "✓ Done" once you have done what it asks. The place to answer is right below each exercise. The Exercises button at the right of the status bar shows how far this note is done; click it to go to the next one. If a snippet goes wrong, press Cmd/Ctrl+Z and try again.

> [!info] Check that snippets are on
> Most exercises here use the snippets that come with Stemma. If you turned off Math snippets or Built-in snippets in Settings > Math, turn them on first.

## Writing math

> [!exercise] Inline math by hand %%re /\$E\s*=\s*mc\^(2|\{2\})\$/%%
> At the end of the line below, write `$E = mc^2$` by hand. Once the cursor leaves it, it is typeset; back in it, you see the source.

Mass and energy:

> [!exercise] Display math by hand %%re /^\$\$\s*\n?\s*F\s*=\s*ma\s*\n?\s*\$\$$/m%%
> On the empty lines below, write math on a line of its own: `$$` on a line, `F = ma`, then `$$` again.



> [!exercise] Command completion %%re /\\sqrt\{\s*2\s*\}/%%
> Put the cursor in the math below, type `\sq`, pick `\sqrt` from the suggestions and write 2 in the braces.

$x = $

## Basic snippets

> [!exercise] mk: inline math %%re /\$\s*x\^(2|\{2\})\s*\$/%%
> At the end of the line below, type `mk`: it becomes `$□$` with the box selected. Write `x^2`, then press Tab to leave the math.

Try it here:

> [!exercise] dm: display math %%re /^\$\$\s*\n\s*y\s*=\s*kx\s*\n\s*\$\$$/m%%
> On an empty line below, type `dm` on its own: it becomes two lines of `$$` with the cursor between them. Write `y = kx`.



> [!exercise] sr and cb: squares and cubes %%re /a\^\{2\}\s*\+\s*b\^\{3\}/%%
> In the math, type `sr` after `a`, write `+b`, then type `cb`.

$a$

> [!exercise] //: a fraction, and Tab %%re /\\frac\{\s*1\s*\}\{\s*2\s*\}/%% %%key next-stop%%
> In the math, type `//`: it becomes `\frac{}{}`. Write the numerator 1, press Tab to go to the denominator, write 2, and press Tab to leave.

$ $

> [!exercise] a/: the letter before becomes the numerator %%re /\\frac\{\s*v\s*\}\{\s*t\s*\}/%%
> Type `/` right after the `v` in the math: `v` becomes the numerator. Write the denominator `t`.

$v$

> [!exercise] Shift+Tab goes back %%key previous-stop in Exercises - Math and snippets.md%%
> In the math below, type `//`, write a numerator, press Tab to the denominator, then Shift+Tab back to the numerator.

$ $

## Symbols and letters

> [!exercise] Greek letters %%re /\\alpha[\s\S]*\\beta[\s\S]*\\theta/%%
> In the math, type `@a`, a space, `@b`, a space, `@t`.

$ $

> [!exercise] Vectors, hats and dots %%has \vec{x}%% %%has \hat{n}%% %%has \dot{x}%%
> In the math, type `xvec`, `nhat` and `xdot`, with a space between them.

$ $

> [!exercise] Square root %%re /\\sqrt\{\s*x\s*\}/%%
> In the math, type `sq` and write `x` in the braces.

$ $

> [!exercise] Arrows and operators %%has \to%% %%has \implies%% %%has \times%% %%has \infty%%
> In the math, type `->`, `=>`, `xx` and `ooo`, with a space between them.

$ $

> [!exercise] Sets of numbers %%has \mathbb{R}%% %%has \mathbb{N}%% %%has \mathbb{Z}%%
> In the math, type `RR`, `NN` and `ZZ`.

$ $

## Snippets with places to fill

> [!exercise] A limit %%re /\\lim_\{\s*x\s*\\to\s*0\s*\}/%%
> In the math, type `lim`: `\lim_{ n \to \infty }` appears with `n` selected. Write `x`, press Tab, write `0`, and press Tab again.

$ $

> [!exercise] A definite integral %%re /\\int_\{\s*0\s*\}\^\{\s*\\pi\s*\}\s*\\sin\s*x\s*\\,\s*dx/%%
> In the math, type `dint` and fill in, with Tab between them, the lower limit 0, the upper limit `\pi` (or type `pi`), the integrand `\sin x` and the variable x.

$ $

> [!exercise] A partial derivative %%re /\\frac\{\s*\\partial\s*f\s*\}\{\s*\\partial\s*x\s*\}/%%
> In the math, type `par` and press Tab, write `f`, Tab, write `x`.

$ $

## Environments and matrices

> [!exercise] pmat matrix %%re /\\begin\{pmatrix\}\s*1\s*&\s*2\s*\\\\\s*3\s*&\s*4\s*\\end\{pmatrix\}/%% %%key next-cell%% %%key next-row%%
> In the display math below, type `pmat`. Write 1, press Tab to the next cell and write 2, press Enter for the next row, write 3, Tab, write 4.

$$

$$

> [!exercise] Leave the environment %%key leave-environment in Exercises - Math and snippets.md%%
> In the matrix of the last exercise, with the cursor after 4, press Shift+Enter to go past `\end{pmatrix}`.

> [!exercise] Leave brackets before the next cell %%re /\\right\)\s*&\s*b/%%
> Put the cursor after the `a` in the math below and press Tab: first it leaves the `}`, the second time the `\right)`, and only the third time does it write `&` for the next cell. Write `b` in the new cell.

$$
\begin{align*}
y &= \left( \frac{x}{a} \right)
\end{align*}
$$

> [!exercise] A function by cases %%re /\\begin\{cases\}[\s\S]*&[\s\S]*\\\\[\s\S]*\\end\{cases\}/%%
> In the display math below, write `|x| = `, type `cases` and write two rows: `x & x \geq 0`, Enter, `-x & x < 0`.

$$

$$

> [!exercise] Aligned working %%re /\\begin\{aligned\}[\s\S]*&=[\s\S]*\\\\[\s\S]*&=[\s\S]*\\end\{aligned\}/%%
> In the display math below, type `align`. The built-in snippet expands it to an `aligned` environment. Write two lines with `&` before each equals sign and Enter between them.

$$

$$

## Wrapping a selection

> [!exercise] Cancel a term %%re /\\cancel\{\s*m\s*\}/%%
> In the math below, select the second `m` and type a capital `C`: it is wrapped in `\cancel{}`.

$\frac{m g}{m}$

> [!exercise] An underbrace %%re /\\underbrace\{\s*a\s*\+\s*b\s*\}_\{/%%
> Select `a+b` in the math below, type a capital `U`, and write a note under it.

$a+b+c$

> [!exercise] Wrap in a square root %%re /\\sqrt\{\s*x\^2\s*\+\s*y\^2\s*\}/%%
> Select `x^2+y^2` in the math below and type a capital `S`.

$r = x^2+y^2$

## Completing symbols used before

> [!exercise] Complete a subscript of the note %%re /\$[^$]*v_\{max\}[^$]*\$\s*$/m%%
> This exercise has $v_{max}$ above. On the line below, type `mk`, then `v_`, and pick `v_{max}` from the suggestions.

This exercise uses $v_{max}$ and $\omega_n$. On the next line, write:

## Referring to formulas

$$
E_k = \tfrac{1}{2} m v^2 \label{eq:ex-kinetic}
$$

$$
E_p = m g h \tag{P} \label{eq:ex-potential}
$$

> [!exercise] Pick a label from the suggestions %%re /\\eqref\{eq:ex-potential\}/%%
> At the end of the line below, type `\eq` and take `\eqref`: the labels of this note show, each with its number, and beside the one chosen its formula. Pick the one numbered (P).

Energy at a height:

> [!exercise] See a formula from its number %%event equation-preview%%
> Once the reference above is written, move the cursor off its line, hold Cmd (Ctrl) and point at the number: its formula shows in a small box.
