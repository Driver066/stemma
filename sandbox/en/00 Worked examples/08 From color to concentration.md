## How much dye is in a blue drink?

Dilute 10.0 mL of the drink with water to a final volume of 50.0 mL. These simulated readings use the same wavelength and path length for the standards and diluted drink A.

```calibration
x: Blue dye (mg/L)
y: Absorbance
0, 0.011
1, 0.128
2, 0.252
3, 0.368
4, 0.491
sample A: 0.308, 0.310, 0.312
```

The mean of the three absorbance readings is 0.310, placing the diluted sample between 2 and 3 mg/L. Multiplying by the dilution factor gives **12.5 mg/L** of dye in the original drink.

$$\frac{0.310-0.010}{0.120}\times\frac{50}{10}=12.5$$

---

## Build a report from a blank note

### 1. Set the scale with known concentrations

Press Cmd/Ctrl+N, type `Dye in a drink.md` and press Enter. Choose Plain Source. Type the contents of the box, including the three backticks at each end. The two labels name the axes. Each pair gives concentration first and absorbance second. The first pair is a blank with no dye.

````markdown
```calibration
x: Blue dye (mg/L)
y: Absorbance
0, 0.011
1, 0.128
2, 0.252
3, 0.368
4, 0.491
```
````

Switch to Live Preview and move the cursor outside the block. Look for five standard points. Read the fitted line first. Each extra 1 mg/L adds about 0.120 to absorbance. At zero concentration, the line still has an intercept of about 0.010.

### 2. Add three readings of one sample

Return to Plain Source. Insert this line **before** the closing three backticks. Keeping all three readings on one line tells Stemma to average them.

```text
sample A: 0.308, 0.310, 0.312
```

In Live Preview, find row A below the graph. Check for `k = 3` and a concentration near 2.50 mg/L. The ± gives the standard uncertainty. This concentration applies to the diluted sample.

### 3. Recover the original concentration

Start a paragraph outside the block. Subtract the intercept and divide by the slope. Then multiply by the ratio of final volume to sample volume.

```markdown
$$\frac{0.310-0.010}{0.120}\times\frac{50}{10}=$$
```

Put the cursor after the equals sign and before the two closing `$` signs. Press Cmd/Ctrl+Shift+E. If you get 2.5, check for the final volume ratio. Write the conclusion with units of mg/L under the equation.

**Try a variation.** Add `sample B: 0.430` on a new line under A inside the block. B has the same dilution factor as A. Estimate its concentration from the graph. Then change 0.310 to 0.430 in the equation, delete the old result and calculate again.

> [!tip]- Check the two concentrations for B
> The diluted sample contains 3.50 mg/L and the original drink about 17.5 mg/L. If you see only one sample point, check that B starts a new line.

[[Worked example index]] · [[Exercises - Chemistry]] · [[Exercises - Formula library and calculation]]
