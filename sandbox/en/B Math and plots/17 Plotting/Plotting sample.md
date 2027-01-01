## Graphs

What Mathematica writes as `Plot[x^10 Exp[-x], {x, 0, 50}]`:

```plot
y = x^{10} e^{-x}
x \in [0, 50]
```

```plot
y = \frac{1}{x}
y = \tan x
x \in [-2\pi, 2\pi]
```

## Regions and cases

A disc without its edge, and the part of it above the line:

```plot
x^2 + y^2 < 4
y \ge x, \quad x^2 + y^2 \le 4
```

A feasible region of linear programming: its corners are marked.

```plot
x + y \le 4, \quad x + 3y \le 6, \quad x \ge 0, \quad y \ge 0
x \in [-1, 5]
y \in [-1, 4]
```

A function by cases, with a jump at 1:

```plot
y = \begin{cases}
  x^2 & x < 0 \\
  2x & \text{if } 0 \le x < 1 \\
  1 & \text{otherwise}
\end{cases}
x \in [-2, 3]
```

## Parameters and sliders

A damped oscillation: drag $\gamma$ and $\omega$.

```plot
x(t) = A e^{-\gamma t}\cos(\omega t)
A = 1
\gamma = 0.3, \quad 0 \le \gamma \le 2
\omega = 4
t \in [0, 10]
```

## Families, tangents and areas

Drag the point along the sine: the tangent and the shaded area follow it.

```plot
f(x) = \sin x
y = f'(a)(x - a) + f(a), \quad \text{dashed}
\int_0^a f(x) \, dx
T = (a, f(a)), \quad \text{coordinates}
a = 1, \quad 0 \le a \le 6
x \in [0, 2\pi]
y \in [-1.5, 1.5]
```

A family of parabolas, and a line drawn its own way:

```plot
y = x^2 + c, \quad c \in \{-2, -1, 0, 1, 2\}
\color{red} y = 2x, \quad \text{thick}
x \in [-3, 3]
y \in [-3, 6]
```

Drag A: the line through it follows.

```plot
A = (a, b), \quad \text{coordinates}
y = \frac{b}{a} x, \quad \text{dotted}
a = 2, \quad -4 \le a \le 4
b = 1, \quad -4 \le b \le 4
x \in [-4, 4]
y \in [-4, 4]
```

## Curves, equations and fields

```plot
r = 1 + \cos\theta
x^2 + y^2 = 1
P = (1, 0)
```

```plot
\vec F = (-y, x)
(\cos t, \sin t)
x \in [-3, 3]
y \in [-2, 2]
```

## Phase portraits

A pendulum: a swing, one close to the top, and one over the top.

```plot
\ddot\theta = -\sin\theta
A = (1, 0)
B = (3, 0)
C = (-3, 2.2)
\theta \in [-2\pi, 2\pi]
```

A damped oscillator:

```plot
\dot x = v
\dot v = -x - \gamma v
\gamma = 0.3, \quad 0 \le \gamma \le 1
(2, 0)
```

## Three dimensions

Choose Intersections to see the plane cut the paraboloid. Play h in Bounce mode and watch the radius of the circle.

```plot3d
z = x^2 + y^2
z = h
h = 1, \quad 0 \le h \le 3
x \in [-2, 2]
y \in [-2, 2]
z \in [-1, 4]
```

Two surfaces can touch along a line. Choose Intersections to see where this parabolic cylinder touches the horizontal plane. In the exact line found by SymPy, $x = \frac{1}{3}$ and $z = 0$ everywhere. Only $y$ varies.

```plot3d
z = (x - \frac{1}{3})^2
z = 0
x \in [-1.5, 1.5]
y \in [-2, 2]
z \in [-1, 4]
```

A line that gives z, an equation in x, y and z, or a triple draws the block in three dimensions. Drag to turn it; pinch to zoom; the pointer shows x, y and z.

```plot
z = a(x^2 - y^2)
a = 0.5, \quad -1 \le a \le 1
x \in [-2, 2]
y \in [-2, 2]
```

A sphere, the equator on it, and its north pole:

```plot
x^2 + y^2 + z^2 = 4
(2\cos t, 2\sin t, 0)
N = (0, 0, 2)
```

A torus by two parameters, and a helix:

```plot
((2 + \cos v)\cos u, (2 + \cos v)\sin u, \sin v)
\color{red} (\cos t, \sin t, t / 4), \quad 0 \le t \le 6\pi
```

A paraboloid over a disc, in cylindrical coordinates:

```plot
z = 4 - r^2, \quad 0 \le r \le 2
```

A region inequalities bound: half a ball, drawn as its sides, seen through.

```plot
x^2 + y^2 + z^2 \le 4, \quad z \ge 0
```

A helix inside a sphere: press Translucent at the top left of the picture to see it.

```plot
x^2 + y^2 + z^2 = 4
\color{red} (\cos t, \sin t, t / 5), \quad -6 \le t \le 6
```

Polar in three dimensions is upright over its curve, as a cylinder; in a block named `plot3d`, `z = 1` is a plane, not a slider:

```plot3d
r = 1 + \cos\theta
z = 1, \quad \text{transparent}
x \in [-1, 3]
y \in [-2, 2]
```

## Points on the lines

Move the pointer along the lines: the gray dots are the zeros, the lowest point and where they meet.

```plot
y = x^2 - 2
y = x
x \in [-3, 3]
```

Where $\sin x = \cos x$: SymPy says exactly where.

```plot
y = \sin x
y = \cos x
x \in [0, 2\pi]
```

## Values from the note

$g = 9.8$, $m = 2$

The block below uses $g = 9.8$ and $m = 2$ from this section: no sliders for them, and their values are listed under the picture.

```plot
E = m g h
h \in [0, 10]
```

With `local` after the block's name, it takes no values from the note: $g$ and $m$ get Add a slider buttons.

```plot local
E = m g h
h \in [0, 10]
```

> [!example] In a callout
> Plots are drawn inside callouts and lists too.
> ```plot
> y = g x^2 / 2
> ```

## Plot a formula

$g = 9.8$

Put the cursor on the formula below and press ⌥⌘P: the block it adds has a slider for $v_0$ only, since this section gives $g$.

$$
v = v_0 - g t
$$

## See what happens

A line of this block lacks a value: the picture says so, with a button to add a slider.

```plot
y = k x^2
```
