`.ipynb` files open as cells that run in a Jupyter kernel, and are saved as Jupyter writes them.

> [!warning] Needs ipykernel
> The kernel runs in the Python chosen under Settings > Run, which needs `ipykernel` (`pip install ipykernel`). The first cell of the sample checks which common libraries you have; the plotting cell needs `matplotlib`, and the table cell `pandas`. Skip the cells whose library is missing.

> [!example] Try it
> 1. Open `sample.ipynb` and run it cell by cell with Shift+Enter. The first cell lists common libraries with a green ✓ or a red ✗.
> 2. A cell that calls `input()` shows a field below it to type in.
> 3. The "Colors and progress bars" cell: the colors a program prints are shown, and the progress bar goes from 0% to 100% in place.
> 4. The plotting cell would show Chinese in its labels too, instead of boxes; try `plt.title("三角函数")`.
> 5. The "An error" cell shows the error in color; Run All on the toolbar stops at it.
> 6. Run the "Endless loop" cell, then press Interrupt on the toolbar. Restart clears what the kernel holds.
> 7. Click the kernel name on the toolbar to switch this notebook to another installed kernel or Python.
> 8. In a new code cell, type the start of a name another cell defines: it is suggested, and resting the mouse on it says what it is and which cell defines it.
> 9. Jupyter's keys work: Esc for command mode, `A` and `B` add a cell above or below, `M` makes a Markdown cell, `Y` a code cell, `DD` deletes.
> 10. Open `Jupyter menu practice.ipynb`. The menu bar now has a **Jupyter** menu; clicking "Jupyter Notebook" in the status bar at the bottom right opens the same menu.
> 11. Select the "Step 3" cell and choose **Jupyter > Run Up to This Cell**: only the three cells above run. Then try Run All Above and Run This Cell and Below, and see which cells run.
> 12. Put the cursor where a cell should be split and press Ctrl+Shift+- (Ctrl on a Mac too); press Esc and then `Shift+M` to merge with the cell below; `Z` undoes a deletion and `R` makes a raw cell. All of them are in the **Jupyter > Cell** submenu too.
> 13. Choose **Jupyter > Restart Kernel and Run All**: the counting cell goes back to 1. Restart Kernel and Clear Outputs clears every output. F5 runs the selected cell and Shift+F5 interrupts the kernel.
> 14. Choose **Jupyter > Export as Python Script (.py)**: a `.py` of the same name appears beside it, its cells marked with `# %%`.
> 15. Back in `sample.ipynb`, show View > Outline: it lists the notebook's headings, with its code cells under them. Click "An error" to go to that cell, and click a cell in the notebook to see its entry highlighted. The code icon in the outline's title hides the code cells.
