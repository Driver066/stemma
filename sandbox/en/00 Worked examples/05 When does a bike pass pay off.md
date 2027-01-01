## Weekend bike budget

Pay 40 cents per minute, or buy a weekend pass for 12 dollars and pay 20 cents per minute. The horizontal axis shows total minutes ridden. The vertical axis shows total cost in dollars.

```plot
y = 0.4x
y = a + 0.2x
a = 12, \quad 6 \le a \le 18
x \in [0, 120]
y \in [0, 50]
```

$0.4x = 12 + 0.2x \implies x = 60$

**Both plans cost 24 dollars at 60 minutes. The pass saves money after that.** Drag the slider to see where the intersection goes when the price of the pass rises.

---

## Plot the break-even point in a blank note

Press Cmd/Ctrl+N, name the note “Bike rental”, and choose Plain Source on the tab bar.

### 1. Give each plan its own line

Copy the contents of this box, including both lines of backticks. Put `plot` right after the opening backticks. Equations inside the block need no `$` signs.

````markdown
## Weekend bike budget

Pay 40 cents per minute, or buy a weekend pass for 12 dollars and pay 20 cents per minute. The horizontal axis shows total minutes ridden. The vertical axis shows total cost in dollars.

```plot
y = 0.4x
y = a + 0.2x
a = 12, \quad 6 \le a \le 18
x \in [0, 120]
y \in [0, 50]
```
````

The first line starts at zero. The second starts at the price of the pass, `a`, and rises half as fast. The third line gives the slider its starting value and range. The last two lines keep a full two hours of riding in view.

### 2. Read the intersection and check it with an equation

Switch to Live Preview and move the cursor outside the block. With the pass at 12 dollars, hover near the gray dot where the lines cross. Click to pin the coordinates `(60, 24)`. Leave a blank line below the graph and paste this equation.

```markdown
$0.4x = 12 + 0.2x \implies x =$
```

Set the costs equal because the plans cost the same at the intersection. The ending `\implies x =` asks for the number of minutes. Put the cursor between the final equals sign and `$`, then press Cmd/Ctrl+Shift+E. You should get `60`.

### 3. Check a point to the right

At 90 minutes, paying as you go costs 36 dollars and the pass costs 30 in total. The lower line on the right belongs to the pass. Write your conclusion below the equation.

```markdown
**Both plans cost 24 dollars at 60 minutes. The pass saves money after that.** Drag the slider to see where the intersection goes when the price of the pass rises.
```

**Try a variation.** Drag the slider to 18 dollars. Does the pass still save money at 90 minutes? The equation below the plot still says `12`. Replace it with `18`, delete the old answer and solve again.

> [!tip]- Check the new price
> The intersection moves to (90, 36). At 90 minutes you break even. At 100 minutes the pass saves you 2 dollars.

[[Worked example index]] · [[Exercises - Plotting]] · [[Exercises - Formula library and calculation]]
