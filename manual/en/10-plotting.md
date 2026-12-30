# Plotting

To trace how points move, swap the order of two functions or choose an inverse branch, insert a [Functions and Transformations lab](26-labs.md). The same menu has pendulums and circuits.

A ` ```plot ` code block in a note draws graphs: one thing to draw on each line, written as math in notes is, only without `$`. With the cursor outside the block it shows the plot; with the cursor in it, the math is above and the plot below follows it. Plot blocks are drawn inside callouts, quotes and lists too.

````
```plot
y = \sin x
y = a \cos x
a = 1, \quad 0 \le a \le 3
x \in [-2\pi, 2\pi]
```
````

It draws this (a still picture here; in a note it has its slider):

```plot
y = \sin x
y = a \cos x
a = 1, \quad 0 \le a \le 3
x \in [-2\pi, 2\pi]
```

To try a plot in the sidebar, open **Plot Draft**. Start on the input line at the top and write one equation per line. The plot appears below the equations. Select **ⓘ** beside the title for examples.

## What it draws

Plot blocks and Plot Draft use the built-in and custom snippets for display math. Try `sin xsr` for `\sin x^{2}`, `@o` for `\omega`, or `//` for a fraction. Tab moves between placeholders.

| Written | Draws |
| --- | --- |
| `y = x^{10} e^{-x}` | A graph; `f(x) = …` works too |
| `x(t) = A e^{-\gamma t}\cos(\omega t)` | x against t, with t across |
| `x = y^2` | x as a function of y |
| `r = 1 + \cos\theta` | A polar curve |
| `(\cos 3t, \sin 2t)` | A parametric curve in t |
| `x^2 + y^2 = 4` | An equation in x and y (implicit) |
| `\vec F = (-y, x)` | A vector field |
| `P = (1, 2)` | A point, labeled P |
| `w = \frac{z - 1}{z + 1}` | A complex function, by domain coloring |
| `w = z^2, \quad \text{grid}` | Where a complex function takes a grid |
| `\ddot\theta = -\sin\theta` | A phase portrait; also `\dot x = v` with `\dot v = -x` |
| `y > x^2`, `x^2 + y^2 \le 4` | A region, shaded |
| `y = \begin{cases} x^2 & x < 0 \\ 2x & x \ge 0 \end{cases}` | A function by cases |
| `y = x^2 + c, \quad c \in \{0, 1, 2\}` | One curve for each value |
| `y = f'(a)(x - a) + f(a)` | With `f(x) = …` in the block: its tangent at a |
| `\int_0^2 x^2 \, dx` | The area under the graph, shaded, with its value |
| `\color{red} y = x, \quad \text{dashed}` | A line in red, dashed |

What follows `%` is a comment. A line that cannot be drawn is named in red below the plot, with what it lacks, and the other lines are drawn anyway.

## Ranges

- `x \in [0, 50]` or `0 \le x \le 50` sets the range across; `y \in [-1, 1]` the range up. Without a range up, one is chosen that avoids running off to infinity.
- Parametric and polar curves go over $[0, 2\pi]$ unless, for example, `t \in [0, 10]` says otherwise.
- To draw only a piece, put a comma and a range after the math: `y = \sqrt{x}, \quad 0 \le x \le 4`.
- When a range has `\pi` in it, the ticks are π/2, π and so on.
- A range after a comma restricts the curve. In `y = x, 0 < x \le 1` the hollow circle at (0, 0) excludes that point, so it is not a zero. The filled circle includes (1, 1). You can also write `y = x, x \in (0, 1]`.
- A block containing only `0 < x \le 1` shades a vertical strip. In a block with a graph, that range on its own line sets the viewport. To shade the strip alongside another graph, write `0 < x, x \le 1` on one line.

## Regions

Plot Math preserves strict and inclusive boundaries. Try `x^2 < y \le 4`. The parabola is dashed and the horizontal line is solid. A comma keeps conditions together, so `y = x, 0 < x < 1` stays a restricted graph.

- An inequality in x and y shades where it holds: `y > x^2`, `x^2 + y^2 \le 4`, `x \ge 1`. Its edge is a solid line where the edge belongs to the region (`\le`, `\ge`) and dashed where it does not (`<`, `>`).
- A chain is the part between: `x^2 \le y \le 4`, `0 \le y \le \sin x`.
- More conditions after commas narrow it: `x + y \le 4, \quad x + 3y \le 6, \quad x \ge 0, \quad y \ge 0` is the region where all four hold, as in linear programming. Only the edges that bound it are drawn, and its corners are among the gray dots described under Points on the lines below.

