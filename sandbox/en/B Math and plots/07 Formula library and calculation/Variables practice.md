A cart of mass $m = 1.5\,\mathrm{kg}$, with $g = 9.81\,\mathrm{m/s^2}$. This line comes before the first heading, so every section below can use it.

## Problem 1: a slope

> [!given] Given
> The slope is at $\theta = 30^\circ$ and $L = 2\,\mathrm{m}$ long, with $0 < \mu < 1$.

The weight along the slope is $F = m g \sin\theta$, and the cart speeds up at $a = g \sin\theta$.

Put the cursor on this line and look at the Variables and Assumptions page of the right sidebar: $m$ and $g$ from above, $\theta$ and $L$ from the callout (marked Given), and the values worked out for $F$ and $a$ under them.

The time to reach the bottom is $t = \sqrt{2L/a}$: with the cursor after this line, $t$ has a value too.

## Problem 2: another value

$m$ was given before; this problem has another cart:

$m = 3\,\mathrm{kg}$

$p = m v$

$v = 4\,\mathrm{m/s}$

Put the cursor here: $m$ says it was given once before and the last counts, and its value is 3 kg. $p$ comes before $v$, so it has no value on the page: press Cmd/Ctrl+Shift+E at the end of the `$p = m v$` line above, then try moving it after $v$.

$h = 2y$

Neither $h$ nor $y$ has a value before this, so $h$ shows only its expression. Change the line above to $h = 2m$ and see its value come.

## Problem 3: functions, matrices and conditions

$f(x) = x^2 - 4x + 3$, $A = \begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix}$, $[E] = \mathrm{eV}$

$x > 0$, $n \in \mathbb{Z}$, $k \neq 0$

Place the cursor between these parentheses () and choose View > Variables and Assumptions to open the right sidebar.

1. Find the Functions, Matrices, Units given alone and Conditions groups in the sidebar. Under Conditions, $x > 0$ has the note “Symbolic math takes it as positive”. With this assumption, $\sqrt{x^2}$ simplifies to $x$.
2. **Insert the matrix name**. Hover over $A$ under Matrices and click the ↵ button that appears on the right. You should see $A$ between the parentheses above.
3. **Jump to the definition**. This time, click the matrix $A$ itself in the sidebar. The cursor jumps to its definition in the problem.

You can also click units and conditions to jump to where they were written. Only entries under Values, Functions and Matrices have an insert button.

## Problem 4: which values count

This section does not see the values of Problems 2 and 3: the top of the page says "This section: Problem 4: which values count", and $m$ is 1.5 kg again (from before the first heading).

Switch the page's menu from This section to Whole file: the values of the earlier problems all show, and $m$ becomes 3 kg. Switch it back afterwards (it is Values to use under Settings > Math).

## Problem 5: a value or an equation, a condition or a check

A double well: $V_0 = 4.00\,\mathrm{J}$, $a = 2.00\,\mathrm{m}$, starting at $x_0 = 2.00\,\mathrm{m}$ with energy $E = 1.00\,\mathrm{J}$, and $V(x) = V_0 \left[\left(\frac{x}{a}\right)^2 - 1\right]^2$.

First the potential where it starts: $V(x_0) = 4\,\mathrm{J} \cdot (0)^2 = 0\,\mathrm{J}$

Since $V(x_0) \le E$, the start can be reached. Set the potential equal to the energy for the turning points:

$E = V(x)$

Put the cursor here and look at the Variables and Assumptions page:

- $V(x_0) = 0\,\mathrm{J}$ is the value of a function at a point: it gives $V$ no value.
- $E = V(x)$ is under Equations: $E$ was 1.00 J already and $x$ on the right has no value, so it is an equation to solve for $x$, and $E$ stays 1.00 J.
- $V(x_0) \le E$ is under Checks, marked Holds with $0\,\mathrm{J} \le 1\,\mathrm{J}$: all its symbols have values, so it is a check, not a condition of the problem.

Press Cmd/Ctrl+Shift+E after the equals sign below: it uses $E = 1.00\,\mathrm{J}$.

$\frac{E}{V_0} =$

Two cases to solve:

Case 1: $\left(\frac{x}{a}\right)^2 = \frac{1}{2} \implies x = \pm\sqrt{2}\,\mathrm{m}$

Case 2: $\left(\frac{x}{a}\right)^2 = \frac{3}{2} \implies x = \pm\sqrt{6}\,\mathrm{m}$

Put the cursor here: both are under Solutions, results rather than values of $x$, the later not in place of the earlier. To go on with one, give it a name of its own, as $x_1 = \sqrt{2}\,\mathrm{m}$.

Then try saying it outright: change `$E = V(x)$` to `$E := V(x)$` and it goes back under Values (always a value); `$E \overset{!}{=} V(x)$` is always an equation; change `$V(x_0) \le E$` to `$V(x_0) \overset{?}{>} E$` and the check says Does not hold.
