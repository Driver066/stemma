Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". Symbolic math needs SymPy in the Python chosen under Settings > Run (`python3 -m pip install sympy`). The commands are under Edit > Symbolic Math and Markdown > Math > Symbolic Math, and on the right-click menu of math. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Simplify, expand, factor

> [!exercise] Simplify %%re /\\sinh\^2 x = 1/%% %%did symbolic-simplify%%
> Put the cursor at the end of the math below (before the `$`) and press Opt+Cmd+E (Simplify): $= 1$ is written after it.

$\cosh^2 x - \sinh^2 x$

> [!exercise] Simplify works out derivatives %%re /\\right\) =\s*\S/%%
> Press Opt+Cmd+E after the derivative below.

$\frac{d}{dx}\left(x^2 \sin x\right)$

> [!exercise] Expand %%did symbolic-expand%% %%re /3 ?a\^\{2\} ?b/%%
> Put the cursor at the end of the math below and choose Symbolic Math > Expand.

$(a + b)^3$

> [!exercise] Factor %%did symbolic-factor%% %%re /x - 3/%%
> In the same way, choose Factor for the math below.

$x^2 - 5x + 6$

> [!exercise] A hole and a limit %%did symbolic-analyze%% %%has \operatorname{Holes}%% %%has (1, 2)%%
> Place the cursor at the end of the original fraction and choose Analyze Rational Function. Compare the missing input with the missing output. Which coordinate of the hole gives the limit?

$$
f(x)=\frac{x^2-1}{x-1}
$$

## Derivatives and integrals

> [!exercise] Differentiate %%did symbolic-diff%% %%re /f'\(x\) =/%%
> With the cursor at the end of the math below, choose Differentiate…: the result is written as $f'(x) = …$.

$f(x) = x^2 e^{-x}$

> [!exercise] An indefinite integral %%did symbolic-integrate%% %%re /\+ C/%%
> Choose Integrate… for the math below: an indefinite integral gets $+ C$.

$y = x \ln x$

> [!exercise] A definite integral %%did symbolic-definite%% %%re /\\frac\{\\pi\}\{2\}/%%
> Choose Definite Integral… for the math below, with `0` as the lower limit and `\infty` as the upper.

$\frac{1}{1 + x^2}$

> [!exercise] An integral with no formula %%re /\\approx 0\.78/%%
> Choose Integrate… for the integral below: it has no formula, so an approximate value is written.

$\int_0^1 x^x\,dx$

## Equations and series

> [!exercise] Solve %%did symbolic-solve%% %%re /\\sqrt\{2\}/%%
> With the cursor in the equation below, choose Solve…, click $x$ and press Enter.

$x^2 - 2 = 0$

> [!exercise] Restrict the roots %%did symbolic-solve%% %%re /u = -3/%% %%not-re /u = 3/%%
> Solve the equation for $u$ with the condition below. Check why the positive root is excluded.

$u<0$

$u^2=9$

> [!exercise] Solve a system %%re /T =[^$]*a =|a =[^$]*T =/%%
> With the cursor in the system below, choose Solve…, click $a$ and $T$ and press Enter: a new formula below gives $T$ and $a$.

$$
T - m g = m a, \quad M g - T = M a
$$

> [!exercise] Series expansion %%did symbolic-series%% %%re /O(\\left)?\(/%%
> Choose Series Expansion… for the math below and pick $v$: its first term is the kinetic energy $\frac12 m v^2$.

$m c^2\left(\frac{1}{\sqrt{1 - v^2/c^2}} - 1\right)$

## Matrices and Lagrangians

> [!exercise] Inverse %%did symbolic-inverse%% %%re /A\^\{-1\} =/%%
> With the cursor at the end of the matrix below, choose Symbolic Math > Matrix > Inverse.

$A = \begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix}$

> [!exercise] Eigenvalues %%did symbolic-eigen%%
> Put the cursor in the matrix below and choose Matrix > Eigenvalues and Eigenvectors.

$A = \begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix}$

> [!exercise] Equations of motion from a Lagrangian %%did symbolic-lagrange%% %%re /\\ddot\{?\\theta\}? =/%%
> With the cursor in the pendulum's Lagrangian below, choose Equations of Motion from L…: $\ddot\theta = -\frac{g \sin\theta}{l}$ appears below.

$$
L = \frac12 m l^2\dot\theta^2 + m g l\cos\theta
$$