## Functions by cases

Write the pieces as in a note, each with its condition after `&`; `\text{if}` is left out, and the last may say `\text{otherwise}`:

````
```plot
y = \begin{cases} x^2 & x < 0 \\ 2x & \text{if } 0 \le x < 1 \\ 2 & \text{otherwise} \end{cases}
```
````

The cases may go over several lines of the block, and may be inside `\left\{ … \right.`. Where no piece holds there is no value, and a jump between pieces is left open, not joined by a line. A function defined by cases, as `f(x) = \begin{cases} … \end{cases}`, can be used in the other lines. At a jump defined by simple interval conditions, a hollow circle shows an excluded value and a filled dot shows the value taken at that input. For more complicated conditions, check the formula itself.

## Families, derivatives and areas

- `c \in \{0, 1, 2\}` after a comma draws the line once for each value, all in one color: `y = x^2 + c, \quad c \in \{-1, 0, 1\}`. The values may be sliders, as `\{1, a, 2a\}`.
- A function of the block, as `f(x) = \sin x`, has its derivatives `f'` and `f''`: `y = f'(a)(x - a) + f(a)` is the tangent at a, which follows a's slider.
- `\int_a^b f(x) \, dx` shades the area between the graph and the x axis from a to b, and the legend gives its value, as $\approx 2.6667$. The bounds may be sliders.

## How a line is drawn

- `\color{red}` before a line, or `{\color{red} …}` around it, draws it in that color: red, blue, green, orange, purple, teal, black, gray, or `\color{#ff8800}`.
- After a comma: `\text{dashed}`, `\text{dotted}`, `\text{thick}` or `\text{thin}`. More than one go together: `y = x, \quad \text{dashed}, \text{thick}`.
- `\text{coordinates}` after a point writes its coordinates beside its label, and they follow it as it moves.
- These carry over to the PDF and to TikZ.

## Complex functions

