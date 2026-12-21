Read [[Guide - Virtual lab]] first. Each exercise has its own setup just below the question.

> [!exercise] Compare release angles %%re /"records":\[\{"kind":"pendulum"/%%
> Keep both lengths equal. Drag B to change its angle, then Release both. After both have completed a cycle, press Record. Which departs further from the small-angle estimate?

```lab pendulum
```

> [!exercise] Halve the current %%re /^(?:"records":\[)?\{"kind":"circuit".*"type":"resistor"[^}]*"value":200[,}]/m%%
> Double-click R4, change its resistance from 100 Ω to 200 Ω and press Enter. Check that the ammeter changes from 60 mA to 30 mA and press Record.

```lab circuit
```

> [!exercise] Find equivalence %%re /^(?:"records":\[)?\{"kind":"titration".*"added":25[,}]/m%%
> Keep the initial solutions. Add 25.00 mL of NaOH using five 5 mL additions. Check the pH and press Record. Add one more drop and observe the color.

```lab titration
```

> [!exercise] Write the data into the note %%re /^\| *g \(m\/s²\) *\|/m%%
> Release both pendulums and record a run. Choose Insert Markdown table. Find the period columns below the lab. Does changing the apparatus change the table you inserted?

```lab pendulum
```

> [!exercise] Reroute a wire %%re /^(?:"records":\[)?\{"kind":"circuit"(?=.*"width":880[,}])(?=.*"vias":\[(?:null,)*\[\{)/m%%
> Set Board width to 880. Drag a wire into open space to pin its route. Check that the ammeter still reads 60 mA and press Record. Move the resistor and restore the recorded layout.

```lab circuit
```

> [!exercise] Add acid to a weak base %%re /^(?:"records":\[)?\{"kind":"titration"(?=.*"acidInBurette":true)(?=.*"acid":"HCl")(?=.*"baseType":"NH3")(?=.*"indicator":"methylRed")(?=.*"added":25[,}])/m%%
> Choose NH₃ as the base and methyl red as the indicator. Keep both concentrations at 0.1 M and the flask volume at 25 mL. Choose Swap acid and base. Add 25.00 mL of HCl, check that pH is below 7 at equivalence and press Record.

```lab titration
```

> [!exercise] Estimate a tangent slope from both sides %%re /^(?:"records":\[)?\{"kind":"secant"(?=.*"curve":"square")(?=.*"a":1[,}])(?=.*"h":1[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"secant"(?=.*"curve":"square")(?=.*"a":1[,}])(?=.*"h":0\.1[,}])/m%%
> Keep the square function and the base point at 1. Record the initial slopes. Press h ÷ 10 and record again. How much closer is each slope to the derivative?

```lab secant
```
