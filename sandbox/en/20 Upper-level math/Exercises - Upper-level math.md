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
