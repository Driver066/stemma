# Formula library and calculation

## The formula library

Cmd/Ctrl+Shift+M (View > Search Formulas) opens the formula library in the sidebar, ready to search; View > Formulas only shows it. In a note, Markdown > Math has it too. It has the formulas of calculus, university physics, classical and theoretical mechanics, electrodynamics, quantum mechanics, mathematical methods, lab data analysis, analysis, linear algebra, complex analysis, abstract algebra, probability and statistics and more, each with its name, other names, ways of writing it, what its symbols mean and their units.

- Search by name or other name, such as "kinetic energy" or "Gauss". Chinese names can also be found by the first letters of their pinyin.
- The list above can show only one course, or only your own formulas.
- Click a formula to insert it at the cursor. Each symbol it brings is a Tab stop: type to replace it, and every place the symbol appears changes together; Tab goes to the next symbol.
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

The library also holds theorems, lemmas and definitions, such as Cauchy's integral formula, the Sylow theorems or the central limit theorem, marked with their kind. Their statement is shown in the list; click one to insert it as a `> [!theorem]` callout (with the cursor in math, its formula goes in instead).

`theorem`, `lemma`, `proposition`, `corollary` and `definition` callouts in your notes show in the library under My notes too. The title is the name; with no title, or one like "Theorem 2", the first line of the statement is.

```
> [!theorem] Lagrange
> If $H$ is a subgroup of a finite group $G$, then $|H|$ divides $|G|$.
```

## The calculator

Open a formula in the library to give its symbols values (with units if you like) and work out the one that is left. Units that do not fit are pointed out. The working can then be inserted into the note.

## Work Out Result

Work Out Result (Cmd/Ctrl+Shift+E, in the Edit menu, in Markdown > Math and on a right-click on math) works out the math before the cursor, with the values the note gave its symbols earlier:

1. Earlier the note says `$m = 2\,\mathrm{kg}$`, `$g = 9.8\,\mathrm{m/s^2}$` and `$h = 3\,\mathrm{m}$`.
2. Write `$U = m g h =$`, put the cursor after the equals sign and press Cmd/Ctrl+Shift+E: the result goes in at the cursor.
3. With the cursor at the end of a whole equation, it checks that both sides are equal and that their units agree.

Exact or decimal: math of whole numbers and fractions only (no decimals, no units and no symbols given values earlier) gives an exact fraction, so `\int_1^2 4x^3 - 7x^2 + 2x + 2\,dx =` gives $\frac{11}{3}$; end it with `\approx` instead for the decimal, $3.667$. With decimals, units or symbols given values, the result is always a decimal, to four significant figures. What is not a fraction, as $\sqrt{2}$ or $\pi$, is given as a decimal too: Simplify in [Symbolic math](09-symbolic.md) keeps roots and $\pi$ exact.

Values can be given the ways the step check reads them: `m = 2\,\mathrm{kg}`, a definition `k := 2a`, an approximate value `g \approx 9.8`, a chain such as `m = 2\,\mathrm{kg} = 2000\,\mathrm{g}`, or several at once as `m = 2, \quad g = 9.8`. A unit given alone, as `$[m] = \mathrm{kg}$`, goes with a plain `m = 2`.

Which earlier values count is set by Values to use under Settings > Math: by default those of the same section (the same heading, the headings above it, and what comes before the first heading), or the whole note before the cursor. [Checking working](08-checking.md) and [Symbolic math](09-symbolic.md) take values by the same rule.

It reads numbers, symbols, quantities with units, the four operations, fractions, roots, powers, the usual functions and definite integrals. Math with derivatives, indefinite integrals or sums cannot be worked out with numbers: use [Symbolic math](09-symbolic.md) for those.

## Physical constants

The Constants page of the sidebar (the ħ icon, View > Constants, Ctrl+Cmd+5, on Windows Ctrl+Shift+5) lists the physical constants you use most: the CODATA 2022 recommended values, in groups for universal, electromagnetic, atomic and nuclear, physico-chemical, standard and astronomical constants. Each has its symbol, its name in English and Chinese, its value and its unit. A measured value comes with its standard uncertainty, so $6.674\,30(15)\times10^{-11}$ is uncertain by 15 in its last two digits; an exact value (the constants that define the SI since 2019, and those worked out from them) is marked "exact".

- Search by name in either language, by the pinyin initials of the Chinese name (`plkcs` finds the Planck constant), by symbol (`hbar`, `k_B`, `m_e`) or by another word for it ("light speed", "electronvolt"). A symbol is matched with its letter case, so `G` brings the gravitational constant first and `g` standard gravity.
- The arrow on the right, or Enter in the search box, puts it in. In the text of a note it goes in as `$h = 6.62607015 \times 10^{-34}\,\mathrm{J\,s}$`, which [Work Out Result](07-formulas.md#work-out-result) then takes as the value of $h$; in math only the value and its unit go in; in a LaTeX file, the value; in code, a number such as `6.62607015e-34`; with no file open the number is copied.
- Digits that go in can be all of them, or 3 to 6 significant figures, as homework often wants 3 or 4.
- Click a constant to open it: it shows the value in other units too ($k_B$ in eV/K, $m_e c^2$ in MeV, $R$ in L·atm/(mol·K) and more), each of which can go in with its symbol, go in as a value, or be copied as a number, along with the relative uncertainty and its name in the calculator.

The elementary charge goes in as $e$, but Work Out Result reads $e$ as Euler's number, $e \approx 2.718$: to work with it, give it another symbol, such as `q_e`. The astronomical constants (the Sun, the Earth, the Moon) are the IAU 2015 nominal values, rounded, not CODATA values.

## See also

- Mistakes in working pointed out as you write: [Checking working](08-checking.md).
- Exact simplifying, derivatives, integrals and solving: [Symbolic math](09-symbolic.md).
