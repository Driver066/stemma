## The normal distribution and 68–95–99.7

```plot
Z \sim N(0, 1)
P(-1.96 \le Z \le 1.96)
```

With $Z \sim N(0, 1)$, $P(|Z| \le 1) = 0.6827$ and $P(|Z| \le 2) = 0.9545$.

## A binomial distribution

```plot
X \sim \operatorname{Bin}(10, 0.3)
P(X \le 3)
```

$X \sim \operatorname{Bin}(10, 0.3)$: $P(X \le 3) = 0.6496$, $E[X] = 3$, $\operatorname{Var}(X) = 2.1$.

## A critical value of t

With 10 degrees of freedom, two-sided 5%:

```plot
T \sim t_{10}
P(|T| > c) = 0.05
```

The more degrees of freedom, the nearer the standard normal:

```plot
T \sim t(\nu), \quad \nu \in \{1, 3, 30\}
Z \sim N(0, 1)
```

## Chi-square

```plot
Y \sim \chi^2_{4}
P(Y > c) = 0.05
```

## A confidence interval

A sample of $n = 16$ with $\bar x = 52.3$ and $s = 4.1$; the 95% interval is $\bar x \pm t_{0.025, 15}\, s / \sqrt{n}$:

$T \sim t_{15}$, $P(T > c) = 0.025 \implies c = 2.131$

$\bar x - c \frac{s}{\sqrt n} = 50.12$, $\bar x + c \frac{s}{\sqrt n} = 54.48$

## Data

```plot
D = \{2.1, 3.4, 3.9, 4.4, 4.6, 5.0, 5.2, 5.5, 6.1, 6.8, 7.1, 9.8\}
\operatorname{hist}(D)
\operatorname{box}(D)
```

```plot
S = \{(1, 2.0), (2, 2.9), (3, 4.2), (4, 4.8), (5, 6.1), (6, 6.9)\}
\operatorname{scatter}(S), \text{fit}
```
