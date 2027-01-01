## Try inline and display math, completion and snippets

> [!exercise] Inline math by hand %%re /\$E\s*=\s*mc\^(2|\{2\})\$/%%
> A pair of `$` signs keeps math in the sentence. Type `$E = mc^2$` after the prompt below. Move the cursor out of the formula and back to compare the result with its source.
> > [!tip]- What about prices?
> > Paste `The book costs $5. Find $x$.` on a new line. Which dollar signs start and end the math? Try `$25\%$` too.

Mass and energy:

> [!exercise] Display math by hand %%re /^\$\$\s*\n?\s*F\s*=\s*ma\s*\n?\s*\$\$$/m%%
> For display math, use two pairs of `$$`. On the blank lines below, enter `$$`, `F = ma` and `$$` on three separate lines.



> [!exercise] Command completion %%re /\\sqrt\{\s*2\s*\}/%%
> Put the cursor in the math below, type `\sq`, pick `\sqrt` from the suggestions and write 2 in the braces.
> > [!tip]- Which brackets match?
> > Move beside a bracket under “Rainbow brackets” at the end of [[Math samples]]. Delete a closing brace, look for red, then undo with Cmd/Ctrl+Z.

$x = $

> [!exercise] mk: inline math %%re /\$\s*x\^(2|\{2\})\s*\$/%%
> A snippet expands as you type. Type `mk` at the end of the line below. With the placeholder selected, type `x^2` and press Tab to leave the math.
> > [!tip]- Did the letters stay on screen?
> > Check that Math snippets and Built-in snippets are on in Settings > Math. You can also browse the list, add shortcuts or import a LaTeX Suite `data.json` file there.

Try it here:

## Optional · Write powers and fractions with snippets

Type `dm` in plain text. The other shortcuts work inside math. Combine them freely in [[Snippet practice]].

> [!exercise] dm: display math %%re /^\$\$\s*\n\s*y\s*=\s*kx\s*\n\s*\$\$$/m%% %%optional%%
> On an empty line below, type `dm` on its own: it becomes two lines of `$$` with the cursor between them. Write `y = kx`.



> [!exercise] sr and cb: squares and cubes %%re /a\^\{2\}\s*\+\s*b\^\{3\}/%% %%optional%%
> In the math, type `sr` after `a`, write `+b`, then type `cb`.

$a$

> [!exercise] //: a fraction, and Tab %%re /\\frac\{\s*1\s*\}\{\s*2\s*\}/%% %%key next-stop%% %%optional%%
> In the math, type `//`: it becomes `\frac{}{}`. Write the numerator 1, press Tab to go to the denominator, write 2, and press Tab to leave.

$ $

> [!exercise] a/: the letter before becomes the numerator %%re /\\frac\{\s*v\s*\}\{\s*t\s*\}/%% %%optional%%
> Type `/` right after the `v` in the math: `v` becomes the numerator. Write the denominator `t`.

$v$

> [!exercise] Shift+Tab goes back %%key previous-stop in Exercises - Math and snippets.md%% %%optional%%
> In the math below, type `//`, write a numerator, press Tab to the denominator, then Shift+Tab back to the numerator.

$ $

## Optional · Letters and operators

> [!exercise] Greek letters %%re /\\alpha[\s\S]*\\beta[\s\S]*\\theta/%% %%optional%%
> In the math, type `@a`, a space, `@b`, a space, `@t`.

$ $

> [!exercise] Vectors, hats and dots %%has \vec{x}%% %%has \hat{n}%% %%has \dot{x}%% %%optional%%
> In the math, type `xvec`, `nhat` and `xdot`, with a space between them.

$ $

> [!exercise] Square root %%re /\\sqrt\{\s*x\s*\}/%% %%optional%%
> In the math, type `sq` and write `x` in the braces.

$ $

> [!exercise] Arrows and operators %%has \to%% %%has \implies%% %%has \times%% %%has \infty%% %%optional%%
> In the math, type `->`, `=>`, `xx` and `ooo`, with a space between them.

$ $

> [!exercise] Sets of numbers %%has \mathbb{R}%% %%has \mathbb{N}%% %%has \mathbb{Z}%% %%optional%%
> In the math, type `RR`, `NN` and `ZZ`.

$ $

## Optional · Fill in the blanks with Tab

> [!exercise] A limit %%re /\\lim_\{\s*x\s*\\to\s*0\s*\}/%% %%optional%%
> In the math, type `lim`: `\lim_{ n \to \infty }` appears with `n` selected. Write `x`, press Tab, write `0`, and press Tab again.

$ $

