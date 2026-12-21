# Symbolic math

Symbolic Math (in the Edit menu, in Markdown > Math and on a right-click on math) works math out exactly with SymPy: simplify, expand, factor, differentiate, integrate, series, limits and residues, solve equations and systems, the inverse, transpose, determinant, rank, row reduced form, kernel, eigenvalues, diagonalization and exponential of matrices, the equations of motion and Hamiltonian of a Lagrangian, and number theory and fields for abstract algebra. Results are exact fractions and roots, written back into the note.

To fill in a result after an equals sign (`\det A =`, `\lim_{x \to 0} \frac{\sin x}{x} =`, `(x+1)^2 - x^2 =`, solving `x^2 - 5x + 6 = 0`), no command needs choosing: [Work Out Result](07-formulas.md#one-key-for-most-math) (Cmd/Ctrl+Shift+E) hands it to SymPy. The commands here are for the rest, as diagonalizing, choosing an unknown to solve for, or differentiating and integrating by a variable.

## Install SymPy first

Symbolic math uses the Python chosen under Settings > Run, which needs SymPy: run `python3 -m pip install sympy` in a terminal (with that Python in place of `python3`). Where Linux refuses to install into the system's Python, use a virtual environment or `sudo apt install python3-sympy`. Without it, the first use says how to install it.

## Commands

| Command | Keys | Does |
| --- | --- | --- |
| Simplify | Cmd/Ctrl+Opt/Alt+E | Simplifies, and works out derivatives, integrals and limits written out |
| Expand | | Multiplies out products and powers |
| Factor | | Splits into factors |
| Differentiate… | | Asks for the variable; with one variable it just works it out |
| Integrate… | | Asks for the variable; indefinite integrals get $+ C$ |
| Definite Integral… | | Asks for the variable and the bounds (as `0`, `\pi` or `\infty`) and writes $\int_a^b \dots\,dx = …$; with no closed form, the value as a decimal after $\approx$ |
| Series Expansion… | | Asks for the variable and the point, as `0`, `1`, `i` or `\infty`; writes the Taylor or Laurent series there in powers of $z - a$, to the third term that is not zero, with $O(\dots)$ |
| Solve… | | Solves every equation in the math together; pick the unknowns in the window and press Enter |
| Analyze Rational Function | | Finds the natural real domain, range, zeros, holes and straight-line asymptotes of a polynomial or rational expression |
| Matrix › Inverse, Transpose, Determinant, Rank, Trace, Reduced Row Echelon Form, Kernel, Image, Eigenvalues and Eigenvectors, Characteristic Polynomial, Diagonalize, Matrix Exponential | | Of the matrix before the cursor, or the one in the math at the cursor (see Matrices below) |
| Equations of Motion from L… | | Lagrange's equations, solved for the accelerations $\ddot q$ |
| Hamiltonian from L… | | The momenta $p_q$, the Hamiltonian $H$ and Hamilton's equations |
| Minimal Polynomial | | Of an algebraic number written out, as $\sqrt{2} + \sqrt{3}$, over $\mathbb{Q}$ |
| Galois Group | | Of an irreducible polynomial over $\mathbb{Q}$ of degree up to 6, with its order |
| Cayley Table | | The table of the group named at the cursor, written below it; needs no SymPy (see below) |

## Where results go

- Simplify, Expand and Factor: with the cursor after the math, the result follows as `= …`; when an `=` is already there, only the result is added.
- Cancelling a factor keeps the original exclusions. For example, $\frac{x^2-1}{x-1}=x+1\quad(x\ne 1)$. Simplify can add missing exclusions for common linear and quadratic denominators in one variable. Check the original domain for more general expressions.
- After $y = …$ or $f(x) = …$, a derivative is written as $\frac{dy}{dx} = …$ or $f'(x) = …$.
- Math written as an integral or a derivative already, as `\int_0^1 x^2\,dx` or `\frac{d}{dx}(x^3)`, is worked out by Integrate, Definite Integral and Differentiate, not taken again. Definite Integral of an indefinite integral `\int f\,dx` asks only for the bounds.
- With part of a formula selected, a command works on the selection alone: Solve solves the equations selected. When the selection is part of a side, as $(a+b)^2$ of $(a+b)^2 + c$, the result goes after the formula, not in the middle of it.
- Solve: for display math the results go in new math below; for inline math they follow in the same math after $\Rightarrow$.
- When a result lists alternatives, neither branch sets the value on later lines. Write $x=-3$ separately to continue with that branch.
- For a real unknown, both $x^2=9$ and $|x|=3$ give $x=-3$ or $x=3$. Put $x<0$ in a separate formula before the equation to keep only $-3$. Conditions in scope apply together, including $-3\le x<3$, $x\in[-3,3)$, $x\ne 0$ and $x\in\mathbb{Z}$. Use numeric endpoints or constants such as $\pi$.
- A velocity component can be negative. For a speed or a length, state $v\ge 0$ or $L\ge 0$ explicitly. A variable name or unit alone leaves both signs possible.
- Solving $\sin x=0$ on the real line gives infinitely many roots. Add $0\le x<2\pi$ before the equation and solve again to get $0$ and $\pi$. If the full solution set cannot be determined, the command says so. An identity still requires both sides to be defined, so $x/x=1$ excludes zero.
- Solve keeps fractions and radicals exact, including when the equation contains a decimal. Other symbolic commands generally give decimal results when the input has decimals.

## Analyze a rational function

Select the original expression or place the cursor at its end and choose **Analyze Rational Function**. Use one variable, rational coefficients and integer powers. The command examines the natural domain over the full real line, independently of earlier conditions for Solve. Decimals are treated as fractions.

For $f(x)=\frac{x^2-1}{x-1}$, the result gives $\mathbb R\setminus\{1\}$ for Dom and $\mathbb R\setminus\{2\}$ for Range. The hole $(1,2)$ records the missing input and the limit there. The only zero is $-1$. Compare with $\frac{x^2(x-1)}{x-1}$, where $x=-1$ still gives the missing point's height of $1$.

For $x+1/x$, Asymptotes lists $x=0$ and $y=x$. A graph that coincides with a line on its domain has no separate slant or horizontal asymptote. An empty set means none. A question mark means the range or zeros could not be given in closed form. If the exclusions themselves cannot be determined explicitly, the command leaves the note unchanged.

## Limits and residues

Simplify works out a limit or a residue that is written:

- `\lim_{z \to 0} \frac{\sin z}{z}` gives $= 1$; `\lim_{x \to 0^{+}}` and `0^{-}` are one-sided, and `\infty` can be the point.
- `\operatorname{Res}_{z = i} \frac{1}{z^2 + 1}` gives $= -\frac{i}{2}$.
- At an essential singularity, as of $e^{1/z}$ at 0, SymPy may find no residue or series; Stemma says so.

## Number theory and finite fields

- `\bmod` works modulo a number: `3^{-1} \bmod 7` gives $= 5$ and `2^{1000000} \bmod 13` is worked out without the huge power. Modulo a polynomial, as `x^5 \bmod (x^2 + 1)`, it gives the remainder.
- `\gcd(a, b)`, `\operatorname{lcm}(a, b)` and $\varphi(n)$ of a number are worked out, of polynomials too for gcd and lcm.
- Math that ends with `\pmod{n}` is simplified, expanded or factored modulo n, and the result goes in before it: `2^{100} \pmod{13}` becomes `2^{100} \equiv 3 \pmod{13}`.
- `x^4 + 1 \in \mathbb{F}_3[x]` (or `\mathbb{Z}_3[x]`, `(\mathbb{Z}/3\mathbb{Z})[x]`) is factored over $\mathbb{F}_3$.
- Solve on congruences `x \equiv 2 \pmod{3}, \ x \equiv 3 \pmod{5}` gives every x that makes them all hold, as $x \equiv 8 \pmod{15}$, by the Chinese remainder theorem. Each may be a polynomial in x, as $x^2 \equiv 1 \pmod{8}$.

## Cayley tables

Edit > Symbolic Math > Cayley Table writes, below the math at the cursor, the multiplication table of the group it names (the last side, as in $G = D_8$), row times column. It works without SymPy, for groups of up to 24 elements:

- $S_n$ and $A_n$; $D_{2n}$, the $2n$ symmetries of an $n$-gon, as in Dummit and Foote, with elements $r^k$ and $sr^k$ ($D_5$ is taken as $D_{10}$); $Q_8$; $V_4$.
- $\mathbb{Z}/n$, $\mathbb{Z}_n$ and $C_n$; $(\mathbb{Z}/n)^\times$ and $U(n)$.
- Products, as $\mathbb{Z}_2 \times \mathbb{Z}_2$, and groups of permutations generated by cycles, as $\langle (1\,2\,3), (1\,2) \rangle$.

Permutations compose right to left, as functions do: $\sigma\tau$ is $\tau$ first.

## Matrices

Matrices written with `pmatrix` or `bmatrix` are worked out as they are written: multiplied, added, raised to powers, inverted ($A^{-1}$), transposed (`A^T`, `A^\top`, `A^{\mathsf{T}}`) and conjugate-transposed (`A^\dagger`, `A^*`); `vmatrix` or `\det` gives the determinant, `\operatorname{tr}` the trace and `\operatorname{rank}` the rank. A number added to a matrix is written $c I$, as in $A - \lambda I$.

**Named matrices.** Once $A = \begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix}$ is written, $A$ is that matrix in what comes after it: after a comma in the same formula, or in later math (as Values to use under Settings > Math says). So Simplify after `A^{-1} =` gives $\frac{1}{3}\begin{pmatrix} 2 & -1 \\ -1 & 2 \end{pmatrix}$, and `A^T B`, `\det A`, or `C` after `C = AB` are worked out as matrices too. A name is one letter, with a subscript or not, or `\mathbf{A}`.

