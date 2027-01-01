Working with complex numbers is checked step by step, as any working is. The mistakes below are made on purpose: see which are marked.

## Arithmetic with i

$$
A = (1 + 2i)(3 - i) = 3 - i + 6i - 2i^2 = 5 + 5i
$$

$$
B = \frac{1}{1 + i} = \frac{1 - i}{(1 + i)(1 - i)} = \frac{1 - i}{2}
$$

$$
C = (2 + i)^2 = 4 + 4i + i^2 = 5 + 4i
$$

## Conjugates

> [!given]
> $z, w \in \mathbb{C}$

$$
P = \overline{z w} = \bar z \, \bar w
$$

$$
Q = |z|^2 = z \bar z = \bar z^2
$$

## Principal values and branches

> [!given]
> $z, w \in \mathbb{C}$

$\operatorname{Log}$ and $\operatorname{Arg}$ are principal values, with the argument in $(-\pi, \pi]$. $\log$, $\arg$ and powers such as $z^{1/2}$ have many values.

$$
L_1 = \operatorname{Log}(z w) = \operatorname{Log} z + \operatorname{Log} w
$$

$$
L_2 = \log(z w) = \log z + \log w
$$

### Another branch

> [!given]
> $0 < \arg z \le 2\pi$

$$
L_3 = \log(-i) = \frac{3\pi i}{2}
$$

## Limits, residues and series

$$
\lim_{z \to 0} \frac{\sin z}{z}
$$

$$
\operatorname{Res}_{z = i} \frac{1}{z^2 + 1}
$$

$$
\frac{1}{z(z - 1)}
$$

## Pictures

```plot
w = \frac{z - 1}{z + 1}
```

```plot
w = z^2, \quad \text{grid}
```
