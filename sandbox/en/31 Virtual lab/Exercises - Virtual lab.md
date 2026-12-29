## Change one condition and record a result

Use live preview to work with the setup under each question. Each setup has its own records. Click the circular arrow in a row to restore a run. Use Markdown > Virtual Lab to add a setup to your own note.

> [!exercise] Compare release angles %%re /"records":\[\{"kind":"pendulum"/%%
> Keep both lengths equal. Drag B to change its angle, then Release both. After both have completed a cycle, press Record. Which departs further from the small-angle estimate?
>
> > [!tip]- Try this next
> > Try a different release angle. When do the two traces start to drift apart?

```lab pendulum
```

> [!exercise] Halve the current %%re /^(?:"records":\[)?\{"kind":"circuit".*"type":"resistor"[^}]*"value":200[,}]/m%%
> Keep the battery voltage fixed. Double-click R4, change the resistance from 100 Ω to 200 Ω, press Enter and click Record. What changed on the ammeter?
>
> > [!tip]- Check your result
> > The reading falls from 60 mA to 30 mA. Doubling the resistance halves the current.

```lab circuit
```

> [!exercise] Find equivalence %%re /^(?:"records":\[)?\{"kind":"titration".*"added":25[,}]/m%%
> Keep the initial solutions. Add 25.00 mL of NaOH using five 5 mL additions. Check the pH and press Record. Add one more drop and observe the color.

```lab titration
```

## Optional · Keep a table, reroute a wire and change reagents

> [!exercise] Write the data into the note %%re /^\| *g \(m\/s²\) *\|/m%% %%optional%%
> Release both pendulums and record a run. Choose Insert Markdown table. Find the period columns below the lab. Does changing the apparatus change the table you inserted?
>
> > [!tip]- Check your result
> > The inserted table is a snapshot. Select a period column to analyze it.

```lab pendulum
```

> [!exercise] Reroute a wire %%re /^(?:"records":\[)?\{"kind":"circuit"(?=.*"width":880[,}])(?=.*"vias":\[(?:null,)*\[\{)/m%% %%optional%%
> Set Board width to 880. Drag a wire into open space to pin its route. Check that the ammeter still reads 60 mA and press Record. Move the resistor and restore the recorded layout.
>
> > [!tip]- Try this next
> > Click a pin to release it or a wire segment to remove the wire. Try building your own circuit in the empty-board experiment below.

```lab circuit
```

> [!exercise] Add acid to a weak base %%re /^(?:"records":\[)?\{"kind":"titration"(?=.*"acidInBurette":true)(?=.*"acid":"HCl")(?=.*"baseType":"NH3")(?=.*"indicator":"methylRed")(?=.*"added":25[,}])/m%% %%optional%%
> Choose NH₃ as the base and methyl red as the indicator. Keep both concentrations at 0.1 M and the flask volume at 25 mL. Choose Swap acid and base. Add 25.00 mL of HCl, check that pH is below 7 at equivalence and press Record.
>
> > [!tip]- Try this next
> > Find the steepest part of the falling curve. Which transition range fits it better, methyl red or phenolphthalein?

```lab titration
```

## Optional · Estimate a derivative with secants

> [!exercise] Estimate a tangent slope from both sides %%re /^(?:"records":\[)?\{"kind":"secant"(?=.*"curve":"square")(?=.*"a":1[,}])(?=.*"h":1[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"secant"(?=.*"curve":"square")(?=.*"a":1[,}])(?=.*"h":0\.1[,}])/m%% %%optional%%
> Keep the square function and the base point at 1. Record the initial slopes. Press h ÷ 10 and record again. How much closer is each slope to the derivative?
>
> > [!tip]- Check your result
> > The slopes are $2-h$ and $2+h$. Turn off Zoom with h to watch the points move. Switch to $(x^2-1)/(x-1)$. Why does a hole remain after cancellation?

```lab secant
```

## One drop apart

Explore without a progress check. Line up the flask under the tip, choose phenolphthalein and check Judge by color. Near the endpoint add one drop at a time. Mark the endpoint, compare with the equivalence volume and back up one drop to check the pH. Substitute acetic acid for hydrochloric acid. Does the pH at equivalence stay the same?

```lab titration
```

## Optional · Build a circuit from scratch

Explore without a progress check. Use Circuit templates to clear the board below. Drag in a battery, switch and resistor and wire them in a loop. Connect a voltmeter across the resistor. What happens to the voltage and current when you toggle the switch?

```lab circuit
```