**The commands under Symbolic Math › Matrix** work on the matrix before the cursor (one written out, one named, or an expression that gives a matrix, as `A^T A`) and write the answer after it, as `,\quad A^{-1} = …`. When what is before the cursor is not a matrix, they take the matrix written in the math at the cursor and write after the formula.

| Command | Writes |
| --- | --- |
| Inverse | $A^{-1} = \frac{1}{3}\begin{pmatrix} 2 & -1 \\ -1 & 2 \end{pmatrix}$, with the common denominator taken out; says so when the determinant is 0 |
| Transpose | $A^{T} = …$ |
| Determinant | $\det A = 3$; a matrix with no name is written as a `vmatrix` |
| Rank, Trace | $\operatorname{rank}(A) = 2$, $\operatorname{tr} A = 4$ |
| Reduced Row Echelon Form | $\operatorname{rref}(A) = …$ |
| Kernel (Null Space), Image (Column Space) | $\ker A = \operatorname{span}\left\{…\right\}$, $\operatorname{im} A = \operatorname{span}\left\{…\right\}$, with whole numbers in the vectors where they can be; $\left\{\mathbf{0}\right\}$ when only the zero vector is in it |
| Eigenvalues and Eigenvectors, Characteristic Polynomial | After the formula, as $\det(\lambda I - A) = (\lambda - 3)(\lambda - 1)$ |
| Diagonalize | $A = PDP^{-1}$ with $P$ and $D$ (eigenvalues smallest first); the Jordan form $A = PJP^{-1}$ when it cannot be diagonalized |
| Matrix Exponential | $e^{tA} = …$, to solve $\mathbf{x}' = A\mathbf{x}$; complex eigenvalues come out as $\cos$ and $\sin$ |

## Lagrangians

Write the Lagrangian with dots for the velocities, as $L = \frac12 m l^2\dot\theta^2 + m g l\cos\theta$. The coordinates are the symbols whose dots are written; with more than one, the window lets you choose. Time written in $L$, as in $\cos(\omega t)$, stays time.

- Equations of Motion from L writes $\ddot\theta = -\frac{g \sin\theta}{l}$ in new math below.
- Hamiltonian from L writes $p_\theta = m l^2\dot\theta$ and $H$, and below them Hamilton's equations, as $\dot p_\theta = -\frac{\partial H}{\partial\theta} = \dots$. A cyclic coordinate gets $\dot p = 0$.

## What symbols are taken to be

Every symbol is taken to be real. A symbol after $x > 0$ (in the values the formula can use, as Values to use under Settings > Math says) is taken to be positive, so $\sqrt{x^2}$ simplifies to $x$. In math about complex numbers (with $i$, a conjugate, a residue, $\operatorname{Log}$, or after $z \in \mathbb{C}$), $z$, $w$ and $\zeta$ are complex and $\log$ is the natural logarithm.
