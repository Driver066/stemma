Stemma checks your working as you write it: steps whose two sides are not equal and formulas whose units do not agree are marked. It only marks what it can read and skips everything else, so a step that is not marked is not proven right.

## Step by step

In a symbolic chain `a = b = c = d`, the first `=` states something and each `=` after it is a step. Stemma puts random values in for the symbols, both positive and negative, and sees whether the two sides of each step agree. What was written earlier as `x = …` (or `x := …`, or a number as `x \approx 9.8`) is put in, so later working can use earlier results. By default that is what the same section wrote, with what the headings above it and the lines before the first heading wrote; Values to use under Settings > Math can make it the whole file.

For arithmetic with numbers alone, Stemma also checks the first `=`. It compares fractions, finite decimals and integer powers exactly, so it flags `7 + 5 = 13` and `0.1 + 0.2 = 0.4`. Use `\approx` for rounded answers such as `1/3 \approx 0.33`. It also checks conversions such as `1\mathrm{m} = 100\mathrm{cm}`. Calculations with units and notes with `sigfigs: true` still allow for rounding.

Try writing `f(x) = 2x + 3` in a formula, followed by `f(5) = 11` in the same section. Hover over the marked value to see what the formula gives. Replace `11` with `13`.

1. Open [[Homework sample]] and find the three marks in Problem 1. Two display formulas have a bar on the left. The inline momentum formula has a light red tint and a red wavy underline.
2. Hover over the momentum formula to see which values make the two sides differ.
3. Click **Ignore** in the top right of the card. Stemma adds `%%nocheck%%` after the formula and skips it from then on.
4. The step $\sqrt{x^2} = x$ is orange because it fails for negative $x$. Click **Assume positive** to add $x > 0$ to the problem’s Given callout.

Some ways physics working is often written are checked too: a value solved for after `\implies` is put back into the equation before it (with $v = \pm 4$, both signs must hold); a step whose sides both start with `\pm` is compared without it; and a function the section defines, worked out at a value with a unit, as $V(x_0) = 0\,\mathrm{J}$. [[Exercises - Checking working]] has one to try, Check a value solved for.

Move the cursor away from the ignored momentum formula. Hover over the gray icon at its end, then click it and choose **Resume checking**. For display math, click **Ignored** on the left.

## Given and definitions

- A `> [!given]` callout at the start of a problem holds what it is given: the math in it is taken as known, not checked.
- `:=` marks a definition and shows as ≔, in PDF too. An `x = …` that looks like a definition gets a faint hint; **Make definition** turns it into `:=`.
- A range written earlier, as $x > 0$ or $0 < \theta < \pi/2$, keeps the values tried inside it.

## Units

Once symbols have units, Stemma checks units too:

- `$[m] = \mathrm{kg}$`, `$[v] = [u] = \mathrm{m/s}$`, or with letters for dimensions, `$[F] = MLT^{-2}$`.
- A value with a unit counts: `$g = 9.8\,\mathrm{m/s^2}$`.
- A symbol defined from those takes its unit: after `$p = mv$`, p is in kg·m/s.

It marks two sides with different units, things of different units added together, a unit inside sin, ln or an exponent, and a symbol whose unit changes (most likely one letter used for two things).

5. Look at Problem 2 of [[Homework sample]]: $E = \frac12 mv^2 + mg$ is marked, since J and N cannot be added.

## Derivatives

Derivatives are worked out before a step is checked: partial derivatives of a Lagrangian, `\frac{d}{dt}` of what the section wrote earlier, with dots as time derivatives.

6. Look at Problem 3 of [[Homework sample]]: the pendulum's $\partial L/\partial\dot\theta$ and $\frac{d}{dt}(ml^2\dot\theta)$ are not marked, and $\partial L/\partial\theta = mgl\sin\theta$ is, since it has lost its minus sign.

A derivative is skipped when the note does not say enough to work it out, such as a function nothing defines.

With SymPy installed (see [[Guide - Symbolic math]]), a step is compared exactly by SymPy before it is marked unequal, and one it proves right is not marked.

## The problems panel

Click **ⓘ** next to Problems to see which checks report here. Press Esc to close the popover and try these steps.

The **Problems** tab of the right sidebar (a circle with an exclamation mark; Ctrl+Cmd+9, on Windows and Linux Ctrl+Shift+9) lists together what the step check, the unit check, the chemistry check, the spelling and grammar check, the code checkers and LaTeX builds find.

7. Open [[Homework sample]], then the Problems tab of the right sidebar: the steps marked in it are all listed, red for errors and orange for warnings, each with the check that found it and its line. The number at the corner of the tab's icon and the count in the status bar are the same number.
8. Click one: the editor goes to that step and selects it.
9. Open [[Problems panel sample]] too, and choose **Open files** at the top of the panel: the problems of both notes are listed by file, the one in front first. The problems panel sample has a wrong step, an unbalanced chemical equation (orange), and, with pyright installed, a misspelled name in its code.
10. Tick **Notes**: gray hints are listed as well, such as "looks like a definition", and why a step was not checked.
11. In [[Homework sample]], choose File > Export to PDF…: the top of the dialog says the note still has errors and which checks found them. **Show Problems** goes back to the panel; the note can also be exported as it is.

## English spelling and grammar

Stemma also checks English spelling and grammar, on your computer with Harper and without going online: misspelled words get a red wavy line, grammar mistakes a blue one, and both are listed in the problems panel. Chinese is never checked, nor math, inline code or links. In mixed paragraphs, short English phrases get spelling checks. Complete English sentences starting with a capital and ending in punctuation also get grammar checks. Paired quotations, block quotes and entries under headings such as References and Works Cited are skipped.

12. Open [[Spelling and grammar sample]]: under the first heading, "experment" is red, and "has" and "a" are blue. In the paragraph with Chinese, only "decsent" is marked; the Chinese, Sylow and Noether are not. Nothing under "What is not checked" is marked, though its math, code and link hold misspellings. Under "Words of science", adjoint, Lipschitz, Sturm, indicial, monic, equalities, Thm, iff, RREF, det and the rest are not marked; only the slip "adjiont" is.
13. Point at the red wavy line under "experment". In the red Spelling card, compare the suggestions in context. Click the row with "experiment".
14. Right-click "decsent": the menu starts with the suggestions, then Add "decsent" to Dictionary. Add it: the mark goes, here and in every note. Settings > Spelling and grammar > My dictionary now lists it; delete the line there to take it out again.
15. Point at the blue wavy line under "has". The blue Grammar icon appears above the explanation and a preview of “has → have”. Click **Turn off this kind** to stop seeing these suggestions. To restore them, click Turn back on under Suggestions turned off in the same settings.
16. Look at the Python block at the end of the sample. Only "speling" in the first comment is marked. Stemma skips `#np.mean(x)` and the same typo in the string. Copy the whole block, including the opening and closing fences, into a notebook text cell. Copy just the three lines inside into a code cell. The Problems panel lists one spelling issue for each cell.
17. Open `spelling_sample.py` in this folder: in its comments, "windw" and "lastt" are marked, but "averge" and "valuez" are not, since the code uses them as names; the string and the commented-out line of code are not checked.

## Turning it off

Under Settings > Math > Checking, **Check the working step by step** and **Check units** turn the two checks off one by one. **Values to use** there is shared with working out math (Cmd/Ctrl+Shift+E) and symbolic math.

Under Settings > Spelling and grammar, **Check spelling**, **Check grammar** and **Check comments in code** turn off one by one, and **Spelling** chooses American (the default), British or another English.
