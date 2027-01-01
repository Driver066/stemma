## Same price for two 8-inch pizzas or one 12-inch pizza

Assume the same thickness and count the crust. The menu gives diameters, so halve them to get the radii.

> [!given] Radii in inches
> Small $a = 4$, large $b = 6$.

Divide the area of one large pizza by the total area of two small ones.

$$
R = \frac{\pi b^2}{2\pi a^2} = \frac{b^2}{2a^2} = 1.125
$$

**Order the large.** The large gives you 1.125 times the area of the two small pizzas combined. That’s 12.5% more pizza.

---

## Work it out in a blank note

Press Cmd/Ctrl+N and name the new note “Tonight’s order”. Choose Live Preview on the tab bar. Paste the next two boxes in order, leaving a blank line between them.

### 1. Give the radii names

```markdown
## Same price for two 8-inch pizzas or one 12-inch pizza

Assume the same thickness and count the crust. The menu gives diameters, so halve them to get the radii.

> [!given] Radii in inches
> Small $a = 4$, large $b = 6$.
```

The two `>` marks keep both radii in one Given callout. Each pair of `$` signs encloses an assignment. Stay in the same section so the next formula can use both values.

### 2. Cancel pi and let Stemma substitute

```markdown
Divide the area of one large pizza by the total area of two small ones.

$$
R = \frac{\pi b^2}{2\pi a^2} = \frac{b^2}{2a^2} =
$$
```

Give each `$$` its own line to display the equation. After `\frac`, the first pair of braces holds the numerator and the second holds the denominator. The `2` in the denominator counts the small pizzas. Keep it when you cancel `\pi`.

Put the cursor after the last equals sign and press Cmd/Ctrl+Shift+E. Stemma should fill in `1.125`. Leave a blank line below the equation and write your verdict.

```markdown
**Order the large.** The large gives you 1.125 times the area of the two small pizzas combined. That’s 12.5% more pizza.
```

### 3. See what the checker catches

Change `{2a^2}` to `{a^2}` and leave the first fraction alone. With step checking on, hover over the mark to compare the two values. Press Cmd/Ctrl+Z to undo. If you had counted only one small pizza from the start, the algebra could still check out. Read the question once more.

**Try a variation.** The shop upgrades both small pizzas to 9 inches. Change `a = 4` to `a = 4.5` and replace the final `= 1.125` with `\approx`. Put the cursor just after it and press Cmd/Ctrl+Shift+E again.

> [!tip]- Which order wins now?
> The ratio is about 0.8889. The large pizza has only about 89% of the combined area of the two small ones. Order two small pizzas and update the heading and verdict.

[[Worked example index]] · [[Exercises - Math and snippets]] · [[Exercises - Formula library and calculation]] · [[Exercises - Checking working]]