To follow one point as you multiply it by $i$ or $1+i$, try the [unit circle and phasors](26-labs.md#unit-circle-and-phasors) experiment. Compare the rotation with the grid for `w = i z, \quad \text{grid}`.

While you pan or zoom, a quick preview appears. The color boundaries sharpen when you stop. Outlines keep the axes and tick labels legible over bright colors.

`w = f(z)`, or `f(z) = …` with $i$ in it or after a line `z \in \mathbb{C}`, is a complex function:

- Domain coloring colors each point $z$ by $f(z)$: the hue is its argument, red where it is a positive number, then yellow, green, cyan, blue and magenta going around. It is dark near 0 and light near ∞, with faint rings where $|f(z)|$ doubles. A zero shows as a dark point with every color around it, a pole as a light one; how many times the colors go around is the order.
- With `\text{grid}` after it, the plot shows where $f$ takes the lines $\operatorname{Re} z = c$ (blue) and $\operatorname{Im} z = c$ (red). The grid is of the square $[-1, 1]^2$, or of the ranges written for x and y, as `x \in [-1, 1]` and `y \in [-\pi, \pi]`.
- $\log$, $\arg$ and powers such as $z^{1/2}$ are on their principal branch, so their cut along the negative real axis shows.

## Distributions and data

They are written as a probability and statistics course writes them: $N(\mu, \sigma^2)$ by its variance, $\operatorname{Exp}(\lambda)$ and $\operatorname{Gamma}(\alpha, \lambda)$ by their rate, $\operatorname{Geo}(p)$ and $\operatorname{NegBin}(k, p)$ counting the trials up to the k-th success, and $\operatorname{Hypergeometric}(N, M, n)$ drawing n of N of which M are marked.

| Write | To draw |
| --- | --- |
| `X \sim N(0, 1)` | its density, with the mean and variance in the legend; `N(0, 1)` alone does too |
| `X \sim \operatorname{Bin}(10, 0.3)` | a discrete distribution, as sticks with dots |
| `P(-1.96 \le Z \le 1.96)` | that area shaded, with the probability in the legend |
| `P(\|T\| > c) = 0.05` | c worked out (a critical value), with its value in the legend |
| `P(X < 2 \cup X > 6)` | a union of pieces |
| `D = \{2.1, 3.4, 3.9\}` and `\operatorname{hist}(D)` | a histogram |
| `\operatorname{box}(D)` | a box plot |
| `S = \{(1, 2), (2, 2.9)\}` and `\operatorname{scatter}(S), \text{fit}` | points and their least-squares line |

```plot
T \sim t_{10}
P(|T| > c) = 0.05
```

- The distributions it knows: `N`, `\mathcal{N}`, `t_{5}` or `t(5)`, `\chi^2_{4}`, `F_{3, 10}`, `\operatorname{Bin}`, `\operatorname{Ber}`, `\operatorname{Geo}`, `\operatorname{NegBin}`, `\operatorname{Hypergeometric}`, `\operatorname{Pois}`, `\operatorname{Unif}(a, b)`, `\operatorname{Uniform}([a, b])`, `\operatorname{Uniform}(\{1, \ldots, 6\})`, `\operatorname{Exp}`, `\operatorname{Gamma}`, `\Gamma`, `\operatorname{Beta}`, `\operatorname{LogNormal}`, `\operatorname{Weibull}`, `\operatorname{Cauchy}` and `\operatorname{Laplace}`. The name may be in `\operatorname`, `\text` or `\mathrm`, or plain letters; `X \sim P(4)` is a Poisson and `X \sim E(2)` an exponential.
- Parameters may be sliders, or a family: `X \sim N(\mu, 1), \quad \mu \in \{0, 1, 2\}`. Parameters that make no distribution (a variance that is not positive, a probability outside 0 to 1, a count that is not whole) are said in red.
- The variable of a probability is the one a `\sim` names; when the block has one distribution with no name (`N(0, 1)` alone), it is that one. With a probability after an equals sign, the one symbol without a value is worked out: the solution nearest 0 for a continuous distribution, and for a discrete one the whole number whose probability is nearest, its own probability in the legend.
- A histogram's bins follow Sturges' rule unless `\text{bins} = 6` or `\text{width} = 0.5` says otherwise; `\text{density}` draws it on a density scale, as it is anyway when the block has a continuous distribution to compare with. The legend gives $n$, $\bar x$ and $s$.
- A box plot's whiskers go out to the farthest points within 1.5 IQR and the points beyond are drawn alone; the quartiles are the medians of the lower and upper halves. With other things drawn it goes under the axis; box plots alone go one to a row.
- `\text{fit}` after points draws their least-squares line; the legend gives $\hat y = b_0 + b_1 x$, $r$ and $R^2$.
- For readings already in a table, [fit a line to two columns](02-editing.md#fit-a-line-to-two-columns) to create and refresh an editable scatter plot.
- The pointer on a density or a stick shows its value there. Exported to Mathematica, a distribution is drawn with `PDF[NormalDistribution[…]]` and the like, a histogram with `Histogram` and points with `ListPlot`.
- Probabilities in a note with Cmd/Ctrl+Shift+E, and tables in the calculator: see [Work Out Result](07-formulas.md#work-out-result) and [the scientific calculator](07-formulas.md#the-scientific-calculator).

## Phase portraits

Lines that give rates draw the flow in the phase plane: `\dot x = v` and `\dot v = -x - \gamma v` in the plane of x and v, or one line `\ddot\theta = -\frac{g}{l}\sin\theta` in the plane of θ and θ̇. Faint arrows show which way the flow goes. Each point of the block, as `A = (1, 0)`, is where a path starts: it is followed forward and back in time, with an arrow for the way it goes. `t \in [0, 40]` follows it forward over that time only, as for a driven oscillator, whose rates have t in them and so get no arrows.

## Three dimensions

A block with a line that gives z (`z = x^2 - y^2`), an equation in x, y and z, or a point or curve with three coordinates `(…, …, …)` is drawn in three dimensions:

| Write | It draws |
| --- | --- |
| `z = \sin x \cos y` | the surface $z = f(x, y)$ |
| `z = 4 - x^2 - y^2, \quad x^2 + y^2 \le 4` | only where the condition holds |
| `z = r^2, \quad 0 \le r \le 2` | in cylindrical coordinates: a function of $r$ and $\theta$, over a disc |
| `x^2 + y^2 + z^2 = 4` | an equation in x, y and z; one without z in the block, as `x^2 + y^2 = 1`, is a cylinder |
| `(\cos t, \sin t, t / 4), \quad 0 \le t \le 6\pi` | a curve in space, by t |
| `((2 + \cos v)\cos u, (2 + \cos v)\sin u, \sin v)` | a surface by two parameters, u and v (or s, t, θ, φ) |
| `x^2 + y^2 + z^2 \le 4, \quad z \ge 0` | the region inequalities bound (here half a ball), drawn as its sides, seen through |
| `0 \le z \le 4 - x^2 - y^2` | inequalities in a row too: the part under the paraboloid and over the xy plane |
| `r = 1 + \cos\theta` | polar in a block in three dimensions: upright over the curve, as a cylinder (alone in its block it stays a curve in the plane) |
| `P = (1, 2, 3)` | a point, named P |
| `\vec F = (-y, x, z)` | a vector field in space |

```plot
z = \sin x \cos y
```

- Ranges: `x \in [-2, 2]`, `y \in […]` and `z \in […]` set the box. Without them, a surface $z = f(x, y)$ is drawn over $[-5, 5]^2$, only where it has values (a hemisphere down to its rim), as high as it goes; anything else sets the box by its own size. Parameters run over $[0, 2\pi]$; change that on the same line with `0 \le u \le \pi`, or on a line of its own.
- With a graph $z = f(x, y)$, the box is drawn as a cube, however high the graph goes; otherwise the axes keep their true proportions, so a sphere stays round.
- A line that gives z a number, as `z = 2`, is still a slider, as in the plane, and one that gives it a constant, as `z = 1/2` or `z = 2a`, a value; so is a value of z from the note. `y = z x` is then still a line in the plane. For the plane $z = 2$, write `z = 2 + 0x`, or make the block ` ```plot3d `.
- Where the block is read the wrong way, say which: a ` ```plot3d ` block is always drawn in three dimensions, and z is always a coordinate (`z = 2` is a plane); a ` ```plot2d ` block is always drawn in the plane, and z is a symbol like any other. ` ```plot ` decides by the rules above.
- Sliders, families (`c \in \{…\}`), `\color{…}`, the block's functions and values from the note all work as they do in the plane, and so do a curve's dashes and thickness.
- Drag the picture to turn it; pinch, or scroll with Cmd/Ctrl held, to zoom. Click the curved arrow at the top right to restore the first view. With the pointer over a surface, curve or point, the bottom right shows its x, y and z.
- Move near a grey dot to snap to a high or low point, an intercept or a marked point. You can also follow the curve where a surface meets $z = 0$.
- With two or more surfaces, choose **Intersections** to fade the surfaces. Follow a highlighted intersection with the pointer to read its coordinates. Press again to return.
- Once the parameters settle, Stemma uses SymPy in the Python selected under Settings > Run to find intersections of planes, quadrics and other supported surfaces. Where it succeeds, exact point coordinates or parametric equations of curves appear below the plot. For example, put `z = (x - 1/3)^2 + (y - 1/5)^2` and `z = 0` on separate lines in a `plot3d` block. SymPy finds the point of tangency $\left(\frac{1}{3}, \frac{1}{5}, 0\right)$ even when it lies between mesh vertices.
- A horizontal plane can also touch graphs such as `z = \sqrt{1-x^2-y^2}` and `z = \sin x`. Try each with `z = 1` and `x \in [-2, 2]` to see the difference between a single point and a line of contact.
- SymPy checks combinations of the first five supported surfaces. Other combinations use a mesh estimate, as do plots while you drag or play a slider, if SymPy is unavailable or if the calculation times out. The mesh can miss tangencies and small curves.
- **Translucent** above the picture draws every surface half clear, so that curves and points inside a sphere or behind a surface show; press it again to go back. For one surface only, write `\text{transparent}` (or `\text{透明}`) after its line; it is then clear in exports and print too. Regions are always seen through.
- The colors follow the color theme; in a dark theme the box and numbers are light.
- Phase portraits and complex functions are not drawn in three dimensions: such a line says so in red. Points and curves in the plane need three coordinates there, as `A = (1, 2, 0)` and `(\cos t, \sin t, 0)`.

## Parameters and sliders

- A line `a = 1` puts a slider for a below the plot; the plot follows it, and the new value is written back into the block when you let go.
- `0 \le a \le 5` sets the slider's range, also on the same line: `a = 1, \quad 0 \le a \le 5`.
- Click the triangle to the right of the slider to play. Click it again to pause. Choose a speed from 0.25× to 4×. Loop starts over, Once stops at the upper limit and Bounce reverses at each end.
- Click the value beside a slider to type a number. Enter confirms and Esc cancels. In Reading View you can try values without changing the note.
- A symbol without a value gets an Add a slider button beside the red note.
- A point whose coordinates are sliders, as `A = (a, b)` with lines `a = 1` and `b = 2`, can be dragged: the pointer turns to a hand over it, the sliders and the plot follow the drag, and the new values are written into the block when you let go. `A = (a, f(a))` is dragged along the graph of f. A point stays within its sliders' ranges.
- A symbol the note gave a value earlier, as `$g = 9.8$`, uses that value and gets no slider; the values taken from the note are listed under the plot. Which earlier values count follows Settings > Math > Checking > Values to use: those of the block's own section (the default) or of the whole file. A value written in the block wins.
- For a block that should take no values from the note, add `local` after its name: ` ```plot local ` (or ` ```plot3d local `). It then uses only its own values, and a missing one gets its Add a slider button as usual.

## Looking around

- Before comparing slopes in `y = m x`, choose **Fix axes**. With automatic framing the vertical scale can change with m, so the line can look unchanged. With no axis ranges specified, a graph overlaid on an implicit or parametric curve uses equal units on the two axes. For a fixed square window, write `x \in [-3, 3]` and `y \in [-3, 3]` on separate lines.
- The current axis ranges, values set in the block and values from the note appear below the plot. With `g = 9.8` and `v = gt`, you can check g even with the source hidden. On a 2D plot, **Fix axes** keeps the scale steady as you vary a parameter. Press it again to restore the initial framing.
- In **Plot options**, turn **Snap to points** on or off, or raise **Significant digits** from 4 to as many as 15. Extra digits do not improve the accuracy of estimates. These settings apply to this plot only and leave the note unchanged.
- Point to a curve to highlight its formula in the legend. A curve in a family also shows its parameter value. Fit results appear even with a single scatter series.

- Drag to move the plot; pinch on a trackpad, or scroll with Cmd/Ctrl held, to zoom. Click the curved arrow at the top right to restore the ranges in the block. Moving and zooming do not change the note.
- With the mouse on the plot, its coordinates show at the bottom right.
- Double-click the plot, or click Edit at its top right, to put the cursor in the block.

## Points on the lines

- Move the mouse near a line and it snaps to it: a dot on the line, with its coordinates (and t or θ on a curve).
- The line's points worth knowing show as gray dots: its zeros, highest and lowest points, where it crosses the axes, and where it meets the other lines. Near one, the pointer snaps to it and says what it is, as *Intersection*. Parametric curves get their highest and lowest points too, as the top of a thrown ball's path; equations in x and y, where they cross the axes and meet other lines.
- For graphs $y = f(x)$, SymPy works the point out exactly where it can, as $\left(\frac{\pi}{4}, \frac{\sqrt{2}}{2}\right)$ for $\sin x = \cos x$, with the decimals beside it. This needs Python with SymPy, as Symbolic Math does.
- Click to pin a point. Use **×** on its label or click the dot again to remove it. With snapping on, a click near a pin selects that pin first. A kept point of interest follows its line as a slider moves. **+** on its label adds it to the block as a point, as `A = (\frac{\pi}{4}, \frac{\sqrt{2}}{2})`, which is then printed and exported with the plot.
- Only the part of the plane in sight is searched: move or zoom to find points outside it.

## Plotting math from a note

With the cursor on math in a note, Plot Math (Cmd/Ctrl+Opt/Alt+P, in the Edit menu, in Markdown > Math and on a right-click on math) adds a plot block for it below, with sliders only for symbols that have no value, here or earlier in the note. With the cursor elsewhere it inserts an editable `y = \sin x` example. Outside a note it says that plots are drawn in notes.

## Export

Exported to PDF, a plot block is printed as its picture, with what it draws, the values of its parameters and those taken from the note below. A plot in three dimensions is printed as first seen.

Exported to LaTeX, a plot block goes in as a picture (PNG, saved beside the `.tex` file as `name-plot-1.png` and on) or as a TikZ drawing in the LaTeX itself, whose numbers and names are set in the document's fonts. Choose under Settings > LaTeX > the export profile > Plots. A plot in three dimensions is always a PNG, also with TikZ.

### Mathematica

- **Mathematica** at the top right of a plot copies it as Wolfram Language code, to paste into a Mathematica notebook: each line by the function that draws it there (`Plot`, `ParametricPlot`, `PolarPlot`, `ContourPlot`, `RegionPlot`, `VectorPlot`, `StreamPlot`, `ComplexPlot`), put together with `Show` over the block's ranges, in its colors and line styles. Sliders become a `Manipulate`; functions of the block become `f[x_] := …`, so `f'[a]` is written as Mathematica writes it; the paths of a phase portrait are solved with `NDSolve`. Plots in three dimensions use `Plot3D`, `ParametricPlot3D`, `ContourPlot3D`, `VectorPlot3D` and `Graphics3D`.
- File > Export to Mathematica Notebook writes the note as a `.nb` beside it: headings as sections, paragraphs and lists as text, each plot block as an input cell ready to evaluate. Code blocks marked `wolfram`, `mathematica` or `wl` become input cells too; other code is shown as a program. Math stays as it is written, in LaTeX.
- A line Mathematica has no counterpart for, as the grid of a complex function, is left as a comment.
