Turn this note into a `.tex` file with File > Export to LaTeX (Export to LaTeX and Build PDF builds it too), or into a PDF with File > Export to PDF…, and compare the two.

## Math

The roots of $ax^2 + bx + c = 0$ are

$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$

## Callouts

> [!theorem] Vieta's formulas
> $x_1 + x_2 = -\dfrac{b}{a}$ and $x_1 x_2 = \dfrac{c}{a}$.

> [!proof]
> Expand $a(x - x_1)(x - x_2)$ and compare its coefficients with $ax^2 + bx + c$.

## Lists and tables

- The discriminant is $\Delta = b^2 - 4ac$
- $\Delta > 0$: two different real roots

| $\Delta$ | Roots |
| --- | --- |
| $> 0$ | Two different real roots |
| $= 0$ | One repeated real root |
| $< 0$ | Two complex conjugate roots |

## Code

```python
import cmath

def roots(a, b, c):
    d = cmath.sqrt(b * b - 4 * a * c)
    return (-b + d) / (2 * a), (-b - d) / (2 * a)
```

## Plots

With $a := 2$ given here, the plot below uses it. Settings > LaTeX > Plots chooses whether it goes into the LaTeX as a picture beside the file or as TikZ.

```plot
y = a \sin x
x \in [-2\pi, 2\pi]
```

## Footnotes and highlights

The ==discriminant== decides how many roots there are[^1].

[^1]: Among the real numbers.
