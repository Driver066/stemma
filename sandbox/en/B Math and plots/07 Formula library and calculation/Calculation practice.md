A body of mass $m = 2\,\mathrm{kg}$ falls from a height $h = 3\,\mathrm{m}$, with $g = 9.81\,\mathrm{m/s^2}$. This line comes before the first heading, so every section below can use these values.

## Giving symbols values

Put the cursor after the `=` below (before the `$`) and press Cmd/Ctrl+Shift+E:

$U = m g h =$

Its speed when it lands:

$v = \sqrt{2 g h} =$

A function defined before works with quantities with units too:

$E_p(y) = m g y$

$E_p(h) =$

In $W = -\frac{\kappa}{r}$ only $r$ has no value, with $\kappa = 36.0\,\mathrm{J \cdot m}$ and $r_0 = 4.00\,\mathrm{m}$. Called at $r$ with a subscript, it is taken as a function of $r$:

$W(r_0) =$

A long formula broken over lines, with only `=` on the next line: put the cursor after it and press Cmd/Ctrl+Shift+E, and it is worked out with the line above:

$$
E_{tot} = U + W(r_0)
=
$$

An equation with several solutions gets them all, exact when its numbers are; for decimals, end with `\approx` instead of `=`:

$-\frac{9}{2} q^2 + 36 q - 36 = 0 \implies q =$

## Checking equations

Put the cursor at the end of an equation and press Cmd/Ctrl+Shift+E:

$2\,\mathrm{m} \cdot 3\,\mathrm{N} = 6\,\mathrm{J}$

$1\,\mathrm{N} = 1\,\mathrm{kg}$

## Solving for a symbol

With $F = 10\,\mathrm{N}$, find the acceleration (cursor at the end):

$F = m a$

For speed, specify $v \ge 0$. Remove the condition and repeat to see both possible signs of the velocity component.

To get one symbol out of an equation, write `\implies v =` after it, put the cursor after the last `=` and press Cmd/Ctrl+Shift+E: the equation before it is solved. The $v$ worked out under "Giving symbols values" above does not count here:

$$
8\,\mathrm{J} = \frac{1}{2} \cdot m \cdot v^2 \implies v =
$$

## Making the operation explicit

Press Cmd/Ctrl+Shift+E at the end of the first line. Choose addition and work it out again. Choose multiplication on the second line. Compare $\frac73$ and $\frac23$, then try a repeating decimal and a percentage. Finally, enter `3 1/2 ft to in` in the calculator and check for 42 inches.

$2\frac13 =$

$2\frac13 =$

$0.1\overline{6} =$

$200 \times 15\% =$

## Inserting a formula

Insert "Kinetic energy" from the formula library here, then Tab through it to put in the values above:

## Other ways of writing values

A unit given alone, a chain, a definition and an approximate value all work:

$[M] = \mathrm{kg}$, $M = 5$, $v_0 = \frac{6\,\mathrm{m}}{2\,\mathrm{s}} = 3\,\mathrm{m/s}$, $k := 2$, $c \approx 3.0 \times 10^{8}\,\mathrm{m/s}$

$p = M v_0 =$

$E = M c^2 =$

## Values to use

The $M$ of the section above cannot be used in this one: Values to use under Settings > Math is This section by default. A value given in this section can:

$k = 2$

Press Cmd/Ctrl+Shift+E below: $k$ becomes 2 and $M$ is kept as a symbol (giving $2 M$), and a hint beside the formula says M has no value in this section. Undo, set Values to use to Whole file and press it again, and a number is worked out ($10$).

$M k =$

## Exact or decimal

With whole numbers and fractions only, `=` gives an exact fraction and `\approx` the decimal. Put the cursor at the end of each line below and press Cmd/Ctrl+Shift+E:

$\int_1^2 4x^3 - 7x^2 + 2x + 2\,dx =$

$\int_1^2 4x^3 - 7x^2 + 2x + 2\,dx \approx$

## One key for most math

What numbers cannot work out goes to SymPy (which must be installed), and the result goes after the equals sign all the same. Put the cursor at the end of each line below and press Cmd/Ctrl+Shift+E:

$$
A = \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix},
\qquad \det A =
$$

$A^{-1} =$

$\lim_{x \to 0} \frac{\sin x}{x} =$

$(1 + 2i)(3 - i) =$

$\binom{5}{2} =$

$\arctan 1 =$

Symbols without a value are worked out as symbols, and a hint beside the formula says which have none:

$(x + 1)^2 - x^2 =$

When the equation has symbols without a value, the symbol after `\implies` is solved for with them (both solutions written):

$p = \frac{1}{2} \rho u^2 \implies u =$

With the cursor at the end of an equation, every solution:

$x^2 - 5x + 6 = 0$

Sums and products can have bounds, to infinity or a letter too:

$\sum_{k=1}^{100} k =$

$\sum_{k=1}^{\infty} \frac{1}{k^2} =$

$\sum_{k=1}^{n} k =$

$\prod_{k=1}^{5} k =$

Logarithms can have a base. Try both ways of writing angles in degrees, `^\circ` and `\degree`.

$\log_2 8 =$

$\sin 30^\circ =$

$\cos 45\degree =$

Define a function, then find its value at 3.

$f(x) = x^2 + 1$

$f(3) =$

Which values of $x$ give 10? Put the cursor after the last `=` and press Cmd/Ctrl+Shift+E.

$f(x) = 10 \implies x =$

A derivative at a point:

$f'(2) =$

$\left. \frac{d}{dx} \left(x^3\right) \right|_{x = 2} =$

## Defined symbols and derivatives by time

A symbol defined with others is put in where it is used. Put the cursor after each equals sign and press Cmd/Ctrl+Shift+E.

$s = 3t^2$

$s + 1 =$

$\dot s =$

$\ddot s =$

Coordinates with nothing about time in them: the letters coordinates are written with, as $r$ and $\theta$, change with time, and the others, as $\alpha$, are constants. Write $\alpha(t)$ or $\dot\alpha$ somewhere to have $\alpha$ change too.

$$
x = r\cos\theta, \quad y = r\sin\theta, \quad z = \alpha r
$$

$\dot x =$

$$
v^{2} = \dot{x}^{2} + \dot{y}^{2} + \dot{z}^{2} =
$$

The derivative of a symbol nothing defines is not taken (it would be 0): a hint beside the formula says to define it first.

$\frac{dq}{dt} =$
