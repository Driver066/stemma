A body of mass $m = 2\,\mathrm{kg}$ falls from a height $h = 3\,\mathrm{m}$, with $g = 9.81\,\mathrm{m/s^2}$. This line comes before the first heading, so every section below can use these values.

## Find a formula and change its symbols

> [!exercise] Open the formula library %%event panel:formulas%%
> Press Cmd/Ctrl+Shift+M or choose View > Search Formulas…. Search for “kinetic energy” in the right sidebar. Expand the entry. What do `m` and `v` stand for?

> [!exercise] Insert a formula %%re /K = \\frac\{1\}\{2\} ?m ?v\^\{2\}/%%
> Click the empty line below, then click the arrow beside kinetic energy in the library. Which symbol is selected first? Press Esc to leave the formula.

> [!exercise] Replace the symbols with Tab %%re /U = 5 ?\\?,? ?g ?h/%% %%key leave-formula in Exercises - Formula library and calculation.md%%
> Click the empty line below and insert the first form of “Potential energy”, $U = m g h$. Press Tab once to select $m$, type `5` and press Esc to leave the formula.
> > [!tip]- Why press Tab first?
> > The first selection is $U$. Tab moves to the next symbol. Editing a repeated symbol changes all its occurrences together.

## Optional · Build your own formula collection

> [!exercise] A formula of your own %%re /\[!formula\][^\n]*\n>[^\n]*\$/%% %%optional%%
> Start a formula of your own on the middle of the three blank lines below: first a line `> [!formula] Name`, then a line `> $$…$$` or `> $…$`. Then search the formula library for its name: it is under My notes.
> > [!tip]- See an example
> > Search for “pendulum” under My notes. Open [[My formulas]] and compare the title, aliases and units. Hold Cmd/Ctrl over a long entry to see it in full.



> [!exercise] Bold vectors %%setting vectorNotation = "bold"%% %%optional%%
> Switch vectors to bold under Settings > Math, and insert a formula with a vector (such as "Newton's second law") to see the difference. You may switch back afterwards: the exercise is remembered.

## Optional · Calculate energy and speed from known values

> [!exercise] Put in the values given %%re /U = m g h = ?58\.860*(?![\d.])/%% %%did evaluate-math%% %%optional%%
> Work Out Result uses the mass, gravity and height at the top of the note. Put the cursor after the second equals sign, before the closing `$`. Press Cmd/Ctrl+Shift+E. What unit do you get?
> > [!tip]- Solve for another quantity
> > Expand the potential energy formula in the library. Enter values with units and leave one symbol unknown. Try metres for mass. What warning do you get?

$U = m g h =$

> [!exercise] With a root %%re /v = \\sqrt\{2 g h\} \\approx ?7\.672\d*(?![\d.])/%% %%optional%%
> Press Cmd/Ctrl+Shift+E after the final equals sign. Which sign appears before the rounded speed?

$v = \sqrt{2 g h} =$

> [!exercise] An exact fraction %%re /\\frac\{1\}\{3\} \+ \\frac\{1\}\{6\} = \\frac\{1\}\{2\}/%% %%optional%%
> With only whole numbers and fractions, `=` gives the exact value. Put the cursor at the end and press Cmd/Ctrl+Shift+E.

$\frac{1}{3} + \frac{1}{6} =$

> [!exercise] A decimal %%re /\\frac\{1\}\{3\} \\approx 0\.33/%% %%optional%%
> Put the cursor after the existing `\approx` and before the last `$`. Press Cmd/Ctrl+Shift+E for a decimal.

$\frac{1}{3} \approx$

> [!exercise] Values of this section %%re /k = 4/%% %%re /F = k x = ?8/%% %%optional%%
> Write `$k = 4$` below, then `$F = k x =$`; `$x = 2$` is given already. Put the cursor after the last `=` and press Cmd/Ctrl+Shift+E.
> > [!tip]- Which values carry over?
> > Each exercise has its own answers. In [[Calculation practice]], compare the section and whole-file options for the values to use. Try the same shortcut on a complete equation to check its units.

$x = 2$

## Optional · Calculate and convert units

The calculator draft and its history carry over to your own folders.

> [!exercise] Open the calculator %%event panel:draft-calculator%% %%optional%%
> Press Ctrl+Opt+2 (Windows and Linux: Ctrl+Alt+Shift+2) for the Calculator tab of the right sidebar. Type `2sin(30) + √2` and press Enter, then `×3` and Enter: starting with an operator goes on from the last result.
> > [!tip]- Degrees or radians?
> > Try `sin(π/6)` in DEG, read the hint and compare the result in RAD. Restore your previous choice afterwards.

> [!exercise] A calculation into the note %%re /\\frac\{1\}\{3\} \+ \\frac\{1\}\{6\} = \\frac\{1\}\{2\}/%% %%optional%%
> Work out `1/3 + 1/6` in the calculator. Put the cursor on the empty line below, point at that line of the calculator's history and click Insert into Note.

