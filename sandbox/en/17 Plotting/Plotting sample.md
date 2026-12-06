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

## Parameters and sliders

A damped oscillation: drag $\gamma$ and $\omega$.

```plot
x(t) = A e^{-\gamma t}\cos(\omega t)
A = 1
\gamma = 0.3, \quad 0 \le \gamma \le 2
\omega = 4
t \in [0, 10]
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

## Plot a formula

Put the cursor on the formula below and press ⌥⌘P:

$$
v = v_0 - g t
$$

## See what happens

A line of this block lacks a value: the picture says so, with a button to add a slider.

```plot
y = k x^2
```
