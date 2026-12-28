## The formula library

Cmd/Ctrl+Shift+M (View > Search Formulas) opens the formula library in the right sidebar. It holds the formulas of calculus, university physics, intermediate and theoretical mechanics, electrodynamics, quantum mechanics, mathematical methods, lab data analysis, analysis, and linear algebra with differential equations, each with a name, aliases, several forms, and the meaning and unit of every symbol.

> [!example] Try it
> 1. Search for `kinetic`, `F=ma` or `Gauss`, or for `error propagation` and `hydrogen` in the upper-level packs. You can also search by the formula itself.
> 2. Click the arrow on the right of a formula to insert it into [[Calculation practice]]. Each of its symbols is a Tab stop: type to replace it, and every copy of the symbol changes together. Press Tab for the next symbol or Esc to move past the formula.
> 3. Switch vectors to bold under Settings > Math and insert it again to see the difference.
> 4. Search for `induction` and hold Cmd/Ctrl with the mouse over Mathematical induction: the whole formula, its forms and symbols show beside the list, also what the list cuts short. With Preview links set to "When the mouse rests on a link" under Settings > General, resting is enough.

## Your own formulas

Mark a formula in any note with `> [!formula] Name`, and it shows in the library under "My notes". [[My formulas]] has two: search the library for `pendulum`.

## The scientific calculator

The Calculator draft tab of the right sidebar (Ctrl+Opt+2, on Windows and Linux Ctrl+Alt+Shift+2) is a scientific calculator at hand, and what it worked out is still there after a restart.

> [!example] Try it
> 1. Type `2sin(30) + √2` and press Enter, then `×3` and Enter: a line that starts with an operator goes on from the last result (Ans).
> 2. Type `sin(π/6)`: in degrees (DEG) you are told π is taken as degrees. Click DEG to switch to RAD and look again.
> 3. Type `1/3 + 1/6` to preview the fractions and the result $\frac{1}{2} = 0.5$. Press Enter, then click the expression in the history to edit the original input.
> 4. Type `m = 2` and `v = 3`, then `1/2 m v^2`. The variables are listed under the keys.
> 5. Type `h*c`: the line under the result says it used Planck's constant and the speed of light. Constants, under the keys, lists them all.
> 6. Open [[Calculation practice]], put the cursor on an empty line, hover over a calculation in the calculator's list and click Insert into Note: the calculation and its result go in as math.
> 7. Type `65 mph to m/s` to get about 29.06 m/s. The Also line lists km/h, ft/s and kn. Open the arrow beside Copy Result and choose 3 significant figures to copy `29.1 m/s`.
> 8. Type `350 degF to degC` to convert a temperature reading, then `10 deltaF to deltaC` to convert a temperature difference. The calculator displays `degF` as °F and `deltaF` as Δ°F. Click TeX beside the temperature change and paste the full equation between two `$` signs in a note.
> 9. Type `5 ft 11 in to cm`, then `180 cm to ft in`; type `9.8 m/s^2 * 70 kg`: with no `to`, the result is in SI (N).

## Physical constants

The Constants page of the right sidebar (the atom icon, Ctrl+Cmd+5, on Windows and Linux Ctrl+Shift+5) lists the CODATA 2022 values of the constants you use most, with their units and uncertainties.

> [!example] Try it
> 1. Search for `planck`, for the symbol `hbar` or `k_B`, or for `普朗克`.
> 2. Open [[Constants practice]], put in the Planck constant and the speed of light, then work out the energy of a photon with Cmd/Ctrl+Shift+E: the `$h = …$` that goes in counts as a value given.
> 3. Open a constant to see its value in other units, and change "Digits that go in" to see what goes in then.

## Variables and assumptions

The Variables and Assumptions page of the right sidebar (the (x) icon, Ctrl+Cmd+8, on Windows and Linux Ctrl+Shift+8) follows the cursor and lists the values, functions, matrices, units, equations, checks and conditions given before it, by the rules Work Out Result goes by.

In the exercises, put the cursor in the photon energy formula and then move to the next exercise. The Planck constant applies only to the photon problem. Write shared conditions before the first exercise in a section.

> [!example] Try it
> 1. Open [[Variables practice]] and put the cursor in each of its five problems in turn: the list follows.
> 2. In Problem 1, see the values worked out under $F$, $a$ and $t$, and the callout's entries marked Given.
> 3. In Problem 2, see which value $m$ has once it is given again.
> 4. In Problem 3, put the cursor between the empty parentheses. Hover over matrix $A$ in the sidebar and click ↵ to insert its name. Then click the matrix itself in the sidebar to jump to its definition.
> 5. In Problem 4, switch the menu to Whole file, then back.
> 6. In Problem 5, see $E = V(x)$ taken as an equation (leaving $E$ as it was) and $V(x_0) \le E$ as a check (marked as holding), then try the three ways of saying it outright: `:=`, `\overset{!}{=}` and `\overset{?}{…}`.

With the same `=` or `\le`, Stemma tells values, equations, conditions and checks apart by how they are written: see "Values, equations and checks" in the Formula library and calculation chapter of the manual.

## Putting numbers into a formula

Open a formula in the library to fill in its symbols with values, units allowed, and work out the one left; you are told when the units do not fit. The working can then go into the note.

## Work Out Result: Cmd/Ctrl+Shift+E

Work Out Result (Cmd/Ctrl+Shift+E, in Edit and in Markdown > Math) works out the math before the cursor, with the values the note gave symbols earlier:

1. Open [[Calculation practice]] and put the cursor after the `=` of `$U = m g h =$` (before the closing `$`).
2. Press Cmd/Ctrl+Shift+E: the result goes in at the cursor, lighting up for a moment with a small tick after it (Settings > Appearance > Motion turns this down or off).
3. At the end of an equation, it checks whether both sides are equal and their units agree.
4. See the last two sections of [[Calculation practice]]: a unit given alone as `$[M] = \mathrm{kg}$`, a chain, a `:=` definition and a `\approx` value all count as values. By default only the values of the same section and of what comes before the first heading are used; Values to use under Settings > Math can make it the whole file. The step check and symbolic math take values the same way.
5. See "Exact or decimal" in [[Calculation practice]]: math of whole numbers and fractions gives an exact fraction after `=`, as $\frac{11}{3}$, and the decimal after `\approx`, $3.667$. With decimals, units or symbols given values, the answer is always a decimal.

It understands numbers, symbols, quantities with units such as `9.8\,\mathrm{m/s^2}`, + − × ÷, fractions, roots, powers, the usual functions and definite integrals. Math with derivatives, indefinite integrals or sums cannot be worked out with numbers.
