Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". The place to answer is right below each exercise. The Exercises button at the right of the status bar shows how far this note is done. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

A body of mass $m = 2\,\mathrm{kg}$ falls from a height $h = 3\,\mathrm{m}$, with $g = 9.81\,\mathrm{m/s^2}$. This line comes before the first heading, so every section below can use these values.

## The formula library

> [!exercise] Open the formula library %%event panel:formulas%%
> Press Cmd+Shift+M (or View > Search Formulas…): the formula library opens in the right sidebar, with the cursor in its search box.

> [!exercise] Insert a formula %%re /K = \\frac\{1\}\{2\} ?m ?v\^\{2\}/%%
> Put the cursor on the empty line below, search the formula library for "kinetic energy", and click the insert arrow on the right.

> [!exercise] Replace the symbols with Tab %%re /U = 5 ?\\?,? ?g ?h/%% %%key leave-formula in Exercises - Formula library and calculation.md%%
> Put the cursor on the empty line below and insert "Potential energy" (its first form, $U = m g h$). Each symbol inserted is a tab stop: press Tab once to go from $U$ to $m$, type `5` to replace it, then press Esc to skip $g$ and $h$ and move the cursor past the formula.
> > [!tip]- Hint
> > Once inserted, $U$ is selected: typing would replace it. Tab goes to the next symbol, $m$.

> [!exercise] A formula of your own %%re /\[!formula\][^\n]*\n>[^\n]*\$/%%
> Start a formula of your own on the middle of the three blank lines below: first a line `> [!formula] Name`, then a line `> $$…$$` or `> $…$`. Then search the formula library for its name: it is under My notes.



> [!exercise] Bold vectors %%setting vectorNotation = "bold"%%
> Switch vectors to bold under Settings > Math, and insert a formula with a vector (such as "Newton's second law") to see the difference. You may switch back afterwards: the exercise is remembered.

## Working out

> [!exercise] Put in the values given %%re /U = m g h = ?58\.860*(?![\d.])/%% %%did evaluate-math%%
> Put the cursor after the equals sign below (before the closing `$`) and press Cmd+Shift+E.

$U = m g h =$

> [!exercise] With a root %%re /v = \\sqrt\{2 g h\} \\approx ?7\.672\d*(?![\d.])/%%
> In the same way, work out the speed at the ground.

$v = \sqrt{2 g h} =$

> [!exercise] An exact fraction %%re /\\frac\{1\}\{3\} \+ \\frac\{1\}\{6\} = \\frac\{1\}\{2\}/%%
> With only whole numbers and fractions, `=` gives the exact value. Put the cursor at the end and press Cmd+Shift+E.

$\frac{1}{3} + \frac{1}{6} =$

> [!exercise] A decimal %%re /\\frac\{1\}\{3\} \\approx 0\.33/%%
> Put the cursor after the existing `\approx` and before the last `$`. Press Cmd+Shift+E for a decimal.

$\frac{1}{3} \approx$

> [!exercise] Values of this section %%re /k = 4/%% %%re /F = k x = ?8/%%
> Write `$k = 4$` below, then `$F = k x =$`; `$x = 2$` is given already. Put the cursor after the last `=` and press Cmd+Shift+E.

$x = 2$

## The calculator and constants

> [!exercise] Open the calculator %%event panel:draft-calculator%%
> Press Ctrl+Opt+2 (Windows and Linux: Ctrl+Alt+Shift+2) for the Calculator tab of the right sidebar. Type `2sin(30) + √2` and press Enter, then `×3` and Enter: starting with an operator goes on from the last result.

> [!exercise] A calculation into the note %%re /\\frac\{1\}\{3\} \+ \\frac\{1\}\{6\} = \\frac\{1\}\{2\}/%%
> Work out `1/3 + 1/6` in the calculator. Put the cursor on the empty line below, point at that line of the calculator's history and click Insert into Note.

