# Symbolic math

Symbolic Math (in the Edit menu, in Markdown > Math and on a right-click on math) works math out exactly with SymPy: simplify, expand, factor, differentiate, integrate, series, limits and residues, solve equations and systems, the determinant, inverse and eigenvalues of matrices, and the equations of motion and Hamiltonian of a Lagrangian. Results are exact fractions and roots, written back into the note.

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
| Series Expansion… | | Asks for the variable and the point, as `0`, `1`, `i` or `\infty`; writes the Taylor or Laurent series there in powers of $z - a$, to the third term that is not zero, with $O(\dots)$ |
| Solve… | | Solves every equation in the math together; pick the unknowns in the window and press Enter |
| Eigenvalues and Eigenvectors | | Of the matrix in the math at the cursor |
| Characteristic Polynomial | | Of the matrix in the math at the cursor |
| Equations of Motion from L… | | Lagrange's equations, solved for the accelerations $\ddot q$ |
| Hamiltonian from L… | | The momenta $p_q$, the Hamiltonian $H$ and Hamilton's equations |

## Where results go

- Simplify, Expand and Factor: with the cursor after the math, the result follows as `= …`; when an `=` is already there, only the result is added.
- After $y = …$ or $f(x) = …$, a derivative is written as $\frac{dy}{dx} = …$ or $f'(x) = …$.
- Solve: for display math the results go in new math below; for inline math they follow in the same math after $\Rightarrow$.
- Math with decimals gets decimal results; with only whole numbers and fractions, results are exact fractions and roots.

## Limits and residues

Simplify works out a limit or a residue that is written:

- `\lim_{z \to 0} \frac{\sin z}{z}` gives $= 1$; `\lim_{x \to 0^{+}}` and `0^{-}` are one-sided, and `\infty` can be the point.
- `\operatorname{Res}_{z = i} \frac{1}{z^2 + 1}` gives $= -\frac{i}{2}$.
- At an essential singularity, as of $e^{1/z}$ at 0, SymPy may find no residue or series; Stemma says so.

## Matrices

Matrices written with `pmatrix` or `bmatrix` can be multiplied, inverted ($A^{-1}$) and transposed ($A^T$); `vmatrix` or `\det` gives the determinant.

## Lagrangians

Write the Lagrangian with dots for the velocities, as $L = \frac12 m l^2\dot\theta^2 + m g l\cos\theta$. The coordinates are the symbols whose dots are written; with more than one, the window lets you choose. Time written in $L$, as in $\cos(\omega t)$, stays time.

- Equations of Motion from L writes $\ddot\theta = -\frac{g \sin\theta}{l}$ in new math below.
- Hamiltonian from L writes $p_\theta = m l^2\dot\theta$ and $H$, and below them Hamilton's equations, as $\dot p_\theta = -\frac{\partial H}{\partial\theta} = \dots$. A cyclic coordinate gets $\dot p = 0$.

## What symbols are taken to be

Every symbol is taken to be real. A symbol after $x > 0$ (in the values the formula can use, as Values to use under Settings > Math says) is taken to be positive, so $\sqrt{x^2}$ simplifies to $x$. In math about complex numbers (with $i$, a conjugate, a residue, $\operatorname{Log}$, or after $z \in \mathbb{C}$), $z$, $w$ and $\zeta$ are complex and $\log$ is the natural logarithm.
