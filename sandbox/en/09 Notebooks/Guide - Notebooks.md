`.ipynb` files open as cells that run in a Jupyter kernel or JShell, and are saved as Jupyter writes them.

## Try Markdown without a kernel

Open [[sample.ipynb]] and click the text in the first cell. Select “Lab results” and press Cmd/Ctrl+B. Click the inline formula and change one digit. Press Esc, then Enter and Cmd/Ctrl+Z. Is the text still bold after the formula returns to its original form?

Under Free fall, work out the distance in the second row. Click the question mark in the table to enter your result, then tick “Checked the distance”. Expand “Check your answer” to see the value and diagram. The equation reference in the next cell takes you back to the first equation. Change gravity only in the cell containing the plot. Which parts change?

In a Markdown cell, type `[[` to choose a note or insert a formula from the library. Try pasting a screenshot, saving and reopening. The picture and the text stay together in the same cell.

## Switch views and find saved output

Open [[Memory.ipynb]]. Choose **Source with Highlighting** at the top right of the tab bar. Look for the `#` before the first heading. Switch to **Reading View** and compare the heading with the code and saved results below it.

Click the cell containing `int *p = NULL;` and press Cmd/Ctrl+F. Look for `printf` in **Current cell**, then switch to **Entire notebook**. Use Enter and Shift+Enter in the box to move between the two calls. Change the query to `42` and turn on **Include outputs**. Which call produced that number? Press Esc, then switch back to **Live Preview**.

## Compare menus

In [[energy.ipynb]], click the first paragraph, then click the `print` line in that Markdown cell. Watch **Python** appear beside **Jupyter** and **Markdown**. Press Cmd/Ctrl+Enter to render the example. It produces no output.

Click the last code cell. Choose **Python > Toggle Comment** and use the right-click menu to undo the comment. Right-click the gutter to see the cell operations. All these steps work without a kernel.

## Run code

> [!warning] Running Python code requires ipykernel
> By default the kernel uses the Python selected under Settings > Run, which needs `ipykernel` and `jupyter_client`. The Python code that plots sine and cosine uses `matplotlib` and `numpy`. The code that creates a DataFrame uses `pandas`. The first code cell checks which libraries you have. Skip any cells that need a missing library.

> [!example] Try it
> 1. Open `sample.ipynb` and run it cell by cell with Shift+Enter. The first code cell lists common libraries with a green ✓ or a red ✗.
> 2. A cell that calls `input()` shows a field below it to type in.
> 3. The "Colors and progress bars" cell: the colors a program prints are shown, and the progress bar goes from 0% to 100% in place.
> 4. The plotting cell would show Chinese in its labels too, instead of boxes; try `plt.title("三角函数")`.
> 5. The "An error" cell shows the error in color; Run All on the toolbar stops at it.
> 6. Run the "Endless loop" cell, then press Interrupt on the toolbar. Restart clears what the kernel holds.
> 7. Click the kernel name on the toolbar to switch this notebook to another installed kernel or Python.
> 8. In a new code cell, type the start of a name another cell defines: it is suggested, and resting the mouse on it says what it is and which cell defines it.
> 9. Jupyter's keys work: Esc for command mode, `A` and `B` add a cell above or below, `M` makes a Markdown cell, `Y` a code cell, `DD` deletes. Just added an empty cell? Press `Cmd+Z` (`Ctrl+Z` on Windows and Linux) to undo the insertion.
> 10. Open `Jupyter menu practice.ipynb`. The menu bar now has a **Jupyter** menu; clicking "Jupyter Notebook" in the status bar at the bottom right opens the same menu.
> 11. Select the "Step 3" cell and choose **Jupyter > Run Up to This Cell**. Steps 1 through 3 run in order, including the selected cell. Then try Run All Above and Run This Cell and Below, and see which cells run.
> 12. Put the cursor where a cell should be split and press Ctrl+Shift+- (Ctrl on a Mac too); press Esc and then `Shift+M` to merge with the cell below; `Z` undoes a deletion and `R` makes a raw cell. All of them are in the **Jupyter > Cell** submenu too.
> 13. Choose **Jupyter > Restart Kernel and Run All**: the counting cell goes back to 1. Restart Kernel and Clear Outputs clears every output. F5 runs the selected cell and Shift+F5 interrupts the kernel.
> 14. Choose **Jupyter > Export Script (.py or .jsh)**: a `.py` of the same name appears beside it, its cells marked with `# %%`.
> 15. Back in `sample.ipynb`, show View > Outline: it lists the notebook's headings, with its code cells under them. Click "An error" to go to that cell, and click a cell in the notebook to see its entry highlighted. The code icon in the outline's title hides the code cells. Hold Cmd/Ctrl with the mouse on a heading to preview the cells under it, or on a code cell to preview that cell with its output.
> 16. Look at the status bar at the bottom of the window: Command or Edit is the mode (click into a cell to edit, press Esc for command mode), "Cell 3 of 12" is the selected cell and how many there are, then the cell's kind and, for a code cell that has run, the number it ran as, such as `[5]`. While you type in a cell it also shows the cursor's line and column; while cells run, "1 running" and "2 waiting".
> 17. Click "Cell …" in the status bar, type `1` and press Return: the first cell is selected. Clicking the kernel's name in the status bar switches the kernel, as the toolbar does.
> 18. Choose View > Focus Mode and click Focus in the status bar. Try keeping a line, a whole cell or the cells under a Markdown heading bright. See [[Guide - Focus mode]].