> [!exercise] Convert units %%re /65\\,\\mathrm\{mph\} = 29\.0576/u%%
> Work out `65 mph to m/s` in the calculator, then put it on the empty line below (Insert into Note).

> [!exercise] Copy three significant figures %%re /29\.1 m\/s/u%%
> Calculate `65 mph to m/s`. Open the arrow beside Copy Result, choose 3 significant figures and paste the result below.

> [!exercise] Convert a temperature difference %%re /10\\,\\Delta\{\}\^\{\\circ\}\\mathrm\{F\} \\approx 5\.555555556\\,\\Delta\{\}\^\{\\circ\}\\mathrm\{C\}/u%%
> The temperature rose by 10 °F. How much did it rise in degrees Celsius? Type `10 degF to degC` for the reading, then `10 deltaF to deltaC` for the change. Press Enter and click TeX (Copy LaTeX) beside the result for the change. Paste between two `$` signs on the empty line below. Look for Δ and the approximation sign in the equation.

> [!exercise] Open the constants %%event panel:constants%%
> Press Ctrl+Cmd+5 (Windows and Linux: Ctrl+Shift+5) for the Constants tab, and search for "planck", `hbar` or `k_B`.

> [!exercise] Insert constants %%re /h = 6\.62/%% %%re /c = 299/%%
> Put the cursor after "Given" below, search the constants for "planck" and click its arrow, then search for "speed of light" and press Enter.

Given 

> [!exercise] A photon's energy from constants %%re /E = \\frac\{h c\}\{\\lambda\} \\approx ?3\.97(?:3|29|28[89])\d*\s*\\times\s*10\^\{-19\}/%%
> This exercise gives you the Planck constant and the speed of light. Put the cursor after the last equals sign in the energy formula and press Cmd+Shift+E.
>
> > [!given]
> > $h = 6.62607015 \times 10^{-34}\,\mathrm{J\,s}$
> > $c = 299792458\,\mathrm{m/s}$

$\lambda = 500\,\mathrm{nm}$

$E = \frac{h c}{\lambda} =$

## Variables and assumptions

> [!exercise] Open variables and assumptions %%event panel:variables%%
> Press Ctrl+Cmd+8 (Ctrl+Shift+8 on Windows and Linux) to open Variables and Assumptions. Put the cursor in the photon energy formula and find $h$, $c$ and $\lambda$. Move below this prompt. The list drops $c$ and $\lambda$, and $h$ is the height from the start of the note again.

> [!exercise] The values of every problem %%opened Variables practice.md%%
> Open [[Variables practice]] and put the cursor in each of its five problems in turn, to see the list follow; in problem 4, switch the box to the whole file and back.

## Values, equations and checks

> [!exercise] An equation leaves a value as it was %%re /\\frac\{E\}\{m\} = ?0\.5/%%
> Below, $E$ is 1 J already and $x$ in $E = V(x)$ has no value, so it is an equation, which leaves $E$ as it was. Put the cursor after the last equals sign and press Cmd+Shift+E: it still uses $E = 1\,\mathrm{J}$.

$E = 1\,\mathrm{J}$, $m = 2\,\mathrm{kg}$, $V(x) = 4\,\mathrm{J} \cdot \left(x^2 - 1\right)^2$

$V(1) = 0\,\mathrm{J}$

$E = V(x)$

$\frac{E}{m} =$

> [!exercise] Write a check %%re /\\overset\{\?\}\{\\(?:le|ge)\}/u%%
> Write a check below: `$V(1) \overset{?}{\le} E$`. The Checks group of the Variables and Assumptions page marks it as holding.
>
> > [!given]
> > $E = 1\,\mathrm{J}$
> > $V(x) = 4\,\mathrm{J} \cdot \left(x^2 - 1\right)^2$

> [!exercise] Always a value %%re /E :=/%%
> Write `$E := 2\,\mathrm{J}$` below: `:=` always gives a value, whatever the right side uses.
