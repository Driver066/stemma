# Formula library and calculation

## The formula library

Cmd/Ctrl+Shift+M (View > Search Formulas) opens the formula library in the right sidebar, ready to search; View > Formulas only shows it. In a note, Markdown > Math has it too. It has the formulas of calculus, university physics, classical and theoretical mechanics, electrodynamics, quantum mechanics, mathematical methods, lab data analysis, analysis, linear algebra, complex analysis, abstract algebra, probability and statistics and more, each with its name, other names, ways of writing it, what its symbols mean and their units.

- Search by name or other name, such as "kinetic energy" or "Gauss". Chinese names can also be found by the first letters of their pinyin.
- The list above can show only one course, or only your own formulas.
- The list is narrow and cuts long formulas and theorems short: hold Cmd/Ctrl with the mouse over one, and the whole of it, its forms and symbols show beside the list. With Preview links set to "When the mouse rests on a link" under Settings > General no key is needed; with "Never" it does not show.
- Click a formula to see its details. To insert it at the cursor, click its arrow, double-click the entry or press Enter in the search box. The first symbol is selected. Type to replace it everywhere it appears in the formula. Press Tab for the next symbol or Shift+Tab for the previous one. Press Esc to skip the remaining symbols and move the cursor past the inserted formula.
- Whether vectors are written with arrows or in bold is chosen under Vectors in Settings > Math.

## Your own formulas

Mark a formula in any note with a `formula` callout, and it shows in the library under My notes:

```
> [!formula] Period of a pendulum
> $$T = 2\pi\sqrt{\frac{l}{g}}$$
> - $l$: length, m
> - $g$: gravitational acceleration, m/s²
```

The library says which note it comes from; click that to go there.

## Theorems and definitions

The library also holds theorems, lemmas and definitions, such as Lagrange's theorem, the Sylow theorems or the central limit theorem, marked with their kind. The list shows each statement. Click the arrow beside an entry marked Theorem to insert it as a `> [!theorem]` callout (with the cursor in math, its formula goes in instead).

`theorem`, `lemma`, `proposition`, `corollary` and `definition` callouts in your notes show in the library under My notes too. The title is the name; with no title, or one like "Theorem 2", the first line of the statement is.

```
> [!theorem] Lagrange
> If $H$ is a subgroup of a finite group $G$, then $|H|$ divides $|G|$.
```

## Putting numbers into a formula

Open a formula in the library to give its symbols values (with units if you like) and work out the one that is left. Units that do not fit are pointed out. The working can then be inserted into the note. This gives one value. To examine all solutions, write the equation in the note.

## Work Out Result

Work Out Result (Cmd/Ctrl+Shift+E, in the Edit menu, in Markdown > Math and on a right-click on math) works out the math before the cursor, with the values the note gave its symbols earlier:

1. Earlier the note says `$m = 2\,\mathrm{kg}$`, `$g = 9.8\,\mathrm{m/s^2}$` and `$h = 3\,\mathrm{m}$`.
2. Write `$U = m g h =$`, put the cursor after the equals sign and press Cmd/Ctrl+Shift+E: the result goes in at the cursor.
3. With the cursor at the end of a whole equation, it checks that both sides are equal and that their units agree.
4. End the equation with `\implies v =` (or `\Rightarrow` or `\therefore`) and put the cursor after the last equals sign. For speed, write `$M = 3\,\mathrm{kg}$` and `$v \ge 0$` first. Working out `8\,\mathrm{J} = \frac{1}{2} M v^2 \implies v =` gives $v \approx 2.309\,\mathrm{m/s}$. Solving for $v$ ignores any earlier numerical value of $v$.

Exact or decimal: math of exact numbers only, as whole numbers, fractions, roots and $\pi$ (no decimals, no units and no symbols given values earlier), gives an exact value: `\int_1^2 4x^3 - 7x^2 + 2x + 2\,dx =` gives $\frac{11}{3}$, `\arctan 1 =` gives $\frac{\pi}{4}$ and `\sqrt{8} =` gives $2\sqrt{2}$. End it with `\approx` instead for the decimal, $3.667$. With decimals, units or symbols given values, the result is a decimal, to four significant figures; so is what is already as simple as it gets, as $\sqrt{2}$ or $e^2$. Math that starts with `\pm` is worked out with both signs: `\pm \frac{\sqrt{6}}{2} \approx` gives $\pm 1.225$. An equation with several solutions gets them all: `-\frac{9}{2} r^2 + 36 r - 36 = 0 \implies r =` gives $4 - 2\sqrt{2}$ or $r = 2\sqrt{2} + 4$ (with `\approx`, $1.172$ or $r \approx 6.828$).

