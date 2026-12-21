Tools for proof-based courses such as complex analysis and abstract algebra: commands of your own, theorems in the formula library, proofs that end with ∎, `\operatorname`, working with complex numbers checked, limits, residues and series with SymPy, and pictures of complex functions.

## Your own commands

1. Open Settings (Cmd/Ctrl+,) > Math and find **Your own math commands**. Paste:

   ```
   \newcommand{\abs}[1]{\left\lvert #1 \right\rvert}
   \newcommand{\Z}{\mathbb{Z}}
   \DeclareMathOperator{\Aut}{Aut}
   \DeclareMathOperator{\Hom}{Hom}
   ```

2. Open [[Group theory notes]]: `$\abs{G}$`, `$\Z/n$` and `$\Aut(G)$` now typeset. Before step 1 they were red, as KaTeX did not know them.
3. Write a line the box cannot read, as `\newcommand{\bad}`: it is listed in red under the box, and the rest still works.

Settings are not part of the sandbox, so these commands stay after you leave. Delete them in the settings if you do not want them.

## Theorems in the formula library

4. Press Cmd/Ctrl+Shift+M and search for "Sylow" or "Lagrange's theorem". Theorems, lemmas and definitions are marked with their kind and show their statement.
5. With the cursor on an empty line, click the insert arrow beside a result marked Theorem to insert a `> [!theorem]` callout.
6. Choose **My notes** in the list above: the `[!theorem]` and `[!definition]` callouts of [[Group theory notes]] are there too.

## Proofs end with ∎

7. In [[Group theory notes]], the first proof ends with ∎ at the right of its last line, which Stemma draws. The second already ends with `$\blacksquare$`, so no second one is added. Export to PDF to see the same in print.

## \operatorname

Stemma works out $\operatorname{Re}$, $\operatorname{Im}$, $\operatorname{Arg}$, $\operatorname{Log}$ and a few more, and takes a name it does not know, as $\operatorname{ord}$, for an unknown function.

8. In the last section of [[Group theory notes]], the step $2\operatorname{Re}(z) = 3\operatorname{Re}(z)$ is marked.
9. The chain with $\operatorname{ord}$ written the same on both sides is checked and not marked.
10. In the source, rest the mouse on $\operatorname{ord}(g) + 1 = 3$: it was not checked, and the note says why (the two sides use different symbols).

## Working with complex numbers

Open [[Complex analysis notes]]. A step with $i$, a conjugate $\bar z$, $\operatorname{Log}$ or $\operatorname{Arg}$, or $z$ after a Given that says $z \in \mathbb{C}$, is checked with complex numbers.

11. Under "Arithmetic with i", the last step of $C$ is marked: $4 + 4i + i^2$ is $3 + 4i$.
12. Under "Conjugates", $\bar z$ is the conjugate of $z$. $P$ is right and not marked; the last step of $Q$ is marked.
13. Under "Principal values and branches", $L_1$ is marked: $\operatorname{Log}(zw)$ and $\operatorname{Log} z + \operatorname{Log} w$ can differ by $2\pi i$. $L_2$ only gets a thin gray bar, a hint, since $\log$ has many values and the two sides differ only by a choice of branch. Rest the mouse on each to read why.
14. Under "Another branch", the Given chooses $0 < \arg z \le 2\pi$, so $\log(-i) = \frac{3\pi i}{2}$ holds and is not marked. Delete the Given and a hint comes back.

## Limits, residues and series

These need SymPy (see [[Guide - Symbolic math|16 Symbolic math]]).

15. Put the cursor at the end of the limit and press Cmd/Ctrl+Alt+E (Simplify): `= 1` is written after it. Do the same at the end of the residue: `= - \frac{i}{2}`.
16. Put the cursor at the end of $\frac{1}{z(z - 1)}$ and choose Edit > Symbolic Math > Series Expansion…. Keep $z$, write `1` as the point and press Enter: the Laurent series about 1 is written, in powers of $z - 1$.

## Pictures of complex functions

17. The first plot under "Pictures" colors each point $z$ by $w = f(z)$: the hue is the argument (red where $w$ is a positive number), dark near 0 and light near ∞. The zero at 1 is a dark point with every color around it; the pole at −1 is a light one.
18. The second, with `\text{grid}`, shows where $z^2$ takes the lines $\operatorname{Re} z = c$ (blue) and $\operatorname{Im} z = c$ (red) of the square $[-1, 1]^2$. They still cross at right angles, as a conformal map keeps angles, except at 0.
19. Change `z^2` to `e^z` and add a line `y \in [-\pi, \pi]`: the lines become circles and rays.

## Commutative diagrams

Open [[Abstract algebra notes]]. A ` ```tikzcd ` block is drawn in place, with the arrows, labels, hooks, two heads and dashes of tikz-cd. Export to LaTeX keeps it as `\begin{tikzcd}`.

20. Click the first diagram: its source opens, with the drawing below while you edit. Change `"\varphi"` to `"f"` and the label follows.
21. Write `\arrow[dr]` after `G` in the first row: a diagonal arrow appears. A word the block does not know is listed in red under the drawing.

## Cayley tables

22. Put the cursor in $D_8$ and choose Edit > Symbolic Math > Cayley Table: the table of the square's 8 symmetries goes in below, row times column, with $rs = sr^{3}$. It needs no SymPy.
23. Do the same for $Q_8$, $(\mathbb{Z}/8\mathbb{Z})^\times$ and $\langle (1\,2\,3), (1\,2) \rangle$. Groups of up to 24 elements are made: $S_n$, $A_n$, $D_{2n}$, $Q_8$, $V_4$, $\mathbb{Z}/n$, $(\mathbb{Z}/n)^\times$, $C_n$, products such as $\mathbb{Z}_2 \times \mathbb{Z}_2$, and groups of permutations generated by cycles.

## Permutations

Permutations in cycle notation are checked as permutations, composed right to left as functions are: $\sigma\tau$ is $\tau$ first.

24. $\sigma\tau$ and $\tau\sigma$ are right and not marked. $\sigma^2 = (1\,2\,3)^2 = (1\,2\,3)$ is marked: rest the mouse on it to read what each side is.
25. $\operatorname{sgn}$ and $\operatorname{ord}$ of a permutation are worked out too.

## Number theory and fields

These need SymPy.

26. Put the cursor at the end of $3^{-1} \bmod 7$ and press Cmd/Ctrl+Alt+E: `= 5` is written. At the end of $2^{100} \pmod{13}$, `\equiv 3` goes in before the `\pmod`.
27. $3 + 5 = 1$ in $\mathbb{Z}/7$ is not marked: math that says it works modulo n is left alone.
28. Put the cursor in the congruences and choose Solve: $x \equiv 23 \pmod{105}$, by the Chinese remainder theorem.
29. At the end of $x^4 + 1 \in \mathbb{F}_3[x]$, choose Factor: it is factored over $\mathbb{F}_3$.
30. At the end of $\alpha$, choose Minimal Polynomial; at the end of $f$ and of $g$, choose Galois Group: $D_8$ of order 8, and $S_5$.

## Sequences and series

Open [[Exercises - Upper-level math]] and scroll to **Sequences and series**. Both labs run locally without SymPy. Drag across either graph. Each sample pairs a term $a_n$ with the sum $S_n$ up to and including that term.

At $p=1$ the harmonic series diverges. Alternating the signs gives a series converging to $\ln 2$. Its error after 20 terms is bounded by the magnitude of the 21st term, $1/21$. For the recurrence $a_{n+1}=a_n/2+1$, solve $L=L/2+1$. The terms approach 2, so the sum grows without bound.
