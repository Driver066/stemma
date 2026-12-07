## The formula library

Cmd/Ctrl+Shift+M (View > Search Formulas) opens the formula library in the sidebar. It holds the formulas of calculus, university physics, intermediate and theoretical mechanics, electrodynamics, quantum mechanics, mathematical methods, lab data analysis, analysis, and linear algebra with differential equations, each with a name, aliases, several forms, and the meaning and unit of every symbol.

> [!example] Try it
> 1. Search for `kinetic`, `F=ma` or `Gauss`, or for `error propagation` and `hydrogen` in the upper-level packs. You can also search by the formula itself.
> 2. Click a formula to insert it into [[Calculation practice]]. Each of its symbols is a Tab stop: type to replace it, and every copy of the symbol changes together.
> 3. Switch vectors to bold under Settings > Math and insert it again to see the difference.

## Your own formulas

Mark a formula in any note with `> [!formula] Name`, and it shows in the library under "My notes". [[My formulas]] has two: search the library for `pendulum`.

## Physical constants

The Constants page of the sidebar (the ħ icon, Ctrl+Cmd+5, on Windows Ctrl+Shift+5) lists the CODATA 2022 values of the constants you use most, with their units and uncertainties.

> [!example] Try it
> 1. Search for `planck`, for the symbol `hbar` or `k_B`, or for `普朗克`.
> 2. Open [[Constants practice]], put in the Planck constant and the speed of light, then work out the energy of a photon with Cmd/Ctrl+Shift+E: the `$h = …$` that goes in counts as a value given.
> 3. Open a constant to see its value in other units, and change "Digits that go in" to see what goes in then.

## The calculator

Open a formula in the library to fill in its symbols with values, units allowed, and work out the one left; you are told when the units do not fit. The working can then go into the note.

## Work Out Result: Cmd/Ctrl+Shift+E

Work Out Result (Cmd/Ctrl+Shift+E, in Edit and in Markdown > Math) works out the math before the cursor, with the values the note gave symbols earlier:

1. Open [[Calculation practice]] and put the cursor after the `=` of `$U = m g h =$` (before the closing `$`).
2. Press Cmd/Ctrl+Shift+E: the result goes in at the cursor.
3. At the end of an equation, it checks whether both sides are equal and their units agree.
4. See the last two sections of [[Calculation practice]]: a unit given alone as `$[M] = \mathrm{kg}$`, a chain, a `:=` definition and a `\approx` value all count as values. By default only the values of the same section and of what comes before the first heading are used; Values to use under Settings > Math can make it the whole file. The step check and symbolic math take values the same way.
5. See "Exact or decimal" in [[Calculation practice]]: math of whole numbers and fractions gives an exact fraction after `=`, as $\frac{11}{3}$, and the decimal after `\approx`, $3.667$. With decimals, units or symbols given values, the answer is always a decimal.

It understands numbers, symbols, quantities with units such as `9.8\,\mathrm{m/s^2}`, + − × ÷, fractions, roots, powers, the usual functions and definite integrals. Math with derivatives, indefinite integrals or sums cannot be worked out with numbers.
