Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". Limits, residues and number theory need SymPy (see 16 Symbolic math). The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Commands of your own and theorems

> [!exercise] Math commands of your own %%setting-has mathMacros \abs%%
> Open Settings > Math, find Your own math commands, and paste `\newcommand{\abs}[1]{\left\lvert #1 \right\rvert}`. Then $\abs{G}$ here is no longer red. Settings are not part of the sandbox: delete it there if you don't want it.

> [!exercise] A theorem from the formula library %%re /^> \[!theorem\]/m%%
> Put the cursor on the middle of the three blank lines below. Press Cmd+Shift+M and search for “Lagrange's theorem” or “Sylow”. Click the insert arrow beside a result marked Theorem to insert a theorem callout.



> [!exercise] The ∎ at the end of a proof %%re /^> \[!proof\]/m%%
> Start a `> [!proof]` callout on the middle of the three blank lines below and write a sentence of proof. A ∎ appears on the right of the last line.



## Complex numbers

> [!exercise] Fix complex arithmetic %%step C = (2 + i)^2 = 4 + 4i + i^2%%
> The last step below is marked: $i^2 = -1$. Fix it.

$$
C = (2 + i)^2 = 4 + 4i + i^2 = 5 + 4i
$$

> [!exercise] A limit %%re /\\frac\{\\sin z\}\{z\} = 1/%%
> Put the cursor at the end of the limit below and press Opt+Cmd+E (Simplify): $= 1$ is written after it.

$\lim_{z \to 0} \frac{\sin z}{z}$

> [!exercise] A residue %%re /\\frac\{1\}\{z\^2 \+ 1\} = /%%
> In the same way, press Opt+Cmd+E at the end of the residue below.

$\operatorname{Res}_{z = i} \frac{1}{z^2 + 1}$

> [!exercise] A picture of a complex function %%re /w = e\^\{?z\}?/%%
> Change `z^2` in the plot below to `e^z`, and add a line `y \in [-\pi, \pi]`: the lines become circles and rays.

```plot
w = z^2, \quad \text{grid}
```

## Abstract algebra

> [!exercise] A commutative diagram %%re /\\arrow\[r, ?"f"\]/%%
> Click the diagram below to open its source, and change `"\varphi"` to `"f"`: the label follows.

```tikzcd
G \arrow[r, "\varphi"] \arrow[d, "\pi"'] & H \arrow[d, "\pi'"] \\
G/N \arrow[r, "\bar\varphi"'] & H/M
```

> [!exercise] A Cayley table %%did cayley-table%%
> Put the cursor in $D_8$ and choose Edit > Symbolic Math > Cayley Table: the table of the 8 symmetries of a square goes in below. This needs no SymPy.

$D_8$

> [!exercise] An inverse mod n %%re /3\^\{-1\} \\bmod 7 = 5/%%
> Put the cursor at the end of the math below and press Opt+Cmd+E: $= 5$ is written.

$3^{-1} \bmod 7$

> [!exercise] Permutations %%re /\(1\\,2\\,3\)\^2 = \(1\\,3\\,2\)/%%
> The last step below is marked red. $(1\,2\,3)^2$ takes 1 to 3: change it to `(1\,3\,2)`.

$\sigma = (1\,2\,3)$

$$
\sigma^2 = (1\,2\,3)^2 = (1\,2\,3)
$$

## Sequences and series

> [!exercise] Will the sum settle? %%re /^(?:"records":\[)?\{"kind":"series"(?=.*"model":"power"[,}])(?=.*"n":19[,}])(?=.*"p":1[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"series"(?=.*"model":"alternating"[,}])(?=.*"n":19[,}])(?=.*"p":1[,}])/m%%
> Select **p-series** with $p=1$. Enter $n=19$ and record. Keeping 20 terms, choose **Alternating p-series** and record again. Both sequences approach zero. Which series converges, and how far can its partial sum be from the limit?

```lab series
```

> [!exercise] A steady state in a recurrence %%re /^(?:"records":\[)?\{"kind":"series"(?=.*"model":"geometric"[,}])(?=.*"n":10[,}])(?=.*"a":1[,}])(?=.*"r":0\.5[,}])/m%% %%re /^(?:"records":\[)?\{"kind":"series"(?=.*"model":"affine"[,}])(?=.*"n":10[,}])(?=.*"a":1[,}])(?=.*"r":0\.5[,}])(?=.*"b":1[,}])/m%%
> Start with $a_0=1$, $r=0.5$ and $n=10$. Record the geometric sequence, then select **Affine recurrence** with $b=1$ and record again. Each step now adds one unit after halving the previous amount. Predict the fixed point. What does that imply about the sum?

```lab series
```