**Signs and constraints** Both $x^2=9$ and $x^2=9.0$ have the real roots $-3$ and $3$. A velocity component $v$ can have either sign, regardless of units. Write `$x < 0$` first to keep only $-3$. The principal square root $\sqrt{9}$ is $3$. Work out a complete numeric inequality to check its truth. With unassigned symbols, see Variables and assumptions for the condition. Use `\lor` for alternatives between simple ranges of one variable. For example, `x<0 \lor x>0` keeps both roots of $x^2=9$.

**Mixed numbers and products** In a note, `2\frac{1}{3}` and `2 1/3` prompt you to choose addition or multiplication. Then press Cmd/Ctrl+Shift+E again. Write `-(2+\frac13)` for a negative mixed number or `2\cdot\frac13` for a product. Expressions such as `2x`, `2\frac{x}{3}` and `\frac12 mv^2` still use implicit multiplication.

**Precision and notation** Ordinary rounded answers use $\approx$, as in $\sqrt{2}\approx 1.414$. Division by zero inserts no result. A hint explains the convention for $0^0$. The repeating decimals `0.\overline{3}` and `0.\dot3` both give $\frac13$, and `0.1\overline{6}` gives $\frac16$. Write a percentage as `15\%` and units such as inches as `\mathrm{in}`. In `18\,\mathrm{km}/3\,\mathrm{h}` the divisor is 3 hours. The expression `1/2\,\mathrm{m}` still gives half a metre. Use parentheses or `\frac` for complex denominators.

### One key for most math

What numbers cannot work out, Work Out Result hands to SymPy (which must be installed: see [Symbolic math](09-symbolic.md)), and the result goes after the equals sign at the cursor all the same, with no command to find in the Symbolic Math menu:

- Matrices: after `A = \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}` earlier, in the same formula too, `\det A =` gives $-2$; so do `A^{-1} =`, `A^T =`, `AB =`, `\operatorname{tr} A =` and a matrix times a vector.
- Limits, derivatives, indefinite integrals (with $+ C$), complex numbers (`(1+2i)(3-i) =` gives $5 + 5i$), `\gcd`, `\binom{5}{2}` and `a \bmod n`.
- Sums and products with bounds, to infinity too: `\sum_{k=1}^{\infty} \frac{1}{k^2} =` gives $\frac{\pi^2}{6}$, and `\sum_{k=1}^{n} k =` gives $\frac{n(n+1)}{2}$.
- After you define `f(x) = x^2 + 1`, `f(3) =` gives $10$. To find which inputs give $10$, use `f(x) = 10 \implies x =`. The solutions are $x = -3$ and $x = 3$. If the assumption $x > 0$ is in scope, only $3$ remains. To redefine the function as a constant, write `f(x) := 10`. Derivatives at a point too: `f'(2) =` gives $4$, and so does `\left. \frac{d}{dx} \left(x^2\right) \right|_{x = 2} =` written out. With quantities with units in the call or the function, as `V(x) = V_0 \left[\left(\frac{x}{a}\right)^2 - 1\right]^2` with `V_0 = 4.00\,\mathrm{J}`, `a = 2.00\,\mathrm{m}` and `x_0 = 2.00\,\mathrm{m}`, numbers work it out with the units instead: `V(x_0) =` gives $0\,\mathrm{J}$, to its significant figures in a note that counts them.
  - A quantity written in terms of one letter with no value, as `V = -\frac{\kappa}{r}`, called at that letter with a subscript, as `V(r_0) =`, is taken as a function of it too: with $\kappa = 36.0\,\mathrm{J \cdot m}$ and $r_0 = 4.00\,\mathrm{m}$ it gives $-9\,\mathrm{J}$. Otherwise a name before brackets is a product, as $m(v_1 + v_2)$.
