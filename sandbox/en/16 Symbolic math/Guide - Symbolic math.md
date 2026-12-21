Symbolic Math (Edit, or Markdown > Math) works math out exactly with SymPy: it simplifies, expands and factors, differentiates and integrates, expands in series, solves equations and systems, finds the determinant, inverse and eigenvalues of matrices, and works out the equations of motion and Hamiltonian of a Lagrangian. Answers are exact fractions and roots, written back into the note.

## Install SymPy first

Symbolic math uses the Python under Settings, Run, which needs SymPy: run `python3 -m pip install sympy` in a terminal (with that Python in place of `python3`). Without it, the first use says how to install it.

## Simplify, expand, factor

Put the cursor after an expression and choose Simplify (⌥⌘E), Expand or Factor: the answer goes after it as `= …`. When the line already ends with `=`, only the answer goes in.

1. Open [[Symbolic math sample]], put the cursor at the end of $\cosh^2 x - \sinh^2 x$ and press ⌥⌘E: $= 1$ goes after it.
2. Simplify also works out derivatives and integrals that are written out: try ⌥⌘E after $\frac{d}{dx}\left(x^2 \sin x\right)$ or $\int_0^1 x^2\,dx$.
3. Math written with decimals gets an answer in decimals; with whole numbers and fractions only, the answer is exact.

## Real domain and range

Try Analyze Rational Function at the end of $\frac{x^2-1}{x-1}$. The hole $(1,2)$ shows that the limit is $2$ even though the original function has no value at $1$. Now analyze $x+1/x$. How do the two branches give the gap $(-2,2)$ in its range? This command starts from the full real line for each expression.

## Differentiate and integrate

Differentiate… and Integrate… ask which variable, unless there is only one. When the math says $y = …$ or $f(x) = …$, the answer is written as $\frac{dy}{dx} = …$ or $f'(x) = …$; an indefinite integral gets $+ C$.

Definite Integral… asks for the bounds too (`0`, `\pi` and `\infty` all work) and writes $\int_a^b \dots\,dx = …$; when SymPy finds no closed form, it gives the value as a decimal after $\approx$. Math written as an integral or a derivative already is worked out by Integrate, Definite Integral and Differentiate, not taken again.

4. After $\frac{1}{1 + x^2}$ in [[Symbolic math sample]], choose Definite Integral…, with `0` and `\infty` as the bounds: $\int_{0}^{\infty} \frac{1}{1 + x^2}\,dx = \frac{\pi}{2}$ goes after it.
5. After $\int_0^1 x^x\,dx$, choose Integrate…: it has no closed form, so $\approx 0.7834305107$ goes after it.
6. With part of a formula selected, a command works on the selection alone: select $(a + b)^2$ in $(a + b)^2 + c$ and choose Expand; the answer goes after the formula.

## Solve equations and systems

With the cursor in the formula, choose Solve…: every equation of the formula is solved together. Click the unknowns in the window that opens, then press Enter.

Try $x^2=9$ in a fresh section. You should see both signs. Put $x<0$ above the original equation and solve it again to keep only $-3$. For a speed, write $v\ge 0$ before solving. A velocity component can have either sign.

7. In the pulley system of [[Symbolic math sample]], choose Solve… and click $a$ and $T$: a formula below gives $T$ and $a$.
8. For math inside a line, the answer goes in the same formula, after $\Rightarrow$.

## Series

Series Expansion… asks for the variable and the point, 0 unless you write another, and writes the Taylor series there after the expression: $\cos x = 1 - \frac{x^{2}}{2} + \frac{x^{4}}{24} + O(x^{5})$. It goes to the third term that is not zero.

9. Try it after $m c^2\left(\frac{1}{\sqrt{1 - v^2/c^2}} - 1\right)$ in [[Symbolic math sample]], in $v$: the first term is the kinetic energy $\frac12 m v^2$.

## Matrices

Matrices written with `pmatrix` or `bmatrix` can be multiplied, inverted ($A^{-1}$) and transposed ($A^T$ or $A^\top$); `vmatrix` or `\det` gives the determinant. Once $A = \begin{pmatrix}…\end{pmatrix}$ is written, $A$ is that matrix in what comes after. Symbolic Math › Matrix has Inverse, Transpose, Determinant, Rank, Trace, Reduced Row Echelon Form, Kernel, Image, Eigenvalues, Characteristic Polynomial, Diagonalize and Matrix Exponential, for the matrix before the cursor.

10. At the end of $A = \begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix}$ in [[Symbolic math sample]], choose Matrix › Inverse: $A^{-1} = \frac{1}{3}\begin{pmatrix} 2 & -1 \\ -1 & 2 \end{pmatrix}$ is written after it. Try Diagonalize and Matrix Exponential too.
11. The sample has $A^{-1} =$ on a line of its own: with the cursor after the `=`, Simplify uses the $A$ named above, not $\frac{1}{A}$.
12. At the end of $B = \begin{pmatrix} 1 & 2 & 3 \\ 4 & 5 & 6 \end{pmatrix}$, choose Reduced Row Echelon Form and Kernel: $\ker B = \operatorname{span}\left\{\begin{pmatrix} 1 \\ -2 \\ 1 \end{pmatrix}\right\}$.
13. At the end of $N = \begin{pmatrix} 1 & 1 \\ 0 & 1 \end{pmatrix}$, choose Diagonalize: $N$ cannot be diagonalized, and its Jordan form $N = PJP^{-1}$ is written.

## Lagrangians

Write a Lagrangian with dots for the velocities. With the cursor in it, Equations of Motion from L writes Lagrange's equations solved for the accelerations, and Hamiltonian from L writes the momenta, $H$ and Hamilton's equations. The coordinates are the symbols whose dots are written.

14. In the pendulum of [[Symbolic math sample]], choose Equations of Motion from L: $\ddot\theta = -\frac{g \sin\theta}{l}$ appears below.
15. In the orbit, choose Hamiltonian from L and keep both $r$ and $\phi$: $\dot p_\phi = 0$ says the angular momentum is conserved.

## What symbols are taken to be

Every symbol is taken to be real. A symbol said to be positive earlier, as $x > 0$, is taken to be positive, so that $\sqrt{x^2}$ simplifies to $x$.

## With the step checks

With SymPy installed, the step checks ask it to compare the two sides exactly before marking a step as unequal; a step SymPy proves right is not marked.