> [!exercise] A definite integral %%re /\\int_\{\s*0\s*\}\^\{\s*\\pi\s*\}\s*\\sin\s*x\s*\\,\s*dx/%% %%optional%%
> In the math, type `dint` and fill in, with Tab between them, the lower limit 0, the upper limit `\pi` (or type `pi`), the integrand `\sin x` and the variable x.

$ $

> [!exercise] A partial derivative %%re /\\frac\{\s*\\partial\s*f\s*\}\{\s*\\partial\s*x\s*\}/%% %%optional%%
> In the math, type `par` and press Tab, write `f`, Tab, write `x`.

$ $

## Optional · Matrices, cases and alignment

> [!exercise] pmat matrix %%re /\\begin\{pmatrix\}\s*1\s*&\s*2\s*\\\\\s*3\s*&\s*4\s*\\end\{pmatrix\}/%% %%key next-cell%% %%key next-row%% %%optional%%
> In the display math below, type `pmat`. Write 1, press Tab to the next cell and write 2, press Enter for the next row, write 3, Tab, write 4.

$$

$$

> [!exercise] Leave the environment %%key leave-environment in Exercises - Math and snippets.md%% %%optional%%
> In the matrix of the last exercise, with the cursor after 4, press Shift+Enter to go past `\end{pmatrix}`.

> [!exercise] Leave brackets before the next cell %%re /\\right\)\s*&\s*b/%% %%optional%%
> Put the cursor after the `a` in the math below and press Tab: first it leaves the `}`, the second time the `\right)`, and only the third time does it write `&` for the next cell. Write `b` in the new cell.

$$
\begin{align*}
y &= \left( \frac{x}{a} \right)
\end{align*}
$$

> [!exercise] A function by cases %%re /\\begin\{cases\}[\s\S]*&[\s\S]*\\\\[\s\S]*\\end\{cases\}/%% %%optional%%
> In the display math below, write `|x| = `, type `cases` and write two rows: `x & x \geq 0`, Enter, `-x & x < 0`.

$$

$$

> [!exercise] Aligned working %%re /\\begin\{aligned\}[\s\S]*&=[\s\S]*\\\\[\s\S]*&=[\s\S]*\\end\{aligned\}/%% %%optional%%
> In the display math below, type `align`. The built-in snippet expands it to an `aligned` environment. Write two lines with `&` before each equals sign and Enter between them.

$$

$$

## Optional · Wrap selected math in a command

For each exercise, select part of the formula before typing a capital letter.

> [!exercise] Cancel a term %%re /\\cancel\{\s*m\s*\}/%% %%optional%%
> In the math below, select the second `m` and type a capital `C`: it is wrapped in `\cancel{}`.

$\frac{m g}{m}$

> [!exercise] An underbrace %%re /\\underbrace\{\s*a\s*\+\s*b\s*\}_\{/%% %%optional%%
> Select `a+b` in the math below, type a capital `U`, and write a note under it.

$a+b+c$

> [!exercise] Wrap in a square root %%re /\\sqrt\{\s*x\^2\s*\+\s*y\^2\s*\}/%% %%optional%%
> Select `x^2+y^2` in the math below and type a capital `S`.

$r = x^2+y^2$

## Optional · Complete symbols from the note

> [!exercise] Complete a subscript of the note %%re /\$[^$]*v_\{max\}[^$]*\$\s*$/m%% %%optional%%
> This exercise has $v_{max}$ above. On the line below, type `mk`, then `v_`, and pick `v_{max}` from the suggestions.

This exercise uses $v_{max}$ and $\omega_n$. On the next line, write:

## Optional · Number and reference equations

`\label` names a formula. `\tag` sets the text you see beside it. Which formula has a custom tag?

$$
E_k = \tfrac{1}{2} m v^2 \label{eq:ex-kinetic}
$$

$$
E_p = m g h \tag{P} \label{eq:ex-potential}
$$

> [!exercise] Pick a label from the suggestions %%re /\\eqref\{eq:ex-potential\}/%% %%optional%%
> At the end of the line below, type `\eq` and take `\eqref`: the labels of this note show, each with its number, and beside the one chosen its formula. Pick the one numbered (P).

Energy at a height:

> [!exercise] See a formula from its number %%event equation-preview%% %%optional%%
> Once the reference above is written, move the cursor off its line, hold Cmd (Ctrl) and point at the number: its formula shows in a small box.
> > [!tip]- What if a label is missing?
> > At the end of [[Numbered equations]], type `\eq`, pick `\eqref` and select `eq:energy`. Click the number to jump. Try a nonexistent label and check the number and the Problems panel.
