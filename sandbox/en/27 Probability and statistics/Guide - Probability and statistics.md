What a probability and statistics course needs: drawing distributions and probabilities, drawing data, working out probabilities with Cmd+Shift+E, and looking up tables in the calculator. It writes them as such a course does: $N(\mu, \sigma^2)$ by its variance, $\operatorname{Exp}(\lambda)$ and $\operatorname{Gamma}(\alpha, \lambda)$ by their rate, and $\operatorname{Geo}(p)$ counting the trials up to the first success.

The examples are in [[Probability sample]].

## Distributions in a plot block

| Write | To draw |
| --- | --- |
| `X \sim N(0, 1)` | its density; the legend gives the mean and variance |
| `X \sim \operatorname{Bin}(10, 0.3)` | a discrete distribution, as sticks with dots |
| `P(-1.96 \le Z \le 1.96)` | that area shaded, with the probability in the legend |
| `P(\|T\| > c) = 0.05` | c worked out and both tails shaded: a critical value |
| `P(X < 2 \cup X > 6)` | a union of pieces |
| `X \sim N(\mu, 1), \quad \mu \in \{0, 1, 2\}` | one for each value, as for functions |

The distributions it knows: `N`, `\mathcal{N}`, `t_{5}` or `t(5)`, `\chi^2_{4}`, `F_{3, 10}`, `\operatorname{Bin}`, `\operatorname{Ber}`, `\operatorname{Geo}`, `\operatorname{NegBin}(k, p)`, `\operatorname{Hypergeometric}(N, M, n)`, `\operatorname{Pois}`, `\operatorname{Unif}(a, b)` or `\operatorname{Uniform}([a, b])`, `\operatorname{Uniform}(\{1, \ldots, 6\})`, `\operatorname{Exp}`, `\operatorname{Gamma}`, `\operatorname{Beta}`, `\operatorname{LogNormal}`, `\operatorname{Weibull}`, `\operatorname{Cauchy}` and `\operatorname{Laplace}`. The name may be in `\operatorname`, `\text` or `\mathrm`, or plain letters; `X \sim P(4)` is a Poisson. Parameters can be sliders.

## Data

Name the data in the block first, `D = \{2.1, 3.4, 3.9\}` (pairs: `S = \{(1, 2), (2, 2.9)\}`), then write:

- `\operatorname{hist}(D)`: a histogram, its bins by Sturges' rule; add `\text{bins} = 6` or `\text{width} = 0.5` to choose them, and `\text{density}` for a density scale (used anyway when the block has a continuous distribution, to compare with).
- `\operatorname{box}(D)`: a box plot, its whiskers out to the farthest points within 1.5 IQR and the points beyond drawn alone. The legend gives the five-number summary.
- `\operatorname{scatter}(S), \text{fit}`: points and their least-squares line; the legend gives $\hat y$, $r$ and $R^2$.

## Working out with Cmd+Shift+E

Once the note (or the line, earlier) says `$X \sim \operatorname{Bin}(10, 0.3)$`:

- `$P(X \le 3) =$` gives 0.6496; `\mathbb{P}`, `\Pr`, `|X - \mu| < 2` and `\cup` are read too.
- `$P(X > 3 \mid X > 1) =$`: a conditional probability of one variable.
- `$E[X] =$`, `$E[X^2] =$`, `$\operatorname{Var}(X) =$`, `$\operatorname{SD}(X) =$`.
- `$F_X(2) =$` and `$f_X(2) =$`: its distribution function and density (its probabilities, when discrete).
- `$\Phi(1.96) =$` and `$\Phi^{-1}(0.975) =$`, with no distribution written first.
- `$P(Z > z) = 0.025 \implies z =$` works out the critical value.
- Parameters may be symbols given values before: `$X \sim N(\mu, 15^2)$` after `$\mu = 100$`.

The values go on into a calculation, as in `$1 - P(X \le 3) =$`. When the note gives the variable no distribution, the status bar says so.

## The calculator

In the Calculator tab of the right sidebar:

| Write | For |
| --- | --- |
| `cdf(N(0,1), 1.96)` | $P(X \le 1.96)$; with two numbers, `cdf(N(0,1), -1, 1)` is $P(-1 \le X \le 1)$ |
| `pdf(Bin(10, 0.3), 3)` | the density or probability; `sf` is $P(X > x)$ and `quantile` the quantile |
| `mean(Gamma(3, 2))`, `var(…)`, `sd(…)` | a distribution's mean, variance and standard deviation |
| `normalcdf(-1.96, 1.96)`, `invNorm(0.975)`, `invT(0.975, 5)` | as a TI-84 writes them: also `tcdf`, `chi2cdf`, `Fcdf`, `binompdf`, `binomcdf`, `poissonpdf`, `poissoncdf`, `geometpdf` and others |
| `zcrit(0.025)`, `tcrit(0.025, 5)`, `chi2crit(0.05, 4)`, `Fcrit(0.05, 3, 10)` | upper-tail critical values, $P(X > c) = \alpha$ |
| `mean(2, 4, 4, 5)`, `median(…)`, `var(…)`, `sd(…)`, `sum(…)` | sample statistics of numbers; `pvar` and `psd` divide by n |

## Formula library

The Probability and Statistics pack follows STAT 4201 and 4202: distribution functions, the densities and MGFs of the distributions, transformations, the bivariate normal, order statistics, the t and F distributions, the normal approximation, the Poisson process, estimation (MLE, Fisher information, consistency), confidence intervals, tests and regression inference. Search the formula library for "order statistics", "pooled" or "continuity correction".
