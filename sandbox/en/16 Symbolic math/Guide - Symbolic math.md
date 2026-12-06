Edit > Symbolic Math works math out exactly with SymPy: it simplifies, expands and factors, differentiates and integrates, solves equations and systems, and finds the determinant, inverse and eigenvalues of matrices. Answers are exact fractions and roots, written back into the note.

## Install SymPy first

Symbolic math uses the Python under Settings, Run, which needs SymPy: run `python3 -m pip install sympy` in a terminal (with that Python in place of `python3`). Without it, the first use says how to install it.

## Simplify, expand, factor

Put the cursor after an expression and choose Simplify (⌥⌘E), Expand or Factor: the answer goes after it as `= …`. When the line already ends with `=`, only the answer goes in.

1. Open [[Symbolic math sample]], put the cursor at the end of $\cosh^2 x - \sinh^2 x$ and press ⌥⌘E: $= 1$ goes after it.
2. Simplify also works out derivatives and integrals that are written out: try ⌥⌘E after $\frac{d}{dx}\left(x^2 \sin x\right)$ or $\int_0^1 x^2\,dx$.
3. Math written with decimals gets an answer in decimals; with whole numbers and fractions only, the answer is exact.

## Differentiate and integrate

Differentiate… and Integrate… ask which variable, unless there is only one. When the math says $y = …$ or $f(x) = …$, the answer is written as $\frac{dy}{dx} = …$ or $f'(x) = …$; an indefinite integral gets $+ C$.

## Solve equations and systems

With the cursor in the formula, choose Solve…: every equation of the formula is solved together. Click the unknowns in the window that opens, then press Enter.

4. In the pulley system of [[Symbolic math sample]], choose Solve… and click $a$ and $T$: a formula below gives $T$ and $a$.
5. For math inside a line, the answer goes in the same formula, after $\Rightarrow$.

## Matrices

Matrices written with `pmatrix` or `bmatrix` can be multiplied, inverted ($A^{-1}$) and transposed ($A^T$); `vmatrix` or `\det` gives the determinant. With the cursor in a formula with a matrix, choose Eigenvalues and Eigenvectors, or Characteristic Polynomial.

## What symbols are taken to be

Every symbol is taken to be real. A symbol said to be positive earlier, as $x > 0$, is taken to be positive, so that $\sqrt{x^2}$ simplifies to $x$.

## With the step checks

With SymPy installed, the step checks ask it to compare the two sides exactly before marking a step as unequal; a step SymPy proves right is not marked.
