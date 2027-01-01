## Put the result in your formula

In Help > Check Environment…, check that the selected Python has SymPy. Right-click a formula or choose Edit > Symbolic Math to see the commands.

> [!exercise] Simplify %%re /\\sinh\^2 x = 1/%% %%did symbolic-simplify%%
> Put the cursor just before the final `$` and press Opt+Cmd+E (Ctrl+Alt+E on Windows and Linux) to simplify. The result goes after the expression. If you already typed `=`, Stemma adds only the result.
> > [!tip]- Missing SymPy?
> > Run `python3 -m pip install sympy` in a terminal, replacing `python3` with the Python chosen in Settings > Run.

$\cosh^2 x - \sinh^2 x$

> [!exercise] Expand %%did symbolic-expand%% %%re /3 ?a\^\{2\} ?b/%%
> With the cursor at the end of the expression, choose Symbolic Math > Expand. Find the two terms containing both a and b.
> > [!tip]- Expand just one part
> > Open [[Symbolic math sample]]. Select just the squared part of `(a + b)^2 + c` before expanding. Does the result contain c?

$(a + b)^3$

> [!exercise] Factor %%did symbolic-factor%% %%re /x - 3/%%
> Go the other way. Factor the polynomial below into a product. Can you expand the result to get back to the original?

$x^2 - 5x + 6$

## Optional · Holes and limits

> [!exercise] A hole and a limit %%did symbolic-analyze%% %%has \operatorname{Holes}%% %%has (1, 2)%% %%optional%%
> Place the cursor at the end of the original fraction and choose Analyze Rational Function. Compare the missing input with the missing output. Which coordinate of the hole gives the limit?
> > [!tip]- Another example
> > The original expression is undefined at 1 but has limit 2. Analyze `x+1/x`. Why do both branches miss all values strictly between −2 and 2?

$$
f(x)=\frac{x^2-1}{x-1}
$$

## Optional · Derivatives and integrals

Stemma evaluates derivatives and integrals already written out. If there’s more than one variable, choose which one to use.

> [!exercise] Simplify works out derivatives %%re /\\right\) =\s*\S/%% %%optional%%
> Press Opt+Cmd+E (Ctrl+Alt+E on Windows and Linux) after the derivative below.

$\frac{d}{dx}\left(x^2 \sin x\right)$

> [!exercise] Differentiate %%did symbolic-diff%% %%re /f'\(x\) =/%% %%optional%%
> With the cursor at the end of the math below, choose Differentiate…: the result is written as $f'(x) = …$.

$f(x) = x^2 e^{-x}$

> [!exercise] An indefinite integral %%did symbolic-integrate%% %%re /\+ C/%% %%optional%%
> Choose Integrate… for the math below: an indefinite integral gets $+ C$.

$y = x \ln x$

> [!exercise] A definite integral %%did symbolic-definite%% %%re /\\frac\{\\pi\}\{2\}/%% %%optional%%
> Choose Definite Integral… for the math below, with `0` as the lower limit and `\infty` as the upper.

$\frac{1}{1 + x^2}$

> [!exercise] An integral with no formula %%re /\\approx 0\.78/%% %%optional%%
> Choose Integrate… for the integral below. When SymPy cannot find a closed form, which symbol precedes the numerical result?

$\int_0^1 x^x\,dx$

## Optional · Equations and series

> [!exercise] Solve %%did symbolic-solve%% %%re /\\sqrt\{2\}/%% %%optional%%
> With the cursor in the equation below, choose Solve…, click $x$ and press Enter.

$x^2 - 2 = 0$

> [!exercise] Restrict the roots %%did symbolic-solve%% %%re /u = -3/%% %%not-re /u = 3/%% %%optional%%
> Solve the equation for $u$ with the condition below. Check why the positive root is excluded.
> Temporarily remove the condition and solve again. Compare the number of roots, then restore the condition and answer.

$u<0$

$u^2=9$

> [!exercise] Solve a system %%re /T =[^$]*a =|a =[^$]*T =/%% %%optional%%
> With the cursor in the system below, choose Solve…, click $a$ and $T$ and press Enter: a new formula below gives $T$ and $a$.

$$
T - m g = m a, \quad M g - T = M a
$$

> [!exercise] Series expansion %%did symbolic-series%% %%re /O(\\left)?\(/%% %%optional%%
> Choose Series Expansion… for the math below and pick $v$: its first term is the kinetic energy $\frac12 m v^2$.
> The default expansion point is 0. Look at the order of the remainder.

$m c^2\left(\frac{1}{\sqrt{1 - v^2/c^2}} - 1\right)$

## Optional · Matrices and Lagrangians

> [!exercise] Inverse %%did symbolic-inverse%% %%re /A\^\{-1\} =/%% %%optional%%
> With the cursor at the end of the matrix below, choose Symbolic Math > Matrix > Inverse.
> > [!tip]- Can you reuse a matrix?
> > In [[Symbolic math sample]], find the separate line `A^{-1} =` and choose Simplify after the equals sign. Then find the kernel of B and diagonalize N to see its Jordan form.

$A = \begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix}$

> [!exercise] Eigenvalues %%did symbolic-eigen%% %%optional%%
> Put the cursor in the matrix below and choose Matrix > Eigenvalues and Eigenvectors.

$A = \begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix}$

> [!exercise] Equations of motion from a Lagrangian %%did symbolic-lagrange%% %%re /\\ddot\{?\\theta\}? =/%% %%optional%%
> With the cursor in the pendulum's Lagrangian below, choose Equations of Motion from L…: $\ddot\theta = -\frac{g \sin\theta}{l}$ appears below.
> > [!tip]- From a pendulum to an orbit
> > A dot denotes a time derivative. In the orbit in [[Symbolic math sample]], choose the Hamiltonian command for L, keeping r and φ. Which equation shows conservation of angular momentum?

$$
L = \frac12 m l^2\dot\theta^2 + m g l\cos\theta
$$