- A long formula broken over lines, with only `=` on the next line, is worked out with the line above it when you press ⇧⌘E there (not across a `\\` line break).
- Symbols defined before with other symbols are put in: after `s = 3t^2`, `s + 1 =` gives $3t^2 + 1$, and `\dot s =` and `\ddot s =`, its derivatives by time, give $6t$ and $6$ (so does `\frac{ds}{dt} =`). A dotted symbol defined before, as `\dot x = …`, is put in as written. Taking the derivative by $t$ of math without $t$ in it, as `x = r\cos\theta`, the symbols coordinates are usually written with change with time: $x$, $y$, $z$, $r$, $\rho$, $\theta$, $\phi$, $s$, $q$, with subscripts too; so `\dot x =` gives $\dot r\cos\theta - r\dot\theta\sin\theta$. Other symbols, as $\alpha$, $\omega$, $m$ or $g$, are constants. In math with $t$, as `x = A\cos(\omega t)`, all of them are constants. A symbol the note writes with a dot or as $\alpha(t)$ anywhere changes with time either way. The derivative of a symbol nothing defines, as `\frac{dy}{dx} =`, is not taken: a hint beside the formula says to define it first.
- Symbols without a value are worked out as symbols: `(x+1)^2 - x^2 =` gives $2x + 1$, and a hint beside the formula says which symbols have no value; those given values still take them. When nothing simpler comes out, it only says which values are missing.
- With the cursor at the end of an equation with no more unknowns than equations, every solution: after `x^2 - 5x + 6 = 0` comes $\Rightarrow x = 2$ or $x = 3$.
- The symbol after `\implies`, when the equation before it has other symbols without a value, is solved for with them: `E = \frac{1}{2} m v^2 \implies v =` gives $-\sqrt{2}\sqrt{\frac{E}{m}}$ or $v = \sqrt{2}\sqrt{\frac{E}{m}}$.
- A number with no exact form, as $\int_0^1 x^x\,dx$, is given as a decimal, the equals sign becoming $\approx$.

Quantities with units are still worked out with numbers alone (SymPy does not keep units). The first time SymPy is asked takes a second or two, and the status bar says "Working it out with SymPy…". What is not a result after an equals sign, as diagonalizing, eigenvalues or choosing which unknown to solve for, stays in the [Symbolic math](09-symbolic.md) menu.

Earlier values do not only come from earlier formulas: the lines above in the same formula count, and what the same line says first, as `m = 2, \quad`.

Values can be given the ways the step check reads them: `m = 2\,\mathrm{kg}`, a definition `k := 2a`, an approximate value `g \approx 9.8`, a chain such as `m = 2\,\mathrm{kg} = 2000\,\mathrm{g}`, or several at once as `m = 2, \quad g = 9.8`. A unit given alone, as `$[m] = \mathrm{kg}$`, goes with a plain `m = 2`.

### Probability

