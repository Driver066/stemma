Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". How to write each is in [[Guide - Probability and statistics]]. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Distributions

> [!exercise] A first distribution %%re /^```plot\n[^`]*\\sim N\(0, ?1\)[^`]*\n```/m%%
> Below, write a plot block with one line, `X \sim N(0, 1)`. Move the cursor out of it: the legend gives the mean and the variance.

> [!exercise] Shade a probability %%re /^P\(-1\.96 \\le Z \\le 1\.96\)/m%%
> Add a line `P(-1.96 \le Z \le 1.96)` to the block below: the middle is shaded, and the legend gives about 0.95.

```plot
Z \sim N(0, 1)
```

> [!exercise] A critical value %%re /^P\(\|T\| > c\) = 0\.05/m%%
> Add a line `P(|T| > c) = 0.05` to the block below: both tails are shaded, and the legend gives c ≈ 2.228.

```plot
T \sim t_{10}
```

> [!exercise] A discrete distribution %%re /^X \\sim \\operatorname\{Pois\}\(4\)/m%% %%re /^P\(X \\le 2\)/m%%
> Write a block whose first line is `X \sim \operatorname{Pois}(4)` and second `P(X \le 2)`.

## Data

> [!exercise] A box plot %%re /^\\operatorname\{box\}\(D\)/m%%
> Add a line `\operatorname{box}(D)` to the block below: the box plot goes under the histogram, and the legend gives the five-number summary.

```plot
D = \{2.1, 3.4, 3.9, 4.4, 4.6, 5.0, 5.2, 5.5, 6.1, 6.8, 7.1, 9.8\}
\operatorname{hist}(D)
```

> [!exercise] A regression line %%re /\\operatorname\{scatter\}\(S\), ?\\text\{fit\}/%%
> Add `, \text{fit}` at the end of the block's last line below: the least-squares line is drawn, and the legend gives $\hat y$ and $r$.

```plot
S = \{(1, 2.0), (2, 2.9), (3, 4.2), (4, 4.8), (5, 6.1), (6, 6.9)\}
\operatorname{scatter}(S)
```

## Working out with Cmd+Shift+E

> [!given] For the next two exercises
> $X \sim \operatorname{Bin}(10, 0.3)$

> [!exercise] A probability %%re /P\(X \\le 3\) = ?0\.6496/%% %%did evaluate-math%%
> Put the cursor after the equals sign in the probability formula below, before the closing dollar sign, and press Cmd+Shift+E.

$P(X \le 3) =$

> [!exercise] Mean and variance %%re /E\[X\] = ?3/%% %%re /\\operatorname\{Var\}\(X\) = ?2\.1/%%
> Use the binomial distribution at the start of this section to work out the mean and variance.

$E[X] =$, $\operatorname{Var}(X) =$

> [!exercise] Solve for a critical value %%re /z = ?1\.96/%%
> Put the cursor after the last equals sign and press Cmd+Shift+E: z is worked out so that the upper tail is 0.025.

$Z \sim N(0, 1)$

$P(Z > z) = 0.025 \implies z =$

## The calculator and the formula library

> [!exercise] A t table in the calculator %%re /2\.228/%%
> Press Ctrl+Opt+2 (Windows and Linux: Ctrl+Alt+Shift+2) to open the calculator, and work out `invT(0.975, 10)` or `tcrit(0.025, 10)`. Put the cursor on the empty line below, and click Insert into Note on that entry in the calculator's history.

> [!exercise] Order statistics %%re /f_\{\(k\)\}/%%
> Search the formula library for "order statistics" and insert that formula below.
