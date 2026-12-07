`.ipynb` files open as cells that run in a Jupyter kernel, and are saved as Jupyter writes them.

> [!warning] Needs ipykernel
> The kernel runs in the Python chosen under Settings > Run, which needs `ipykernel` (`pip install ipykernel`). The plotting cell of the sample also needs `matplotlib`, and the table cell `pandas`; skip those two if you do not have them.

> [!example] Try it
> 1. Open `sample.ipynb` and run it cell by cell with Shift+Enter.
> 2. A cell that calls `input()` shows a field below it to type in.
> 3. Run the "Endless loop" cell, then press Interrupt on the toolbar. Restart clears what the kernel holds.
> 4. Click the kernel name on the toolbar to switch this notebook to another installed kernel or Python.
> 5. In a new code cell, type the start of a name another cell defines: it is suggested, and resting the mouse on it says what it is and which cell defines it.
> 6. Jupyter's keys work: Esc for command mode, `A` and `B` add a cell above or below, `M` makes a Markdown cell, `Y` a code cell, `DD` deletes.
