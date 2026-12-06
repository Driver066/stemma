# Checking working

Stemma checks your working as you write it: steps whose two sides are not equal, and math whose units do not fit, are marked. It marks only what it understands and skips the rest, so an unmarked step is not proven right.

## Step by step

In a chain `a = b = c = d`, the first `=` states something and each `=` after it is a step. Stemma puts random values in for the symbols, positive and negative, and sees whether the two sides of each step agree. What the same section (under the same heading) wrote earlier as `x = …` is put in, so later working can use earlier results.

- Display math with a mistake gets a bar on its left, inline math a wavy underline.
- Rest the mouse on the mark to see why, such as what each side came to for which values.
- Click Ignore: `%%nocheck%%` is written after the math, and it is not checked again.
- An orange mark means the step holds only sometimes, as $\sqrt{x^2} = x$ holds only for positive $x$. Click Assume positive to add $x > 0$ to the problem's givens.
- With SymPy installed, a step is checked exactly with SymPy before it is marked as unequal, and what SymPy proves equal is not marked.

## What is not checked

A step that numbers cannot be put into is skipped: one with derivatives Stemma cannot work out, sums, limits, a function it does not know, or two sides in different symbols that nothing earlier relates. Rest the mouse on such math to see why it was skipped. Math with the imaginary unit $i$ is not checked yet.

## Givens and definitions

- Math in a `> [!given]` callout is what the problem gives, and is not checked.
- `:=` marks a definition, shown as ≔, and is not checked. An `x = …` that looks like a definition gets a faint hint; Make definition turns it into `:=`.
- After a range such as $x > 0$ or $0 < \theta < \pi/2$, only values in the range are tried.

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

Turn off Check the working step by step under Settings > Math, and neither steps nor units are checked.
