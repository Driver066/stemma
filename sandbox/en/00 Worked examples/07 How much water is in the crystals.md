## How much water can 2.50 g of blue crystals lose?

Assume copper sulfate pentahydrate loses all its water of crystallization, leaving anhydrous copper sulfate.

$\ce{CuSO4*5H2O -> CuSO4 + 5H2O}$

| Per mole of crystals | Mass / g |
| --- | --- |
| Whole crystals | 249.677 |
| Water in the crystals | 90.075 |
| Anhydrous salt left behind | 159.602 |

The mass fraction of water is $\frac{5\times18.015}{249.677} \approx 0.3608$, or **36.08%**. The sample contains about **0.902 g** of water.

---

## Make a calculation card from a blank note

### 1. Find the missing atoms

Press Cmd/Ctrl+N, type `Crystal water.md` and press Enter. Type these two paragraphs in Plain Source. Leave the coefficient of water on the right blank for now.

```markdown
## How much water can 2.50 g of blue crystals lose?

$\ce{CuSO4*5H2O -> CuSO4 + H2O}$
```

Switch to Live Preview. The asterisk in the hydrate becomes a centered dot, and `->` becomes an arrow. Hover over the yellow underline. There are ten hydrogen atoms on the left and only two on the right. Click **Balance** and look for a 5 before the water on the right. If equation checking is off, add `5` before the last `H2O` yourself.

### 2. Count five moles of water

Hover over the hydrate, water and dry salt in turn to see their molar masses. One mole of water weighs 18.015 g. Each mole of crystals contains five moles of water, so enter 90.075 g in the table. Leave a blank line after the equation and type the following.

```markdown
| Per mole of crystals | Mass / g |
| --- | --- |
| Whole crystals | 249.677 |
| Water in the crystals | 90.075 |
| Anhydrous salt left behind | 159.602 |
```

Add the last two entries. They should give the first value, 249.677 g.

### 3. Calculate the fraction and the mass

Type both lines below the table with a blank line between them. Place the cursor after `\approx` and before the closing `$` on the first line. Press Cmd/Ctrl+Shift+E and repeat on the second line.

```markdown
$\frac{5\times18.015}{249.677} \approx$

$2.50 \times \frac{5\times18.015}{249.677} \approx$
```

Multiply the first decimal by 100 to get a percentage. The second line uses the full fraction and the sample mass. Round the result to three significant figures to get 0.902 g.

**Try a variation.** Change `2.50` on the second line to `5.00`, delete the previous result and run the calculation again.

> [!tip]- Which number changed?
> The crystals contain about 1.80 g of water. Their composition is the same, so the mass fraction remains 36.08%.

[[Worked example index]] · [[Exercises - Chemistry]] · [[Exercises - Tables]] · [[Exercises - Formula library and calculation]]
