## Write a theorem and a proof

The formula library includes theorems, lemmas and definitions. These two exercises work without SymPy.

> [!exercise] A theorem from the formula library %%re /^> \[!theorem\]/m%%
> Put the cursor on the middle of the three blank lines below. Press Cmd/Ctrl+Shift+M and search for “Lagrange's theorem” or “Sylow”. Click the insert arrow beside a result marked Theorem to insert a theorem callout.



> [!exercise] The ∎ at the end of a proof %%re /^> \[!proof\]/m%%
> Start a `> [!proof]` callout on the middle of the three blank lines below and write a sentence of proof. A ∎ appears on the right of the last line.



## Optional · Your own math commands

Red commands in [[Group theory notes]] need definitions. Keep any definitions you already have. Settings persist after you leave the sandbox, so remove only the lines you add here.

```
\newcommand{\abs}[1]{\left\lvert #1 \right\rvert}
\newcommand{\Z}{\mathbb{Z}}
\DeclareMathOperator{\Aut}{Aut}
\DeclareMathOperator{\Hom}{Hom}
```

> [!tip]- Compare the two proofs
> Look up the theorem from [[Group theory notes]] under My notes in the formula library. The second proof already ends with `\blacksquare`. Even in a PDF you’ll see only one end mark.

> [!exercise] Math commands of your own %%setting-has mathMacros \abs%% %%optional%%
> Under Settings > Math > Your own math commands, add the missing definitions from the block above. Return to Group theory notes and check `\abs{G}`, `\Z/n` and `\Aut(G)`.

## Optional · Complex numbers

> [!exercise] Fix complex arithmetic %%step C = (2 + i)^2 = 4 + 4i + i^2%% %%optional%%
> The last step below is marked: $i^2 = -1$. Fix it.
> > [!tip]- Compare principal values and branches
> > Compare P and Q in [[Complex analysis notes]], then hover over the different marks on L₁ and L₂. Principal logarithms can differ by `2πi`. Remove the Given in “Another branch” and see which hint returns.

$$
C = (2 + i)^2 = 4 + 4i + i^2 = 5 + 4i
$$

> [!exercise] A limit %%re /\\frac\{\\sin z\}\{z\} = 1/%% %%optional%%
> Put the cursor at the end of the limit below and press Opt+Cmd+E (Ctrl+Alt+E on Windows and Linux) to simplify. Is the result 1?
> Limits, residues and number theory calculations require SymPy. See [[Exercises - Symbolic math]] for setup.

$\lim_{z \to 0} \frac{\sin z}{z}$

> [!exercise] A residue %%re /\\frac\{1\}\{z\^2 \+ 1\} = /%% %%optional%%
> In the same way, press Opt+Cmd+E (Ctrl+Alt+E on Windows and Linux) at the end of the residue below.
> > [!tip]- Try a Laurent series
> > In [[Complex analysis notes]], choose Edit > Symbolic Math > Series Expansion… at the end of `1/(z(z−1))`. Expand about z = 1. Look at the powers of z − 1.

$\operatorname{Res}_{z = i} \frac{1}{z^2 + 1}$

> [!exercise] A picture of a complex function %%re /w = e\^\{?z\}?/%% %%optional%%
> Change `z^2` in the plot below to `e^z`, and add a line `y \in [-\pi, \pi]`: the lines become circles and rays.
> In the first plot in the complex analysis note, hue represents the argument. Compare the brightness near a zero and a pole.

```plot
w = z^2, \quad \text{grid}
```

## Optional · Abstract algebra

> [!exercise] A commutative diagram %%re /\\arrow\[r, ?"f"\]/%% %%optional%%
> Click the diagram below to open its source, and change `"\varphi"` to `"f"`: the label follows.
> In the first diagram in [[Abstract algebra notes]], add `\arrow[dr]` immediately after G. LaTeX export preserves the tikzcd environment.

```tikzcd
G \arrow[r, "\varphi"] \arrow[d, "\pi"'] & H \arrow[d, "\pi'"] \\
G/N \arrow[r, "\bar\varphi"'] & H/M
```

> [!exercise] A Cayley table %%did cayley-table%% %%optional%%
> Put the cursor in $D_8$ and choose Edit > Symbolic Math > Cayley Table: the table of the 8 symmetries of a square goes in below. This needs no SymPy.
> Read row times column to check `rs = sr³`. Try the quaternion group in the abstract algebra note too.

$D_8$

> [!exercise] An inverse mod n %%re /3\^\{-1\} \\bmod 7 = 5/%% %%optional%%
> Put the cursor at the end of the math below and press Opt+Cmd+E (Ctrl+Alt+E on Windows and Linux): $= 5$ is written.
> > [!tip]- Explore with SymPy
> > In [[Abstract algebra notes]], solve the system of congruences and try factoring over a finite field. Find the minimal polynomial of α and compare the Galois groups of f and g.

$3^{-1} \bmod 7$

> [!exercise] Permutations %%re /\(1\\,2\\,3\)\^2 = \(1\\,3\\,2\)/%% %%optional%%
> The last step below is marked red. $(1\,2\,3)^2$ takes 1 to 3: change it to `(1\,3\,2)`.
> Cycles compose from right to left. Compare στ and τσ in the abstract algebra note.

$\sigma = (1\,2\,3)$

$$
\sigma^2 = (1\,2\,3)^2 = (1\,2\,3)
$$

## Optional · Sequences and series

Both experiments work offline without SymPy. Drag across either graph to highlight a term and the partial sum at the same index.

> [!exercise] Will the sum settle? %%re /^(?:"records":\[)?\{"kind":"series"(?=.*"model":"power"[,}])(?=.*"n":19[,}])(?=.*"p":1[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"series"(?=.*"model":"alternating"[,}])(?=.*"n":19[,}])(?=.*"p":1[,}])/m%% %%optional%%
> Select **p-series** with $p=1$. Enter $n=19$ and record. Keeping 20 terms, choose **Alternating p-series** and record again. Both sequences approach zero. Which series converges, and how far can its partial sum be from the limit?
> > [!tip]- Check after recording
> > The harmonic series diverges. The alternating harmonic series converges to $\ln 2$. The error after 20 terms is at most the magnitude of the next term, $1/21$.

```lab series
```

> [!exercise] A steady state in a recurrence %%re /^(?:"records":\[)?\{"kind":"series"(?=.*"model":"geometric"[,}])(?=.*"n":10[,}])(?=.*"a":1[,}])(?=.*"r":0\.5[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"series"(?=.*"model":"affine"[,}])(?=.*"n":10[,}])(?=.*"a":1[,}])(?=.*"r":0\.5[,}])(?=.*"b":1[,}])/m%% %%optional%%
> Start with $a_0=1$, $r=0.5$ and $n=10$. Record the geometric sequence, then select **Affine recurrence** with $b=1$ and record again. Each step now adds one unit after halving the previous amount. Predict the fixed point. What does that imply about the sum?
> > [!tip]- Check after recording
> > Solving $L=L/2+1$ gives 2. The terms approach 2, so the partial sums grow without bound.

```lab series
```
