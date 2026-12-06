# Symbolic math

Edit > Symbolic Math works math out exactly with SymPy: simplify, expand, factor, differentiate, integrate, solve equations and systems, and the determinant, inverse and eigenvalues of matrices. Results are exact fractions and roots, written back into the note.

## Install SymPy first

Symbolic math uses the Python chosen under Settings > Run, which needs SymPy: run `python3 -m pip install sympy` in a terminal (with that Python in place of `python3`). Without it, the first use says how to install it.

## Commands

| Command | Keys | Does |
| --- | --- | --- |
| Simplify | Cmd/Ctrl+Opt/Alt+E | Simplifies, and works out derivatives and integrals written out |
| Expand | | Multiplies out products and powers |
| Factor | | Splits into factors |
| Differentiate… | | Asks for the variable; with one variable it just works it out |
| Integrate… | | Asks for the variable; indefinite integrals get $+ C$ |
| Solve… | | Solves every equation in the math together; pick the unknowns in the window and press Enter |
| Eigenvalues and Eigenvectors | | Of the matrix in the math at the cursor |
| Characteristic Polynomial | | Of the matrix in the math at the cursor |

## Where results go

- Simplify, Expand and Factor: with the cursor after the math, the result follows as `= …`; when an `=` is already there, only the result is added.
- After $y = …$ or $f(x) = …$, a derivative is written as $\frac{dy}{dx} = …$ or $f'(x) = …$.
- Solve: for display math the results go in new math below; for inline math they follow in the same math after $\Rightarrow$.
- Math with decimals gets decimal results; with only whole numbers and fractions, results are exact fractions and roots.

## Matrices

Matrices written with `pmatrix` or `bmatrix` can be multiplied, inverted ($A^{-1}$) and transposed ($A^T$); `vmatrix` or `\det` gives the determinant.

## What symbols are taken to be

Every symbol is taken to be real. A symbol after $x > 0$ (in the values the formula can use, as Values to use under Settings > Math says) is taken to be positive, so $\sqrt{x^2}$ simplifies to $x$.