> [!exercise] Convert units %%re /65\\,\\mathrm\{mph\} = 29\.0576/u%% %%optional%%
> Work out `65 mph to m/s` in the calculator, then put it on the empty line below (Insert into Note).
> > [!tip]- Can you mix units?
> > Try `5 ft 11 in to cm`. Which unit do you get for `9.8 m/s^2 * 70 kg` without `to`?

> [!exercise] Copy three significant figures %%re /29\.1 m\/s/u%% %%optional%%
> Use the same `65 mph to m/s` result. Open the arrow beside Copy Result, choose 3 significant figures and paste the value with its unit below. Compare it with the number you inserted above.
> > [!tip]- Check the precision
> > You should see `29.1 m/s`. What happens when you choose 4 significant figures? The original value in history stays the same.

> [!exercise] Convert a temperature difference %%re /10\\,\\Delta\{\}\^\{\\circ\}\\mathrm\{F\} \\approx 5\.555555556\\,\\Delta\{\}\^\{\\circ\}\\mathrm\{C\}/u%% %%optional%%
> The temperature rose by 10 °F. How much did it rise in degrees Celsius? Type `10 degF to degC` for the reading, then `10 deltaF to deltaC` for the change. Press Enter and click TeX (Copy LaTeX) beside the result for the change. Paste between two `$` signs on the empty line below. Look for Δ and the approximation sign in the equation.

## Optional · Use physical constants to find photon energy

> [!exercise] Open the constants %%event panel:constants%% %%optional%%
> Press Ctrl+Cmd+5 (Windows and Linux: Ctrl+Shift+5) for the Constants tab, and search for "planck", `hbar` or `k_B`.

> [!exercise] Insert constants %%re /h = 6\.62/%% %%re /c = 299/%% %%optional%%
> Put the cursor after "Given" below, search the constants for "planck" and click its arrow, then search for "speed of light" and press Enter.
> > [!tip]- Need different precision?
> > Expand a constant to inspect its units and uncertainty. Change the number of digits to insert and compare the results in [[Constants practice]].

Given 

> [!exercise] A photon's energy from constants %%re /E = \\frac\{h c\}\{\\lambda\} \\approx ?3\.97(?:3|29|28[89])\d*\s*\\times\s*10\^\{-19\}/%% %%optional%%
> This exercise gives you the Planck constant and the speed of light. Put the cursor after the last equals sign in the energy formula and press Cmd/Ctrl+Shift+E.
>
> > [!given]
> > $h = 6.62607015 \times 10^{-34}\,\mathrm{J\,s}$
> > $c = 299792458\,\mathrm{m/s}$

$\lambda = 500\,\mathrm{nm}$

$E = \frac{h c}{\lambda} =$

## Optional · See which values are available here

> [!exercise] Open variables and assumptions %%event panel:variables%% %%optional%%
> Press Ctrl+Cmd+8 (Ctrl+Shift+8 on Windows and Linux) to open Variables and Assumptions. Put the cursor in the photon energy formula and find $h$, $c$ and $\lambda$. Move below this prompt. The list drops $c$ and $\lambda$, and $h$ is the height from the start of the note again.

> [!exercise] The values of every problem %%opened Variables practice.md%% %%optional%%
> Open [[Variables practice]] and put the cursor in each of its five problems in turn, to see the list follow; in problem 4, switch the box to the whole file and back.
> > [!tip]- Find a matrix definition
> > Place the cursor inside the empty parentheses in problem 3. Hover over $A$ in Variables and Assumptions. Click ↵ to insert the name, then click the matrix to see where it was defined.

## Optional · Distinguish values, equations and checks

> [!exercise] An equation leaves a value as it was %%re /\\frac\{E\}\{m\} = ?0\.5/%% %%optional%%
> Below, $E$ is 1 J already and $x$ in $E = V(x)$ has no value, so it is an equation, which leaves $E$ as it was. Put the cursor after the last equals sign and press Cmd/Ctrl+Shift+E: it still uses $E = 1\,\mathrm{J}$.

$E = 1\,\mathrm{J}$, $m = 2\,\mathrm{kg}$, $V(x) = 4\,\mathrm{J} \cdot \left(x^2 - 1\right)^2$

$V(1) = 0\,\mathrm{J}$

$E = V(x)$

$\frac{E}{m} =$

> [!exercise] Write a check %%re /\\overset\{\?\}\{\\(?:le|ge)\}/u%% %%optional%%
> Write a check below: `$V(1) \overset{?}{\le} E$`. The Checks group of the Variables and Assumptions page marks it as holding.
>
> > [!given]
> > $E = 1\,\mathrm{J}$
> > $V(x) = 4\,\mathrm{J} \cdot \left(x^2 - 1\right)^2$

> [!exercise] Always a value %%re /E :=/%% %%optional%%
> Write `$E := 2\,\mathrm{J}$` below: `:=` always gives a value, whatever the right side uses.
