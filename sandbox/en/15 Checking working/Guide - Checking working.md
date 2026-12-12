Stemma checks your working as you write it: steps whose two sides are not equal and formulas whose units do not agree are marked. It only marks what it can read and skips everything else, so a step that is not marked is not proven right.

## Step by step

In a chain `a = b = c = d`, the first `=` states something and each `=` after it is a step. Stemma puts random values in for the symbols, both positive and negative, and sees whether the two sides of each step agree. What was written earlier as `x = …` (or `x := …`, or a number as `x \approx 9.8`) is put in, so later working can use earlier results. By default that is what the same section wrote, with what the headings above it and the lines before the first heading wrote; Values to use under Settings > Math can make it the whole file.

1. Open [[Homework sample]]. Problem 1 has three marks: a bar on the left of a block of math, a wavy line under inline math.
2. In the source, put the cursor on a marked step and hover over the wavy line: it says why, with values where the two sides differ.
3. Click **Ignore**: `%%nocheck%%` is written after the math, and it is not checked again.
4. The step $\sqrt{x^2} = x$ is orange: it only holds for positive x. Click **Assume positive** and $x > 0$ goes into the problem's Given callout.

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

The **Problems** tab of the right sidebar (a circle with an exclamation mark; Ctrl+Cmd+8, on Windows and Linux Ctrl+Shift+8) lists together what the step check, the unit check, the chemistry check, the code checkers and LaTeX builds find.

7. Open [[Homework sample]], then the Problems tab of the right sidebar: the steps marked in it are all listed, red for errors and orange for warnings, each with the check that found it and its line. The number at the corner of the tab's icon and the count in the status bar are the same number.
8. Click one: the editor goes to that step and selects it.
9. Open [[Problems panel sample]] too, and choose **Open files** at the top of the panel: the problems of both notes are listed by file, the one in front first. The problems panel sample has a wrong step, an unbalanced chemical equation (orange), and, with pyright installed, a misspelled name in its code.
10. Tick **Notes**: gray hints are listed as well, such as "looks like a definition", and why a step was not checked.
11. In [[Homework sample]], choose File > Export to PDF…: the top of the dialog says the note still has errors and which checks found them. **Show Problems** goes back to the panel; the note can also be exported as it is.

## Turning it off

Under Settings > Math > Checking, **Check the working step by step** and **Check units** turn the two checks off one by one. **Values to use** there is shared with working out math (Cmd/Ctrl+Shift+E) and symbolic math.
