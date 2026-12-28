Write a ` ```plot ` code block in a note to draw graphs: one thing to draw on each line, written as math is written in the note, only without the `$`. With the cursor elsewhere the block shows as its picture; with the cursor in it, the lines show above and the picture follows them below. Blocks in callouts, quotes and lists are drawn too.

## What it draws

Plot blocks and Plot Draft use the built-in and custom snippets for display math. Try `sin xsr` for `\sin x^{2}`, `@o` for `\omega`, or `//` for a fraction. Tab moves between placeholders.

| Write | To draw |
| --- | --- |
| `y = x^{10} e^{-x}` | a graph; `f(x) = …` works too |
| `x(t) = A e^{-\gamma t}\cos(\omega t)` | x against t, with t across |
| `x = y^2` | x as a function of y |
| `r = 1 + \cos\theta` | a polar curve |
| `(\cos 3t, \sin 2t)` | a curve by its parameter t |
| `x^2 + y^2 = 4` | an equation in x and y |
| `\vec F = (-y, x)` | a vector field |
| `P = (1, 2)` | a point, labeled P |
| `\ddot\theta = -\sin\theta` | a phase portrait, with a path through each point |
| `y > x^2` | a region, shaded; dashed where its edge is not part of it |
| `y = \begin{cases} x^2 & x < 0 \\ 2x & x \ge 0 \end{cases}` | a function by cases |
| `y = x^2 + c, \quad c \in \{0, 1, 2\}` | one curve for each value |
| `\int_0^2 x^2 \, dx` | the area under the graph, with its value |

`%` starts a comment. A line that cannot be read or drawn is named in red below the picture, with what it lacks; the other lines are still drawn.

## Ranges

- `x \in [0, 50]` or `0 \le x \le 50` sets what the horizontal axis shows; `y \in [-1, 1]` the vertical one. Without a range for y, one is chosen, leaving out where a graph shoots off to infinity as $1/x$ does.
- Curves by a parameter take $t \in [0, 2\pi]$, polar curves $\theta \in [0, 2\pi]$, unless you write `t \in [0, 10]`.
- To draw part of a graph, add a comma and a range: `y = \sqrt{x}, \quad 0 \le x \le 4`.
- When a range is written with `\pi`, the ticks are π/2, π and so on.
- A range after a comma restricts the curve. In `y = x, 0 < x \le 1` the hollow circle at (0, 0) excludes that point, so it is not a zero. The filled circle includes (1, 1). You can also write `y = x, x \in (0, 1]`.
- A block containing only `0 < x \le 1` shades a vertical strip. In a block with a graph, that range on its own line sets the viewport. To shade the strip alongside another graph, write `0 < x, x \le 1` on one line.

## Regions and cases

Plot Math preserves strict and inclusive boundaries. Try `x^2 < y \le 4`. The parabola is dashed and the horizontal line is solid. A comma keeps conditions together, so `y = x, 0 < x < 1` stays a restricted graph.

- An inequality in x and y shades where it holds; `<` and `>` give a dashed edge, `\le` and `\ge` a solid one.
- `x^2 \le y \le 4` is the part between; conditions after commas, as `x + y \le 4, \quad x \ge 0, \quad y \ge 0`, narrow it to where all hold.
- Pieces of a function by cases go after `&`, as in a note's `cases`, on one line or several.

1. In [[Plotting sample]], under Regions and cases, move the pointer to a corner of the feasible region: it is marked, with its coordinates.
2. Change `<` to `\le` in the disc: its edge turns solid.

## Parameters and sliders

- Before comparing slopes in `y = m x`, choose **Fix axes**. With automatic framing the vertical scale can change with m, so the line can look unchanged. With no axis ranges specified, a graph overlaid on an implicit or parametric curve uses equal units on the two axes. For a fixed square window, write `x \in [-3, 3]` and `y \in [-3, 3]` on separate lines.

1. Write a line `a = 1` and a slider for a shows below the picture. The picture follows the slider as you drag it, and the new value is written into the block when you let go.
2. Set the slider's range with `0 \le a \le 5`, or on the same line: `a = 1, \quad 0 \le a \le 5`.
3. Click the triangle to the right of the slider to play. Click it again to pause. Choose a speed from 0.25× to 4×. Loop starts over, Once stops at the upper limit and Bounce reverses at each end. Click the value beside a slider to type a number. Enter confirms and Esc cancels. In Reading View you can try values without changing the note.
4. When a symbol has no value, an "Add a slider for k" button shows beside the red text: it adds `k = 1`.
5. A symbol the note gave a value earlier, as `$g = 9.8$`, takes that value and gets no slider; the values taken are listed under the picture. Which earlier values count is set in Settings > Math > Checking > Values to use (this section, or the whole file).

## Families, tangents and styles

- `y = f'(a)(x - a) + f(a)` is the tangent of a function `f(x) = …` of the block; `f''` works too.
- `\color{red}` before a line colors it; `\text{dashed}`, `\text{dotted}`, `\text{thick}`, `\text{thin}` after a comma change how it is drawn; `\text{coordinates}` after a point writes them beside it.
- A point whose coordinates are sliders, as `A = (a, b)`, can be dragged.

