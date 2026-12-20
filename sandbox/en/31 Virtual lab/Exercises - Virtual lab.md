Read [[Guide - Virtual lab]] first. Each exercise has its own setup just below the question.

> [!exercise] Compare release angles %%re /"records":\[\{"kind":"pendulum"/%%
> Keep both lengths equal. Drag B to change its angle, then Release both. After both have completed a cycle, press Record. Which departs further from the small-angle estimate?

```lab pendulum
```

> [!exercise] Halve the current %%re /"records":\[\{[^\n]*"type":"resistor"[^}]*"value":200\b/%%
> Select R4, change its resistance from 100 Ω to 200 Ω and press Enter. Check that the ammeter changes from 60 mA to 30 mA and press Record.

```lab circuit
```

> [!exercise] Find equivalence %%re /"records":\[\{[^\n]*"added":25,/%%
> Keep the initial solutions. Add 25.00 mL of NaOH using five 5 mL additions. Check the pH and press Record. Add one more drop and observe the color.

```lab titration
```

> [!exercise] Write the data into the note %%re /^\| *g \(m\/s²\) *\|/m%%
> Release both pendulums and record a run. Choose Insert Markdown table. Find the period columns below the lab. Does changing the apparatus change the table you inserted?

```lab pendulum
```
