## Will the indicator light up after 2.3 seconds?

Suppose the indicator turns on when the capacitor voltage reaches 90% of the supply voltage, and its sensor draws no current. With a 6 V supply the threshold is **5.4 V**.

```lab rc
{"version":1,
"setup":{"kind":"rc","source":6,"resistance":10,"capacitance":100,"charging":true,"initial":0,"time":2.3},
"records":[{"kind":"rc","source":6,"resistance":10,"capacitance":100,"charging":true,"initial":0,"time":1},
{"kind":"rc","source":6,"resistance":10,"capacitance":100,"charging":true,"initial":0,"time":2.3},
{"kind":"rc","source":6,"resistance":10,"capacitance":100,"charging":true,"initial":0,"time":2.4}]}
```

In Live Preview, click the circular arrows on the second and third measurements. Compare the voltage on the blue trace. At 2.3 s the voltage is only 5.3984 V, just short of the threshold. By 2.4 s it has reached 5.4557 V.

**Prediction.** A 10 kΩ resistor and 100 μF capacitor give a time constant of $\tau = RC = 1\,\mathrm{s}$. The horizontal axis shows seconds and the vertical axis shows volts. The indicator turns on where the curve crosses the horizontal line.

```plot
y = 6(1-e^{-x})
y = 5.4
x \in [0, 5]
y \in [0, 6.5]
```

One tenth of the voltage gap remains, so $e^{-t/\tau}=0.1$. Solving gives $t=\tau\ln 10\approx 2.303\,\mathrm{s}$, right between our two measurements.

---

## Run a comparison from a blank note

### 1. Draw the threshold

Press Cmd/Ctrl+N, type `Indicator delay.md` and press Enter. Choose Plain Source. Type both blocks below, including the three backticks at each end. Leave the first block empty so Stemma loads the default circuit. In the second, enter the charging curve, the threshold and the ranges for both axes.

````markdown
```lab rc
```

```plot
y = 6(1-e^{-x})
y = 5.4
x \in [0, 5]
y \in [0, 6.5]
```
````

Switch to Live Preview and move the cursor outside both blocks. Check the supply, resistance and capacitance on the circuit. On the graph below it, estimate the horizontal coordinate of the crossing.

### 2. Record a point on each side

1. Click **Charge from zero**, **1 τ** and **Record**. At 1 s the voltage is about 3.79 V.
2. On the traces in the lab, drag the time cursor close to 2.3 s and click **Record**. Repeat near 2.4 s. For exact readings, Tab to the traces and press Home. Each press of → advances by 0.1 τ. Press it 23 times and click **Record**. Focus the traces again, advance once and click **Record**.
3. Click **Insert Markdown table** and check the time and capacitor voltage columns. With four decimal places, you can see that 5.3984 V falls short. Rounding to one decimal place would make the indicator seem to turn on too early.

### 3. Explain the readings

Type these two lines below the table. On the second line, put the cursor after `\approx` and before the closing `$`. Press Cmd/Ctrl+Shift+E to calculate how many time constants it takes. Each time constant here is 1 s.

```markdown
$e^{-t/\tau}=0.1$

$\ln 10 \approx$
```

**Try a variation.** Change the lab resistance to 20 kΩ. In the `plot` block, replace the exponent `-x` with `-x/2`. Click **Charge from zero** and repeat the measurements. The lab and graph are independent, so you need to update both.

> [!tip]- What changes about the threshold and wait time?
> The threshold stays at 5.4 V. The time constant doubles to 2 s and the indicator turns on at about 4.605 s. Clicking **1 τ** still gives about 3.79 V, but the clock now reads 2 s.

[[Worked example index]] · [[Exercises - Physics labs]] · [[Exercises - Plotting]] · [[Exercises - Formula library and calculation]]