3. In [[Plotting sample]], under Families, tangents and areas, drag the point T along the sine: the tangent, the area and its value follow, and `a` is written into the block when you let go.
4. Drag A in the last plot of that section, then change `\text{dotted}` to `\text{dashed}`.

## Phase portraits

Write the rates, as `\dot x = v` and `\dot v = -x`, or one line as `\ddot\theta = -\sin\theta`, and the block draws the phase plane: faint arrows for the flow, and the path through each point of the block, with an arrow for the way it goes.

5. In [[Plotting sample]], the pendulum's paths are a swing, one close to the top, and one that goes over the top.
6. Drag the slider of γ in the damped oscillator: at 0 the spiral closes into an ellipse.

## Three dimensions

Move near a grey dot to snap to a high or low point, an intercept or a marked point. You can also follow the curve where a surface meets $z = 0$. With two or more surfaces, choose **Intersections** to fade the surfaces. Follow a highlighted intersection with the pointer to read its coordinates. Press again to return.

Once the parameters settle, Stemma uses SymPy in the Python selected under Settings > Run to find intersections of planes, quadrics and other supported surfaces. Where it succeeds, exact point coordinates or parametric equations of curves appear below the plot. While you drag or play a slider, the plot uses a mesh estimate. It also uses the mesh if SymPy is unavailable, the equations are unsupported or the calculation times out. The mesh can miss tangencies and small curves.

A line that gives z, as `z = \sin x \cos y`, an equation in x, y and z, as `x^2 + y^2 + z^2 = 4`, or a point or curve with three coordinates, as `(\cos t, \sin t, t)`, draws the block in three dimensions. `(u, v, u^2 - v^2)` is a surface by two parameters, and `z = r^2` one in cylindrical coordinates. `x \in`, `y \in` and `z \in` set the box. Sliders, families and colors work as in the plane.

7. In [[Plotting sample]], drag the saddle to turn it, and the slider of a to bend it the other way.
8. Hold the pointer over the sphere: the bottom right shows x, y and z of the point under it, with $x^2 + y^2 + z^2 = 4$.

## Looking around

- The current axis ranges, values set in the block and values from the note appear below the plot. With `g = 9.8` and `v = gt`, you can check g even with the source hidden. On a 2D plot, **Fix axes** keeps the scale steady as you vary a parameter. Press it again to restore the initial framing.
- In **Plot options**, turn **Snap to points** on or off, or raise **Significant digits** from 4 to as many as 15. Extra digits do not improve the accuracy of estimates. These settings apply to this plot only and leave the note unchanged.
- Point to a curve to highlight its formula in the legend. A curve in a family also shows its parameter value. Fit results appear even with a single scatter series.

- Drag the picture to move it; pinch on a trackpad (or scroll with ⌘ held) to zoom. Click the curved arrow at the top right to restore the ranges in the block. Moving and zooming never change the note.
- With the pointer over the picture, its coordinates show at the bottom right.
- Double-click the picture, or press Edit at its top right, to edit the block.

## Points on the lines

- Move the pointer near a line: it snaps to the line and shows the coordinates of the point there.
- Gray dots mark the line's zeros, highest and lowest points, where it crosses the axes and where it meets the other lines. Near one, the pointer snaps to it and names it.
- Where SymPy can, a point of a graph $y = f(x)$ is given exactly, as $\frac{\pi}{4}$, with the decimals beside it.
- Click to pin a point. Use **×** on its label or click the dot again to remove it. With snapping on, a click near a pin selects that pin first. **+** on its label writes it into the block as a point.

9. In [[Plotting sample]], under Points on the lines, move the pointer to where the parabola meets the line: the label says *Intersection* and gives $(2, 2)$.
10. Click the lowest point of the parabola, then **+** on its label: a line `A = (0, -2)` is added to the block.

## Plotting a formula

Put the cursor on a formula of the note and choose Plot Math (⌥⌘P, in Edit, in Markdown > Math, or on a right-click): a plot block that draws it appears below, with sliders only for the symbols that have no value in the block or earlier in the note. Away from math, it inserts an editable `y = \sin x` example.

## Export

When a note is exported to PDF, each plot block is printed as its picture, with what it draws and the values it uses below. Exported to LaTeX, it becomes a PNG beside the `.tex` file or a TikZ drawing: choose under Settings > LaTeX > Plots.

11. Press **Mathematica** at the top right of a plot in [[Plotting sample]] and paste into Mathematica: the same plot, with its sliders as a `Manipulate`.
12. File > Export to Mathematica Notebook writes [[Plotting sample]] as a `.nb` beside it, each plot an input cell.

Try them in [[Plotting sample]].

## Functions and transformations

Insert `lab transform` through Markdown > Virtual Lab. Try $b=2$ and follow the same P as you change $c$. Its image has horizontal coordinate $c+u/2$. Compare the two inverse branches of $x^2$ by setting $u=2$ and switching the half-axis. The reflected points are $(4,2)$ and $(4,-2)$.
