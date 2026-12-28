## Plot a curve you can change

Write one expression per line in a `plot` block without the `$` signs. Move out of the block to see the graph. Double-click the graph to edit it.

> [!exercise] A first plot %%re /^```plot\n[^`]*^ *y *= *\\sin(?: +x| *\(x\)) *$[^`]*\n```/m%%
> Write a plot code block below, with one line `y = \sin x`. Move the cursor out of it to see the picture.
> > [!tip]- Hint
> > ````
> > ```plot
> > y = \sin x
> > ```
> > ````

> [!exercise] A range %%re /x *\\in *\[ *0, *2\\pi *\]/%%
> Add `x \in [0, 2\pi]` on a new line in the block below. How many cycles of the cosine wave remain? Look at the units on the horizontal axis.

```plot
y = \cos x
```

> [!exercise] Drag a slider %%re /^a = (?!1\s*$)-?[\d.]+\s*$/m%%
> The line `a = 1` creates a slider. In Live Preview, drag a to 4 and release. Which line changed? The vertical scale is fixed. How far apart are the peak and trough?
> > [!tip]- Optional · Make the peak and trough 6 units apart
> > Predict a, then click the slider value, type your guess and press Enter. The two distances from the axis are equal, so a should be 3. In Reading View you can try values without changing the note.
> > Choose 0.5× and Bounce. Click the triangle to the right of the slider to play. Which way does the slider move when it reaches the end? Click the button again to pause.

```plot
y = a \sin x
a = 1
0 \le a \le 5
y \in [-5, 5]
```

## Optional · Read coordinates

> [!exercise] Two lines and where they meet %%re /^```plot\n(?=[^`]*^ *y *= *x\^(?:2|\{2\}) *$)(?=[^`]*^ *y *= *x *\+ *2 *$)[^`]*\n```/m%% %%optional%%
> Write a block below with two lines, `y = x^2` and `y = x + 2`. Point near where they cross: the label says Intersection, with the coordinates. Type `xsr` to enter `x^{2}` with math snippets on.

> [!exercise] A point into the block %%re /^[A-Z] = \(0, ?-2\)/m%% %%optional%%
> Click the lowest point of the parabola in the picture below, then the **+** on its label: a line with the point is added to the block.
> > [!tip]- Missing markers?
> > Enable Snap to points in Plot options. Hover near a gray dot to see a zero, extremum or intersection. Drag to pan, then click the curved arrow at the top right to restore the ranges in the block.

```plot
y = x^2 - 2
```

## Optional · Give a parameter a value

> [!exercise] A slider for a missing symbol %%re /^k = 1/m%% %%optional%%
> $k$ has no value in the block below, so red text and an "Add a slider for k" button show under the picture. Click it.
> Compare changing k with changing a. If the note already supplies a value, you’ll see it listed under the graph.

```plot
y = \sin(k x)
```

## Optional · Regions, phase planes and styles

> [!exercise] A solid edge %%re /x\^(?:2|\{2\}) *\+ *y\^(?:2|\{2\}) *\\leq? *4/%% %%optional%%
> Change `<` below to `\le`: the edge turns from dashed to solid.
> Try `x^2 < y \le 4` too. Which of its two boundaries belongs to the region?

```plot
x^2 + y^2 < 4
```

> [!exercise] A phase plane %%re /\\ddot\{?\\theta\}? *= *-\\sin *\\theta/%% %%optional%%
> Write a block below with one line `\ddot\theta = -\sin\theta`: the pendulum's phase plane is drawn.
> > [!tip]- Introduce damping
> > Find the damped oscillator in [[Plotting sample]]. Lower γ to 0. When does the spiral close into an ellipse?

> [!exercise] Another line style %%re /\\text\{dashed\}/%% %%optional%%
> Add `, \quad \text{dashed}` after the line in the block below.

```plot
y = e^{-x}
```

## Optional · Three dimensions

> [!exercise] A surface %%re /^```plot\n[^`]*z *= *x\^(?:2|\{2\}) *- *y\^(?:2|\{2\})[^`]*\n```/m%% %%optional%%
> Write a block below with the line `z = x^2 - y^2` to draw a saddle. Drag to rotate it, then click the curved arrow at the top right to restore the first view.

> [!exercise] A helix %%re /\(\\cos t, ?\\sin t, ?t\)/%% %%optional%%
> Add the line `(\cos t, \sin t, t)` to the block below: a helix rising from the circle.

```plot
(\cos t, \sin t, 0)
```

> [!exercise] Slice a sphere %%re /^```plot3d\n[^`]*^x\^(?:2|\{2\}) *\+ *y\^(?:2|\{2\}) *\+ *z\^(?:2|\{2\}) *= *4 *\nz *= *1\s*\n```/m%% %%optional%%
> Add `z = 1` below the sphere. Choose Intersections and follow the circle with the pointer. Watch the z coordinate.
> Pick a point on the intersection. Do its coordinates satisfy both equations?

```plot3d
x \in [-2.5, 2.5]
y \in [-2.5, 2.5]
z \in [-2.5, 2.5]
x^2 + y^2 + z^2 = 4
```

> [!exercise] From a circle to a point %%re /^```plot3d\nz *= *[^`\n]*x[^`\n]*y[^`\n]*\nz *= *h *\nh *= *0(?:\.0+)? *\n[^`]*\n```/m%% %%optional%%
> Choose Intersections and lower h slowly to shrink the circle. Click the slider value, type 0 and press Enter. With SymPy installed, check the exact coordinates below the plot once the slider stops. Without SymPy the mesh may miss the point.
> > [!tip]- Hint
> > Both squares must vanish where the paraboloid touches the plane. The point is $\left(\frac{1}{3}, \frac{1}{5}, 0\right)$.

```plot3d
z = (x - \frac{1}{3})^2 + (y - \frac{1}{5})^2
z = h
h = 1
-0.5 \le h \le 1.5
x \in [-1.5, 1.5]
y \in [-1.5, 1.5]
z \in [-1, 2]
```

## Optional · Plot from a formula

> [!exercise] Plot from math %%did plot-math in Exercises - Plotting.md%% %%re /^```plot\nx\(t\) = \\cos\(\\omega t\)\n\\omega = -?[\d.]+[^`]*\n```/m%% %%optional%%
> Place the cursor in the formula below and press Opt+Cmd+P (Ctrl+Alt+P on Windows and Linux) or choose Markdown > Math > Plot Math. In the new plot block, which symbol got a slider because its value was missing?
> > [!tip]- Use the plot elsewhere
> > Click Mathematica on a graph in [[Plotting sample]]. Sliders become `Manipulate`. File > Export to Mathematica Notebook creates an `.nb` file. A PDF export includes the expressions and values under the graph.

$x(t) = \cos(\omega t)$

## Optional · Endpoints

> [!exercise] Exclude the origin %%re /^```plot\s*\n *y *= *x *, *(?:\\quad *)?0 *< *x *\\leq? *1 *\n```$/m%% %%optional%%
> Change just the first `\le` to `<`. Compare the two endpoint markers and check whether the origin is still marked as a zero.
> A range after a comma limits the curve. A range on a separate line sets the view.

```plot
y = x, 0 \le x \le 1
```

## Optional · Functions and transformations

> [!exercise] When does order matter? %%re /^(?:"records":\[)?\{"kind":"transform"(?=.*"mode":"compose")(?=.*"u":-2[,}])(?=.*"family":"square")(?=.*"inner":"sqrt")/m%% %%re /^(?:"records":\[)?\{"kind":"transform"(?=.*"mode":"compose")(?=.*"u":-2[,}])(?=.*"family":"sqrt")(?=.*"inner":"square")/m%% %%optional%%
> Choose Compose. Keep the outer function at $x^2$ and the inner at $\sqrt{x}$. Set $u=-2$ and record. Swap the order and record again. Check the domain each time. Can you explain the missing point in the first trial?
> > [!tip]- Try the inverse function
> > Choose the inverse of the square function. Set `u = 2` and switch half-axes. The reflected points are (4, 2) and (4, −2).

```lab transform
```
