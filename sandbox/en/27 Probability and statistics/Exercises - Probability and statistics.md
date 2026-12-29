## Read a probability from a plot

Start a `plot` block with the distribution, then add a probability on the next line. The second parameter of $N(\mu,\sigma^2)$ is the variance. See [[Probability sample]] for more plots.

> [!exercise] A first distribution %%re /^```plot\n[^`]*\\sim N\(0, ?1\)[^`]*\n```/m%%
> Create a `plot` block below and enter `X \sim N(0, 1)`. Move the cursor outside the block and read the mean and variance in the legend.
>
> > [!tip]- How to start a plot block
> > Start with three backticks followed by `plot`. Enter the distribution on the next line and close with three backticks on their own line.

> [!exercise] Shade a probability %%re /^P\(-1\.96 \\le Z \\le 1\.96\)/m%%
> Add a line `P(-1.96 \le Z \le 1.96)` to the block below: the middle is shaded, and the legend gives about 0.95.

```plot
Z \sim N(0, 1)
```

> [!exercise] A critical value %%re /^P\(\|T\| > c\) = 0\.05/m%%
> Given a tail probability, you can also find the cutoff. Add `P(|T| > c) = 0.05` to the block below and read the critical value c.
>
> > [!tip]- Check your plot
> > The two tails add up to 0.05, or 0.025 each. With 10 degrees of freedom, c is about 2.228.

```plot
T \sim t_{10}
```

## Optional · Discrete distributions and sample data

> [!exercise] A discrete distribution %%re /^X \\sim \\operatorname\{Pois\}\(4\)/m%% %%re /^P\(X \\le 2\)/m%% %%optional%%
> In a new `plot` block enter `X \sim \operatorname{Pois}(4)`, then `P(X \le 2)` on the next line. Look for the dots and stems of the discrete distribution.

> [!exercise] A box plot %%re /^\\operatorname\{box\}\(D\)/m%% %%optional%%
> Add a line `\operatorname{box}(D)` to the block below: the box plot goes under the histogram, and the legend gives the five-number summary.
>
> > [!tip]- Try this next
> > Add `, \text{bins} = 6` to the histogram line. Does changing the bins affect the five-number summary?

```plot
D = \{2.1, 3.4, 3.9, 4.4, 4.6, 5.0, 5.2, 5.5, 6.1, 6.8, 7.1, 9.8\}
\operatorname{hist}(D)
```

> [!exercise] A regression line %%re /\\operatorname\{scatter\}\(S\), ?\\text\{fit\}/%% %%optional%%
> Add `, \text{fit}` at the end of the block's last line below: the least-squares line is drawn, and the legend gives $\hat y$ and $r$.

```plot
S = \{(1, 2.0), (2, 2.9), (3, 4.2), (4, 4.8), (5, 6.1), (6, 6.9)\}
\operatorname{scatter}(S)
```

## Optional · Compute probabilities and moments in a formula

> [!given] For the next two exercises
> $X \sim \operatorname{Bin}(10, 0.3)$

> [!exercise] A probability %%re /P\(X \\le 3\) = ?0\.6496/%% %%did evaluate-math%% %%optional%%
> Press Cmd/Ctrl+Shift+E after the equals sign and before the closing `$`. The calculation uses the distribution above.

$P(X \le 3) =$

> [!exercise] Mean and variance %%re /E\[X\] = ?3/%% %%re /\\operatorname\{Var\}\(X\) = ?2\.1/%% %%optional%%
> Use the binomial distribution at the start of this section to work out the mean and variance.
>
> > [!tip]- Try this next
> > Compare the results with `np` and `np(1−p)`. Try `P(X > 3 \mid X > 1) =` for a conditional probability.

$E[X] =$, $\operatorname{Var}(X) =$

> [!exercise] Solve for a critical value %%re /z = ?1\.96/%% %%optional%%
> Use the standard normal distribution this time. Press Cmd/Ctrl+Shift+E after the last equals sign to find z with an upper tail of 0.025.

$Z \sim N(0, 1)$

$P(Z > z) = 0.025 \implies z =$

## Optional · Calculator and formula library

> [!exercise] A t table in the calculator %%re /2\.228/%% %%optional%%
> Press Ctrl+Opt+2 (Windows and Linux: Ctrl+Alt+Shift+2) to open the calculator, and work out `invT(0.975, 10)` or `tcrit(0.025, 10)`. Put the cursor on the empty line below, and click Insert into Note on that entry in the calculator's history.
>
> > [!tip]- Try this next
> > `invT` takes the cumulative probability on the left, while `tcrit` uses the right tail. Compare the result with your two-tailed plot.

> [!exercise] Order statistics %%re /f_\{\(k\)\}/%% %%optional%%
> Search the formula library for "order statistics" and insert that formula below.
