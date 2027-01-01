## A table that is not lined up

Click the blank line just above the table. Press → to enter “Quantity”, then Tab to line up the columns. Press Esc to leave the table, then ← to return to “W” at the bottom right.

| Quantity | Symbol | Unit |
|---|:-:|--:|
| Force | $F$ | N |
| Energy | $E$ | J |
| Power | $P$ | W |

## Edit right in the cells

Fill in the cells that say "to fill": write a fraction in the velocity row with a snippet (type `mk` in the cell to start a formula, then `v/t`, and press Tab twice to leave the formula), and type `3 s` for the time. Press Enter to go to the next row, and Esc to leave the table.

| Quantity | Formula | Value |
| --- | :-: | --: |
| Velocity | to fill | 12 m/s |
| Acceleration | $a = \dfrac{\Delta v}{\Delta t}$ | to fill |
| Time | $t$ | to fill |

## Copy a column with a blank at the end

Drag from `run001` through the empty cell below `run000` and copy. Click the first cell marked “old” and paste. Confirm the overwrite. The last “old” should disappear. Now select the two copied labels and drag the blue square down one row to get `run-001`.

| Run | Copy |
| --- | --- |
| run001 | old |
| run000 | old |
| | old |

## Math and bars in tables

| Math | Read as |
| --- | --- |
| $|x| \ge 0$ | An absolute value is never negative |
| $\|\vec{v}\|$ | The length of a vector |
| [[Table practice\|A link with an alias]] | The bar does not split the cell |

## Follow links in a table

Click “Materials” and find the expanded folder in the file tree. Cmd-click “Momentum” (Ctrl-click on Windows and Linux) to read the note in a new tab. Come back and click the space beside “Momentum” in the same cell to edit the link.

| Topic | Folder | Note |
| --- | --- | --- |
| Mechanics | [Materials](../04%20Links%20and%20pictures) | [Momentum](../04%20Links%20and%20pictures/Momentum.md) |

## A table in a callout

> [!info] Integrals and derivatives
> | $f(x)$ | $\int f(x)\,dx$ |
> | --- | --- |
> | $x^n$ | $\dfrac{x^{n+1}}{n+1} + C$ |
> | $\dfrac{1}{x}$ | $\ln\lvert x\rvert + C$ |
> | $e^x$ | $e^x + C$ |
>
> | $f(x)$ | $f'(x)$ |
> | --- | --- |
> | $x^2$ | $2x$ |
> | $e^x$ | $e^x$ |

Press → at the end of the upper table’s last cell, then ← to return. Try ↓ and ↑ too. Press Esc in the upper table to type between the tables.

## Make one

Type `| a | b |` below and press Enter: the delimiter row comes by itself; fill it in with Tab. Once the cursor leaves, the table shows as a grid, and you go on in its cells:

