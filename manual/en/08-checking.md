# Checking working

Stemma checks your working as you write it: steps whose two sides are not equal, and math whose units do not fit, are marked. It marks only what it understands and skips the rest, so an unmarked step is not proven right.

## Step by step

In a chain `a = b = c = d`, the first `=` states something and each `=` after it is a step. Stemma puts random values in for the symbols, positive and negative, and sees whether the two sides of each step agree. What was written earlier as `x = …` is put in, so later working can use earlier results. By default that is what the same section wrote (the same heading, the headings above it, and what comes before the first heading); Values to use under Settings > Math can make it the whole note.

- Display math with a mistake gets a bar on its left, inline math a wavy underline.
- Rest the mouse on the mark to see why, such as what each side came to for which values.
- Click Ignore: `%%nocheck%%` is written after the math, and it is not checked again.
- An orange mark means the step holds only sometimes, as $\sqrt{x^2} = x$ holds only for positive $x$. Click Assume positive to add $x > 0$ to the problem's givens.
- With SymPy installed, a step is checked exactly with SymPy before it is marked as unequal, and what SymPy proves equal is not marked.

## Derivatives

Derivatives in a step are worked out before it is checked, so Lagrangian and Hamiltonian working can be checked too:

- `\frac{d}{dx}`, `\frac{d^2 y}{dt^2}` and partial derivatives `\frac{\partial L}{\partial \theta}`, taken of what the section wrote earlier, as `L = …`.
- Dots are time derivatives: `\dot x`, `\ddot x`. Under `\frac{\partial}{\partial \dot\theta}`, $\theta$ and $\dot\theta$ count as separate variables; under `\frac{d}{dt}`, the derivative of $\theta$ is $\dot\theta$.
- Coordinate unit vectors such as $\hat r$, $\hat\theta$, $\hat\phi$ are taken at right angles to each other.
- A derivative is skipped when the note does not say enough to work it out, such as a function nothing defines or a unit vector that turns.

Also read: `\hbar`, `\sin^{-1}` as arcsin, and units written as words, as `6.00\ \text{cm}`.

## What is not checked

A step that numbers cannot be put into is skipped: one with derivatives Stemma cannot work out, sums, limits, a function it does not know, or two sides in different symbols that nothing earlier relates. Rest the mouse on such math to see why it was skipped. Math with the imaginary unit $i$ is not checked yet.

## Givens and definitions

- Math in a `> [!given]` callout is what the problem gives, and is not checked.
- `:=` marks a definition, shown as ≔, and is not checked. An `x = …` that looks like a definition gets a faint hint; Make definition turns it into `:=`.
- After a range such as $x > 0$ or $0 < \theta < \pi/2$, only values in the range are tried.
- A number given as approximate, as $g \approx 9.8$, is used too; steps that use it only need to hold as closely as it is written.

## Units

Give symbols units and Stemma checks the units too:

| Written | Means |
| --- | --- |
| `$[m] = \mathrm{kg}$` | m is in kg |
| `$[v] = [u] = \mathrm{m/s}$` | Several symbols at once |
| `$[F] = MLT^{-2}$` | In dimension letters |
| `$g = 9.8\,\mathrm{m/s^2}$` | A value with its unit |

Symbols defined from these get their units on their own: after `$p = mv$`, p is in kg·m/s.

Marked are:

- two sides of an equation in different units;
- quantities in different units added together;
- a quantity with units inside sin, ln or an exponent;
- a symbol whose units change (most likely one letter used for two quantities).

## Turning it off

Under Settings > Math, Checking has a switch for steps and one for units, and Values to use, which the checks share with working out math and symbolic math.
