## Which cart has more kinetic energy?

Double the speed of one cart and double the mass of another. Use $E_k=\frac{1}{2}mv^2$ to compare each with the original.

| Change | Mass (kg) | Speed (m/s) | Energy (J) |
| --- | --- | --- | --- |
| Original | 2 | 3 | 9 |
| Twice the speed | 2 | 6 | 36 |
| Twice the mass | 4 | 3 | 18 |

**The faster cart has more energy.** Hold Cmd/Ctrl and hover over [[energy.ipynb#kinetic_energy|the function]]. Python writes the square as `**2`. Open [[energy.ipynb#cell=3|cell 3]] to see how the original values go in.

---

## Change one condition at a time in a notebook

### 1. Turn the equation into a reusable function

Open [[energy.ipynb]] for comparison. Reuse cell 2, or press Cmd/Ctrl+N to create `Compare.ipynb`, choose a Python kernel and enter this in the first code cell. Check for `ipykernel` and `jupyter_client` under Help > Check Environment….

```python
def kinetic_energy(m: float, v: float) -> float:
    r"""Kinetic energy $E_k = \frac{1}{2}mv^2$."""
    return 0.5 * m * v**2
```

Indent both lines of the body by four spaces. The `r` preserves the LaTeX backslashes in the docstring. Press Shift+Enter to run the definition and move down one cell. Expect no number yet. The function still needs to be called.

### 2. Share starting values across three trials

In the next cell, enter the two lines below. In the supplied notebook, replace `kinetic_energy(2, 3)` in cell 3.

```python
m, v = 2, 3
print(kinetic_energy(m, v), kinetic_energy(m, 2*v), kinetic_energy(2*m, v))
```

Press Cmd/Ctrl+Enter and check for `9.0 36.0 18.0`. Hover over the function name to check the equation. If the function is undefined, choose Jupyter > Run Up to This Cell to run the definition as well.

### 3. Give the results labels and units

Enter the following in a Markdown note. Match each number to its row. Update the table by hand when the code changes.

```markdown
Use $E_k=\frac{1}{2}mv^2$ to compare each with the original.

| Change | Mass (kg) | Speed (m/s) | Energy (J) |
| --- | --- | --- | --- |
| Original | 2 | 3 | 9 |
| Twice the speed | 2 | 6 | 36 |
| Twice the mass | 4 | 3 | 18 |
```

**Try a variation.** Set `m, v = 2, 4`. Predict the three numbers, then choose Jupyter > Restart Kernel and Run All to check that the results hold from a fresh start.

> [!tip]- Check the three carts
> Expect `16.0 64.0 32.0`. Doubling speed still gives four times the energy. Doubling mass gives twice the energy.

[[Worked example index]] · [[Exercises - Notebooks]] · [[Exercises - Functions and documentation]] · [[Exercises - Links and pictures]]
