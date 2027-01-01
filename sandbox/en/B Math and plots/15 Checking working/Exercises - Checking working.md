## Find a missing term with a counterexample

In Live Preview, hover over a bar beside a display formula or a wavy line under inline math. Stemma skips steps it cannot read, so unmarked steps can still be wrong.

> [!exercise] Fix a step %%step a = (b + c)^2%%
> The first equals sign introduces the expression. The second is the step to check. Hover over the last step to see values that make the sides differ. Add the missing term in any order.
> > [!tip]- Hint
> > Try setting both b and c to 1. Write the square as a product of two brackets and count the cross terms.

$$
a = (b + c)^2 = b^2 + c^2
$$

> [!exercise] Check a value solved for %%re /v = 2\.(?:309\d*|31)(?![\d.])/%%
> Stemma substitutes the value after `\implies` back into the equation. Use the given mass to recalculate the speed and correct the value below.
> > [!tip]- How do I calculate it?
> > On another line in this answer, type `$\sqrt{2 \cdot 8 / 3} =$` and press Cmd/Ctrl+Shift+E just before the final `$`. Round the speed to two decimal places.

> [!given]
> $M = 3\,\mathrm{kg}$

$$
8\,\mathrm{J} = \frac{1}{2} M v^2 \implies v = 3\,\mathrm{m/s}
$$

## Optional · Ignore, resume or add a condition

> [!exercise] Ignore one %%re /%{2}nocheck%{2}/%% %%optional%%
> Hover over the red-tinted momentum formula to see what went wrong. To keep it for now, click Ignore on the card. Check that the tint and underline disappear.
> Move the cursor away to see the gray icon that lets you resume checking.

The momentum is $p = mv = 2mv$.

> [!exercise] Assume positive %%re /x > 0/%% %%optional%%
> Try substituting −1 in the formula below. Click the orange formula, hover over the wavy line in the source and choose Assume positive. What changed in this exercise’s Given block? Is the warning still there?
> > [!tip]- Why use Given?
> > For real numbers, $\sqrt{x^2}=|x|$. Mentioning $x>0$ in the prompt just describes it. A Given block sets the assumption for this exercise.

> [!given]
> $x \in \mathbb{R}$

$$
y = \sqrt{x^2} = x
$$

> [!exercise] Resume checking %%not-re /%{2}nocheck%{2}/%% %%step r = 3t + t%% %%optional%%
> The formula below was ignored. Hover over Ignored on the left, then click it and choose Resume checking. Once the error reappears, change the last term to `4t`.

%%nocheck%%
$$
r = 3t + t = 5t
$$

> [!exercise] Make it a definition %%re /k := 2/%% %%optional%%
> `:=` makes a definition, which is not checked and shows as ≔. Change `k = 2` below to `k := 2`.
> > [!tip]- Try defining a function
> > In one section of [[Homework sample]], add the formulas `f(x) = 2x + 3` and `f(5) = 11`. Check why the second is marked and change 11 to 13.

$k = 2$

## Optional · Checking units

Units follow the calculation. Both exercises share the unit of mass. Each has its own remaining assumptions.

> [!given] For both exercises
> $[m] = \mathrm{kg}$

> [!exercise] Units that differ %%re /m v\^2 \+ m ?g ?h/%% %%optional%%
> Kinetic energy is in joules, but `mg` is in newtons. Add the missing height so the two terms have the same units.

> [!given]
> $[v] = \mathrm{m/s}$, $[g] = \mathrm{m/s^2}$, $[h] = \mathrm{m}$

$$
E = \frac12 m v^2 + mg
$$

> [!exercise] Units of your own %%re /\[F\] = /%% %%re /F = m ?a/%% %%optional%%
> Write `$[F] = \mathrm{N}$` and `$[a] = \mathrm{m/s^2}$` below, then `$F = m a$`: with the mass unit given at the start of this section the units agree, and nothing is marked. Change $[F]$ to `\mathrm{J}` to see what happens, then change it back.
> > [!tip]- Check a derivative
> > Find the pendulum derivatives in Problem 3 of [[Homework sample]]. Which one lost a minus sign? Stemma checks derivatives it can evaluate.

## Optional · The problems panel

> [!exercise] Open the problems panel %%event panel:problems%% %%optional%%
> Press Ctrl+Cmd+9 (Windows and Linux: Ctrl+Shift+9) for the Problems tab of the right sidebar: everything marked in this note is listed; click one to go there. Tick Notes to see the hints too.
> Click ⓘ beside the title to see which checks report here. Errors are red and warnings orange.

> [!exercise] Every open file %%opened Problems panel sample.md%% %%optional%%
> Open [[Problems panel sample]] and choose Open files at the top of the problems panel: the problems of both notes are listed, by file.
> > [!tip]- Before submitting
> > From [[Homework sample]], choose File > Export to PDF… and click Show Problems to return to the panel. You can still export with unresolved issues.

## Optional · English spelling and grammar

Harper checks English locally. Red indicates spelling and blue indicates grammar. Read the context before choosing a suggestion. If you see no marks, check Settings > Spelling and grammar.

> [!exercise] Fix a spelling %%has This experiment%% %%optional%%
> "experment" below has a red wavy line: point at it and click the suggested "experiment".

This experment shows how the pendulum swings.

> [!exercise] Compare suggestions in context %%has The model fits.%% %%optional%%
> Hover over “modle” below. Find the word for a mathematical model in the three previews. Click its row, or select it with the arrow keys and press Enter.

The modle fits.

> [!exercise] See more suggestions %%has It is unique.%% %%optional%%
> Hover over “very unique” below and click **More suggestions**. Click the row that appears in its place to keep “unique” and remove “very”.

It is very unique.

> [!exercise] Add to the dictionary %%setting-has spellWords decsent%% %%optional%%
> Your dictionary applies to every note. Check for `decsent` in Settings > Spelling and grammar > My dictionary. If it’s missing, right-click it in [[Spelling and grammar sample]] to add it. Once the exercise passes, remove just the line you added.

> [!exercise] Fix a comment in a code block %%has # Calculate the average using mean(values)%% %%optional%%
> Use the suggestion on the red underline to change "avergae" to "average" in the comment below. Keep the call to `mean(values)` as it is.

```python
from statistics import mean

values = [1, 2, 3]
# Calculate the avergae using mean(values)
print(mean(values))
```

> [!exercise] Spelling in code comments %%opened spelling_sample.py%% %%optional%%
> Open [[spelling_sample.py]]: "windw" and "lastt" in its comments are marked, but "averge", used as a name in the code, is not.
> > [!tip]- Try a notebook
> > Copy the last fenced Python block from [[Spelling and grammar sample]] into a Markdown cell and its three lines into a code cell. Compare their entries in Problems.

## Optional · Exact values and givens

> [!exercise] Add decimals %%step a = 0.1 + 0.2%% %%optional%%
> Replace the last number with the exact sum.
> Finite decimals can be compared exactly. Use `\approx` when you mean an approximation.

$a = 0.1 + 0.2 = 0.4$

> [!exercise] Use the sign of a variable %%step y = \sqrt{t^2}%% %%optional%%
> Fix the last step using the given sign of $t$.
>
> > [!given]
> > $t > 0$

$y = \sqrt{t^2} = -t$

## Optional · Mixed languages

> [!exercise] Check a mixed paragraph %%has We have two names for the same place.%% %%optional%%
> Follow the blue underline to fix the verb in the English sentence. Keep the quotation as spoken.
> Complete English sentences also get grammar checks. English phrases in Chinese text get spelling checks only.

作者补充。We has two names for the same place. 受访者说“We has two names.”