Open [[energy.ipynb]]. Point at `kinetic_energy` in the last cell to see the equation and the definition location. No need to run the code first. Click the definition location to return to the cell containing the function.

In [[Jupyter menu practice.ipynb]], run through step 3. Change `t = 2.0` to `t = 3.0` in step 2 and rerun just that cell. Look for the notice by the previous result in step 3. Run through step 3 again and check that the distance changes from 19.6 m to 44.1 m.

## Compare run times

Open [[Jupyter menu practice.ipynb]]. At the start of the last counting cell, add `import time` and then `time.sleep(1)` on the next line. Click **Run all**. Check the time under the code, then hover over **Last full run** in the status bar and note the three figures.

Change `time.sleep(1)` to `time.sleep(0.2)` and rerun just the counting cell. The full run time stays the same, the sum of latest cell times drops and the session total grows. Close and reopen the tab. Which results remain?

## Java (JShell)

Open [[Steps.ipynb]]. Choose a JDK 17 or newer in Settings > Run. Run the method definition and the last two cells. Restart the kernel and try running just the last cell again.

Add a code cell with `System.out.println(twice(value));`. Place the cursor on `println` and look it up in **Jupyter > Documentation**. Which argument types does it accept?

In a Python notebook add `import numpy as np` to one code cell and `np.linspace(0, 1, 5)` to the next. Look up `linspace` from **Jupyter > Documentation** without executing either cell. Check that the search reads `numpy.linspace`.

## C and C++ kernels

In Settings → Run, look under **Python for C/C++ kernels** for the detected kernels. If none appear, you can still read the saved outputs in the two examples below. To run them, follow the installation steps in Help → Check Environment, select the Python in that environment and click **Refresh**.

Try a new notebook with **C++20**, then open the scratchpad and select **C17** there. Each keeps its own variables. Change the C++ standard by choosing another kernel. Running a source file continues to use its compiler settings.

With clangd installed, enter `#include <vector>` and `std::vector<int> values;` on separate lines of a C++ cell. In the next cell type `values.pu` and press Ctrl+Space to find `push_back`. You can complete a name before running the cell that defines it.

Try [[BinarySearch.ipynb]] (C++20) and [[Memory.ipynb]] (C11). Both include the expected outputs. Check the chosen kernel first and restart before repeating definitions.

In [[BinarySearch.ipynb]], select Java (JShell) and look for the previous kernel label on the saved results. Switch back to the C++ kernel before running C++ code. Changing kernels never runs the cells for you.

## First run

Expand **Notebooks** on the welcome page to check the tools. If [[energy.ipynb]] needs packages, choose **Choose Python** to switch interpreters, or check the path, copy the command and install them yourself. Choose **Check Again**, then run the cells when ready. Old output stays until execution begins.

In [[Steps.ipynb]], change the last cell to `System.out.println(twice(value));`. Export Script, open `Steps.jsh` and press F5. Expect 42. Each run starts from scratch.
