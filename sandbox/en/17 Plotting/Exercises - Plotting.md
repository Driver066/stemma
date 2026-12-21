Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". A ` ```plot ` code block has one thing to draw on each line, written as math is but without `$`. The picture shows once the cursor leaves the block; double-click it to get back to the lines. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Plotting functions

> [!exercise] A first plot %%re /^```plot\n[^`]*^ *y *= *\\sin(?: +x| *\(x\)) *$[^`]*\n```/m%%
> Write a plot code block below, with one line `y = \sin x`. Move the cursor out of it to see the picture.
> > [!tip]- Hint
> > ````
> > ```plot
> > y = \sin x
> > ```
> > ````

> [!exercise] A range %%re /x *\\in *\[ *0, *2\\pi *\]/%%
> Add a line `x \in [0, 2\pi]` to the block below: only that part of the x axis is drawn, with ticks at multiples of π.

```plot
y = \cos x
```

> [!exercise] Two lines and where they meet %%re /^```plot\n(?=[^`]*^ *y *= *x\^(?:2|\{2\}) *$)(?=[^`]*^ *y *= *x *\+ *2 *$)[^`]*\n```/m%%
> Write a block below with two lines, `y = x^2` and `y = x + 2`. Point near where they cross: the label says Intersection, with the coordinates. Type `xsr` to enter `x^{2}` with math snippets on.

> [!exercise] A point into the block %%re /^[A-Z] = \(0, ?-2\)/m%%
> Click the lowest point of the parabola in the picture below, then the **+** on its label: a line with the point is added to the block.

```plot
y = x^2 - 2
```

## Parameters and sliders

> [!exercise] Drag a slider %%re /^a = (?!1\s*$)-?[\d.]+\s*$/m%%
> Drag a from 1 to 4 and release to save the new value. Compare the peak heights against the fixed scale. Then try Bounce at 0.5×.

```plot
y = a \sin x
a = 1
0 \le a \le 5
y \in [-5, 5]
```

> [!exercise] A slider for a missing symbol %%re /^k = 1/m%%
> $k$ has no value in the block below, so red text and an "Add a slider for k" button show under the picture. Click it.

```plot
y = \sin(k x)
```

## Regions, phase planes and styles

> [!exercise] A solid edge %%re /x\^(?:2|\{2\}) *\+ *y\^(?:2|\{2\}) *\\leq? *4/%%
> Change `<` below to `\le`: the edge turns from dashed to solid.

```plot
x^2 + y^2 < 4
```

> [!exercise] A phase plane %%re /\\ddot\{?\\theta\}? *= *-\\sin *\\theta/%%
> Write a block below with one line `\ddot\theta = -\sin\theta`: the pendulum's phase plane is drawn.

> [!exercise] Another line style %%re /\\text\{dashed\}/%%
> Add `, \quad \text{dashed}` after the line in the block below.

```plot
y = e^{-x}
```

## Three dimensions

> [!exercise] A surface %%re /^```plot\n[^`]*z *= *x\^(?:2|\{2\}) *- *y\^(?:2|\{2\})[^`]*\n```/m%%
> Write a block below with one line `z = x^2 - y^2`: a saddle. Drag it to turn it.

> [!exercise] A helix %%re /\(\\cos t, ?\\sin t, ?t\)/%%
> Add the line `(\cos t, \sin t, t)` to the block below: a helix rising from the circle.

```plot
(\cos t, \sin t, 0)
```

> [!exercise] Slice a sphere %%re /^```plot3d\n[^`]*^x\^(?:2|\{2\}) *\+ *y\^(?:2|\{2\}) *\+ *z\^(?:2|\{2\}) *= *4 *\nz *= *1\s*\n```/m%%
> Add `z = 1` below the sphere. Choose Intersections and follow the circle with the pointer. Watch the z coordinate.

```plot3d
x \in [-2.5, 2.5]
y \in [-2.5, 2.5]
z \in [-2.5, 2.5]
x^2 + y^2 + z^2 = 4
```

> [!exercise] From a circle to a point %%re /^```plot3d\nz *= *[^`\n]*x[^`\n]*y[^`\n]*\nz *= *h *\nh *= *0(?:\.0+)? *\n[^`]*\n```/m%%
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

## Plotting from math

> [!exercise] Plot from math %%did plot-math in Exercises - Plotting.md%% %%re /^```plot\nx\(t\) = \\cos\(\\omega t\)\n\\omega = -?[\d.]+[^`]*\n```/m%%
> Put the cursor in the math below and press Opt+Cmd+P (Markdown > Math > Plot Math): a plot block for it appears under it, with a slider for $\omega$, which has no value.

$x(t) = \cos(\omega t)$

## Endpoints

> [!exercise] Exclude the origin %%re /^```plot\s*\n *y *= *x *, *(?:\\quad *)?0 *< *x *\\leq? *1 *\n```$/m%%
> Change just the first `\le` to `<`. Compare the two endpoint markers and check whether the origin is still marked as a zero.

```plot
y = x, 0 \le x \le 1
```

## Functions and transformations

> [!exercise] When does order matter? %%re /^(?:"records":\[)?\{"kind":"transform"(?=.*"mode":"compose")(?=.*"u":-2[,}])(?=.*"family":"square")(?=.*"inner":"sqrt")/m%% %%re /^(?:"records":\[)?\{"kind":"transform"(?=.*"mode":"compose")(?=.*"u":-2[,}])(?=.*"family":"sqrt")(?=.*"inner":"square")/m%%
> Choose Compose. Keep the outer function at $x^2$ and the inner at $\sqrt{x}$. Set $u=-2$ and record. Swap the order and record again. Check the domain each time. Can you explain the missing point in the first trial?

```lab transform
```
