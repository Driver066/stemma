Tools for proof-based courses such as complex analysis and abstract algebra: commands of your own, theorems in the formula library, proofs that end with ∎, and `\operatorname`.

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

4. Press Cmd/Ctrl+Shift+M and search for "Sylow" or "residue theorem". Theorems, lemmas and definitions are marked with their kind and show their statement.
5. Click one with the cursor on an empty line: it goes in as a `> [!theorem]` callout.
6. Choose **My notes** in the list above: the `[!theorem]` and `[!definition]` callouts of [[Group theory notes]] are there too.

## Proofs end with ∎

7. In [[Group theory notes]], the first proof ends with ∎ at the right of its last line, which Stemma draws. The second already ends with `$\blacksquare$`, so no second one is added. Export to PDF to see the same in print.

## \operatorname

Stemma works out $\operatorname{Re}$, $\operatorname{Im}$, $\operatorname{Arg}$, $\operatorname{Log}$ and a few more, and takes a name it does not know, as $\operatorname{ord}$, for an unknown function.

8. In the last section of [[Group theory notes]], the step $2\operatorname{Re}(z) = 3\operatorname{Re}(z)$ is marked.
9. The chain with $\operatorname{ord}$ written the same on both sides is checked and not marked.
10. In the source, rest the mouse on $\operatorname{ord}(g) + 1 = 3$: it was not checked, and the note says why (the two sides use different symbols).
