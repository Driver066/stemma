Each exercise says "To do" beside its title. Once you have done what it asks, that turns into "✓ Done". In Live Preview, look for a bar to the left of display math or a light tint and wavy underline on inline math. Hover over a marked formula to see why. The keys are a Mac's. On Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Checking step by step

> [!exercise] Fix a step %%step a = (b + c)^2%%
> Hover over the marked last step to see which values make the two sides differ. Add the missing term to the expansion. The terms can go in any order.

$$
a = (b + c)^2 = b^2 + c^2
$$

> [!exercise] Check a value solved for %%re /v = 2\.(?:309\d*|31)(?![\d.])/%%
> A $v$ solved for after `\implies` is put back into the equation before it. The $v$ below is worked out wrong and marked: work it out again from the given $M$ (Shift+Cmd+E lets Stemma do it) and fix it.

> [!given]
> $M = 3\,\mathrm{kg}$

$$
8\,\mathrm{J} = \frac{1}{2} M v^2 \implies v = 3\,\mathrm{m/s}
$$

> [!exercise] Ignore one %%re /%{2}nocheck%{2}/%%
> Hover over the red-tinted momentum formula to see what went wrong. To keep it for now, click Ignore on the card. Check that the tint and underline disappear.

The momentum is $p = mv = 2mv$.

> [!exercise] Assume positive %%re /x > 0/%%
> For real $x$, $\sqrt{x^2} = |x|$, so $\sqrt{x^2} = x$ holds for $x \ge 0$. Mentioning $x > 0$ here leaves the answer unconstrained. Click the orange-marked formula below, hover over the wavy line in the source and click Assume positive. Check that $x > 0$ appears in this exercise’s Given and the orange mark disappears.

> [!given]
> $x \in \mathbb{R}$

$$
y = \sqrt{x^2} = x
$$

> [!exercise] Resume checking %%not-re /%{2}nocheck%{2}/%% %%step r = 3t + t%%
> The formula below was ignored. Hover over Ignored on the left, then click it and choose Resume checking. Once the error reappears, change the last term to `4t`.

%%nocheck%%
$$
r = 3t + t = 5t
$$

> [!exercise] Make it a definition %%re /k := 2/%%
> `:=` makes a definition, which is not checked and shows as ≔. Change `k = 2` below to `k := 2`.

$k = 2$

## Checking units

> [!given] For both exercises
> $[m] = \mathrm{kg}$

> [!exercise] Units that differ %%re /m v\^2 \+ m ?g ?h/%%
> The Given has the units, and $E$ below is marked, as J and N cannot be added. Put in the missing $h$.

> [!given]
> $[v] = \mathrm{m/s}$, $[g] = \mathrm{m/s^2}$, $[h] = \mathrm{m}$

$$
E = \frac12 m v^2 + mg
$$

> [!exercise] Units of your own %%re /\[F\] = /%% %%re /F = m ?a/%%
> Write `$[F] = \mathrm{N}$` and `$[a] = \mathrm{m/s^2}$` below, then `$F = m a$`: with the mass unit given at the start of this section the units agree, and nothing is marked. Change $[F]$ to `\mathrm{J}` to see what happens, then change it back.

## The problems panel

> [!exercise] Open the problems panel %%event panel:problems%%
> Press Ctrl+Cmd+9 (Windows and Linux: Ctrl+Shift+9) for the Problems tab of the right sidebar: everything marked in this note is listed; click one to go there. Tick Hints to see the gray hints too.

> [!exercise] Every open file %%opened Problems panel sample.md%%
> Open [[Problems panel sample]] and choose Open files at the top of the problems panel: the problems of both notes are listed, by file.

## English spelling and grammar

> [!exercise] Fix a spelling %%has This experiment%%
> "experment" below has a red wavy line: point at it and click the suggested "experiment".

This experment shows how the pendulum swings.

> [!exercise] Compare suggestions in context %%has The model fits.%%
> Hover over “modle” below. Find the word for a mathematical model in the three previews. Click its row, or select it with the arrow keys and press Enter.

The modle fits.

> [!exercise] See more suggestions %%has It is unique.%%
> Hover over “very unique” below and click **More suggestions**. Click the row that appears in its place to keep “unique” and remove “very”.

It is very unique.

> [!exercise] Add to the dictionary %%setting-has spellWords decsent%%
> In [[Spelling and grammar sample]], right-click "decsent" > Add "decsent" to Dictionary. You can find it under Settings > Spelling and grammar > My dictionary. Delete that line to remove the word.

> [!exercise] Fix a comment in a code block %%has # Calculate the average using mean(values)%%
> Use the suggestion on the red underline to change "avergae" to "average" in the comment below. Keep the call to `mean(values)` as it is.

```python
from statistics import mean

values = [1, 2, 3]
# Calculate the avergae using mean(values)
print(mean(values))
```

> [!exercise] Spelling in code comments %%opened spelling_sample.py%%
> Open [[spelling_sample.py]]: "windw" and "lastt" in its comments are marked, but "averge", used as a name in the code, is not.

## Exact values and givens

> [!exercise] Add decimals %%step a = 0.1 + 0.2%%
> Replace the last number with the exact sum.

$a = 0.1 + 0.2 = 0.4$

> [!exercise] Use the sign of a variable %%step y = \sqrt{t^2}%%
> Fix the last step using the given sign of $t$.
>
> > [!given]
> > $t > 0$

$y = \sqrt{t^2} = -t$

> [!exercise] Check a mixed paragraph %%has We have two names for the same place.%%
> Follow the blue underline to fix the verb in the English sentence. Keep the quotation as spoken.

作者补充。We has two names for the same place. 受访者说“We has two names.”