Once the note gives a random variable a distribution (`$X \sim \operatorname{Bin}(10, 0.3)$`; see [distributions and data](10-plotting.md#distributions-and-data) for how to write one), its probabilities, mean and variance are worked out, and go on into a calculation:

- `P(X \le 3) =` gives $0.6496$; `\mathbb{P}`, `\Pr`, `P(|X - \mu| < 2)` and `P(X < 2 \cup X > 6)` are read too. `1 - P(X \le 3) =` gives $0.3504$.
- A conditional probability of one variable: `P(X > 3 \mid X > 1) =`.
- `E[X] =`, `E[X^2] =`, `\operatorname{Var}(X) =` and `\operatorname{SD}(X) =`; `F_X(2) =` is its distribution function and `f_X(2) =` its density (its probability, when discrete).
- `\Phi(1.96) =` gives $0.975$ and `\Phi^{-1}(0.975) =` gives $1.96$, with no distribution written first.
- A critical value: `P(Z > z) = 0.025 \implies z =` gives $1.96$.
- Parameters may be symbols given values before: `$X \sim N(\mu, 15^2)$` after `$\mu = 100$`. A variable with no distribution written, or parameters with no value or the wrong ones, are shown beside the formula. Functions P and E the note defines itself (as `P(V) = \frac{nRT}{V}`) stay functions.

### Values, equations and checks

The same `=` can give a symbol a value or state an equation to solve; the same `\le` can be a condition of the problem or just a check of values already known. Stemma tells them apart by how they are written:

- **A value**: one symbol on the left, and a right side that works out to a number (`E = 1.00\,\mathrm{J}`, `U = m g h`), or a symbol with no value yet (`F = m a`, a definition).
- **An equation**: the symbol on the left has a value already and the right side uses a symbol that has none, as `E = V(x)` after $E = 1.00\,\mathrm{J}$, with $x$ unknown. It is an equation to solve for $x$: $E$ stays 1.00 J, and the math after it goes on using that value.
- **The value of a function at a point**: `V(x_0) = 0\,\mathrm{J}` or `f(2) = 4` gives $V$ or $f$ no value.
- **A result**: `x = \pm\sqrt{2}\,\mathrm{m}`, with ±, is two solutions, a conclusion: it is not put in for $x$ in the math after it. When a problem is worked in cases, each case's result is listed, the later not in place of the earlier. To go on with one of them, give it a name of its own, as `x_1 = \sqrt{2}\,\mathrm{m}`.
- **A check**: an inequality (`<`, `\le`, `>`, `\ge`, `\ne`) whose symbols all have values (functions are put in), as `V(x_0) \le E`: the Variables and Assumptions page says whether it holds ✓ or not ✗, with the values of its sides.
- **A condition**: an inequality with a symbol that has no value, as $x > 0$ or $0 < t < T$: a condition of the problem, which symbolic math uses ($x > 0$ makes $x$ positive).

When that is not what you mean, say it in how you write it:

| Written | Means |
| --- | --- |
| `E := V(x)` (or `\coloneqq`, `\overset{\text{def}}{=}`) | Always a value or definition: $E$ is $V(x)$ from here on |
| `E \overset{!}{=} V(x)` | Always an equation: it gives nothing a value |
| `a \overset{?}{=} b`, `V(x_0) \overset{?}{\le} E` | Always a check: whether it holds, never a condition; "cannot tell" when a side has no value |

`\stackrel{!}{=}` and `\stackrel{?}{=}` work as well; they typeset as an equals sign with ! or ? above it.

Which earlier values count is set by Values to use under Settings > Math: by default those of the same section (the same heading, the headings above it, and what comes before the first heading), or the whole note before the cursor. [Checking working](08-checking.md) and [Symbolic math](09-symbolic.md) take values by the same rule. The [Variables and assumptions](#variables-and-assumptions) page lists the values the cursor's math can use.

Both settings keep [exercises](23-exercises.md#writing-your-own) independent. Values written before the first exercise under a heading are shared. Givens and results inside an exercise apply only to that exercise.

With numbers, it reads numbers, symbols, quantities with units, the four operations, fractions, roots, powers, the usual functions, definite integrals, sums and products with whole-number bounds, logarithms to a base (`\log_2 8 =` gives $3$) and angles in degrees. The rest goes to SymPy, as above.

Write angles in degrees with `^\circ` or `\degree`. Both `\sin 30^\circ =` and `\sin 30\degree =` give $\frac{1}{2}$. Stemma skips the angle conversion for temperatures such as `25^\circ C` and `77\degree\mathrm{F}`.

## Variables and assumptions

Halfway through a problem, to see which values were given and what a symbol stands for now, open the Variables and Assumptions page of the right sidebar (the (x) icon, View > Variables and Assumptions, Ctrl+Cmd+8, on Windows and Linux Ctrl+Shift+8). It follows the cursor and lists what the math there can use, by the same rules as Work Out Result above, [Checking working](08-checking.md) and [Symbolic math](09-symbolic.md), so what it shows is what they will take.

- **Values**: each symbol given a value, as it was given last. When the definition does not show the number, as $U = mgh$, the value worked out, with its unit, is under it; a value written as a number, as $m = 2\,\mathrm{kg}$, is not repeated. A symbol given more than once says that the last counts; when the last cannot be worked out (say $h := 2y$ with $y$ unknown), it says which earlier line the value still comes from.
- **Functions**: defined as $f(x) = x^2 + 1$.
- **Matrices**: matrices given a name, as $A = \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}$.
- **Units given alone**: as $[m] = \mathrm{kg}$.
- **Equations**: what reads like a value but is an equation, as $E = V(x)$ after $E$ was given, marked as one to solve that leaves $E$ as it is (see [Values, equations and checks](#values-equations-and-checks)).
- **Solutions**: results with two values, as $x = \pm\sqrt{2}\,\mathrm{m}$, each listed where it was written, not as values.
- **Checks**: inequalities whose symbols all have values, as $V(x_0) \le E$, and what is written with `\overset{?}{…}`: whether each holds ✓, does not ✗ or cannot be told, with the values of its sides.
- **Conditions**: statements about symbols without assigned values, such as $x > 0$, $0 < t < T$, $n \in \mathbb{Z}$ or $a \neq 0$. The note beside $x > 0$ says that symbolic math treats $x$ as positive. With this assumption, $\sqrt{x^2}$ simplifies to $x$.
- In a section about complex numbers (with $i$, $\mathbb{C}$, a conjugate and so on) the top says that $z$, $w$ and $\zeta$ are complex.
- What is written in a `> [!given]` callout is marked Given.

The line at the top says which values count: this section (with its heading, and the headings above it) or the whole file, and the cursor's line. The menu beside the filter is Values to use from Settings > Math: changing it here changes the setting. With the cursor in a formula, it lists what comes before that formula, as Work Out Result does.

Use the filter at the top of Variables and Assumptions in the right sidebar to find an entry by symbol or expression.

- **Jump to an entry**. Click any entry to go to where you wrote it in the note. For example, click $x > 0$ under Conditions to find that assumption.
- **Insert a symbol**. Place the cursor where you want the symbol in the note. Hover over the entry in the sidebar and click the ↵ button (“Put in at the cursor”) on the right. Only entries under Values, Functions and Matrices have this button. For example, clicking ↵ beside matrix $A$ inserts just its name, $A$. In text, Stemma adds the `$` delimiters automatically.

## The scientific calculator

The Calculator tab of the [scratchpad](21-scratchpad.md) on the right (Ctrl+Opt+2, on Windows and Linux Ctrl+Alt+Shift+2) is a scientific calculator at hand, instead of the system's. It is a draft: what it holds is still there after a restart, until it is cleared with the scratchpad's clear button, and it can be saved as a note (each calculation as display math).

- Type a calculation to preview the typeset expression and its result. Press Enter to keep it in the history above the input. When the calculator is empty, click Fractions, Square root or Temperature change to try an example. You can edit it before pressing Enter.
- Click the keys, or type it all: `2sin(30) + √2`, `5!`, `1.5e-3`, `3²`, `|x|`. A product needs no sign (`2π`, `3(4+1)`), and closing brackets left out at the end are added.
- The calculator previews `2 1/3` as a mixed number. The minus in `-2 1/3` applies to the entire number. Try `3 1/2 ft to in` for 42 inches. Write `2 × (1/3)` to multiply. Omit thousands separators. Use `nCr(5,2)` for combinations and `5 C^2` for squared coulombs.
- `round` rounds in decimal, with ties away from zero. Try `round(1.005,2)` for 1.01 or `round(-2.5)` for −3. The calculator uses the convention $0^0=1$. In limits the form $0^0$ is indeterminate.
- `5 g+3 g` uses the physical constant. Use `5 g+3 g to g` for grams and `5 h+2 h to h` for hours.
- DEG/RAD switches angles between degrees and radians. `30°` is 30 degrees in either. π in an angle while in degrees, or a whole angle such as `sin(30)` while in radians, brings a hint, so the unit does not catch you out.
- Inv turns a row of keys into the inverse functions and the rarer keys: sin⁻¹, eˣ, 10ˣ, x³, ⁿ√x, ∛, nCr, nPr, |x|, the comma and °. It goes back after one key.
- Results show 10 significant digits, with powers of ten for very large or small numbers. When available, the exact fraction or multiple of π comes first. For example, `1/3 + 1/6` gives $\frac{1}{2} = 0.5$ and `asin(1)` in radians gives $\frac{\pi}{2} \approx 1.570796327$.
- The last result is `Ans`. A line that starts with an operator goes on from it: work out `9.8*2`, then type `×3`. ↑ and ↓ bring back earlier calculations, and Esc clears the line.
- Variables: `x = 9.8*2` gives x a value, to use as `2x` later. They are listed under the keys: click a name to type it, and × to forget it.
- Constants: those of the [Constants page](07-formulas.md#physical-constants), by the name it gives each in the calculator: c, g, G, h, ħ, q_e (the elementary charge), m_e, m_p, k_B, N_A, R, F, ε_0, μ_0, a_0, eV, AU and the rest, with values and units under Constants below the keys. Letters written together are read as variables when they can be, so `pc` with p given a value is p × c, and the parsec otherwise. e is Euler's number, 2.718…. When a calculation uses a constant, the line under the result names it, so that an `h` with no value is not taken for Planck's constant unnoticed. A variable of the same name is used instead once it has a value.
- Functions: sin cos tan sec csc cot, asin acos atan atan2 (also written arcsin and so on), asec acsc acot, sinh cosh tanh sech csch coth and their inverses (asinh, also written arsinh or arcsinh, and so on), ln, log (base 10), `log(8, 2)` (base 2), log2, exp, sqrt, cbrt, `root(32, 5)`, abs, floor, ceil, `round(x, digits)`, sign, nCr, nPr, gcd, lcm, max, min, gamma, and `mod` and the percent sign `%`. A function name is never split off a constant without a value: `sinc` is a name without a value, not sin c of the speed of light.
- Probability and statistics: `cdf(N(0,1), 1.96)` is $P(X \le 1.96)$, and with two numbers `cdf(N(0,1), -1, 1)` is $P(-1 \le X \le 1)$; `pdf` (a probability when discrete; `pmf` too), `sf` ($P(X > x)$) and `quantile`. `mean`, `var`, `sd` and `median` of a distribution are its own, of numbers the sample's (`var` and `sd` divide by $n - 1$, `pvar` and `psd` by $n$); there is `sum` too. Distributions are written as in [plots](10-plotting.md#distributions-and-data): `N(0,1)`, `t(5)`, `chi2(4)`, `F(3,10)`, `Bin(10,0.3)`, `Pois(4)`, `Exp(2)`, `Gamma(3,2)` and so on. Capitalize these two in `mean` and the like: `mean(exp(1), 2)` is the mean of the numbers $e$ and 2.
- A TI-84's functions work too: `normalpdf`, `normalcdf(a, b, μ, σ)` and `invNorm(p, μ, σ)` (by the standard deviation σ), `tpdf`, `tcdf(a, b, ν)`, `invT(p, ν)`, `chi2pdf`, `chi2cdf`, `Fpdf`, `Fcdf`, `binompdf(n, p, k)`, `binomcdf`, `poissonpdf(λ, k)`, `poissoncdf`, `geometpdf` and `geometcdf`. Upper-tail critical values, $P(X > c) = \alpha$: `zcrit(α)`, `tcrit(α, ν)`, `chi2crit(α, ν)` and `Fcrit(α, ν₁, ν₂)`.
- Unit conversion: write `number unit to unit` (or `in`, `→` or `->` for `to`): `65 mph to m/s`, `350 °F to °C`, `3 kWh in BTU`, `1 cup to mL`. Units with no `to` give the result in SI (`9.8 m/s^2 * 70 kg` is 686 N), as does `to SI`. A line under the result, Also, gives the same quantity in the usual other units (29.06 m/s is also 104.6 km/h, 95.33 ft/s, 56.48 kn).
  - US customary units all work: ft, in, yd, mi, lb, oz, ton, gal, qt, pt, cup, fl oz, tbsp, tsp, mph, knot, psi, lbf, BTU, hp, acre and more. SI units take prefixes (km, mg, kPa, MJ, μF); write areas and volumes as `m2`, `cm3` or `m^2`.
  - Type `350 degF to degC` (equivalent to `350 °F to °C`) to convert a temperature reading to about 176.7 °C. For a temperature difference, use `deltaF` (Δ°F) and `deltaC` (Δ°C). For example, `10 deltaF to deltaC` shows that a rise of 10 °F is a rise of about 5.56 °C. You can also type `350 F to C` for a reading. The calculator explains how it interprets F and C here. Elsewhere F means farads and C means coulombs.
  - `5 ft 11 in to cm` adds several units; `to ft in` gives the result in several (180 cm = 5 ft 10.87 in).
  - Angles with units are the same in DEG and RAD: `sin(30 deg)` is 0.5 and `sin(1 rad)` 0.841. rad/s and rpm or Hz convert through 2π (`5 rad/s to rpm` is 47.7, as ω = 2πf).
  - Constants convert with their units: `c to mph`, `g_n * 70 kg to lbf` (standard gravity is `g_n` here, since `g` is the gram). When the units do not fit, you are told which kinds of quantity they are, as in "Units of length cannot be converted to units of time."
  - In a line with units, the names of units come before variables: with m set, `2m` is still the variable times 2, but the m in `5 m to ft` is the meter; `h` is the hour, `g` the gram and `min` the minute. In a calculation without units they stay Planck's constant, standard gravity and the min function. `v = 65 mph to m/s` sets v to the number converted (29.06).
  - Insert into Note writes math such as $65\,\mathrm{mph} = 29.0576\,\mathrm{m}/\mathrm{s}$.
- The history shows the angle mode and the value of `Ans` used at the time. Click an expression to edit the original input with the current settings and variables. Click a result to use the number in the input.
- The most recent calculation shows its actions. Hover over an earlier entry or focus it with Tab to see the same buttons.
  - **Insert into Note** puts the calculation and result at the cursor as math.
  - **Copy Result** copies the number at full precision for further calculations. For a report, open the arrow next to it or right-click the button. Pick 3, 4 or 6 significant figures to copy the rounded result with its unit. For example, `65 mph to m/s` gives `29.1 m/s` at 3 figures. Split results use the first unit. History and Ans keep full precision.
  - **TeX** copies the full equation as LaTeX without surrounding `$` signs. A rounded result uses $\approx$.

## Physical constants

The Constants page of the right sidebar (the atom icon, View > Constants, Ctrl+Cmd+5, on Windows and Linux Ctrl+Shift+5) lists the physical constants you use most: the CODATA 2022 recommended values, in groups for universal, electromagnetic, atomic and nuclear, physico-chemical, standard and astronomical constants. Each has its symbol, its name in English and Chinese, its value and its unit. A measured value comes with its standard uncertainty, so $6.674\,30(15)\times10^{-11}$ is uncertain by 15 in its last two digits; an exact value (the constants that define the SI since 2019, and those worked out from them) is marked "exact".

- Search by name in either language, by the pinyin initials of the Chinese name (`plkcs` finds the Planck constant), by symbol (`hbar`, `k_B`, `m_e`) or by another word for it ("light speed", "electronvolt"). A symbol is matched with its letter case, so `G` brings the gravitational constant first and `g` standard gravity.
- The arrow on the right, or Enter in the search box, puts it in. In the text of a note it goes in as `$h = 6.62607015 \times 10^{-34}\,\mathrm{J\,s}$`, which [Work Out Result](07-formulas.md#work-out-result) then takes as the value of $h$; in math only the value and its unit go in; in a LaTeX file, the value; in code, a number such as `6.62607015e-34`; with no file open the number is copied.
- Digits that go in can be all of them, or 3 to 6 significant figures, as homework often wants 3 or 4.
- Click a constant to open it: it shows the value in other units too ($k_B$ in eV/K, $m_e c^2$ in MeV, $R$ in L·atm/(mol·K) and more), each of which can go in with its symbol, go in as a value, or be copied as a number, along with the relative uncertainty and its name in the calculator.

The elementary charge goes in as $e$, but Work Out Result reads $e$ as Euler's number, $e \approx 2.718$: to work with it, give it another symbol, such as `q_e`. The astronomical constants (the Sun, the Earth, the Moon) are the IAU 2015 nominal values, rounded, not CODATA values.

## See also

- Mistakes in working pointed out as you write: [Checking working](08-checking.md).
- Exact simplifying, derivatives, integrals and solving: [Symbolic math](09-symbolic.md).
