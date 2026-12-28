## Run a cell and watch where the cursor lands

Check Notebook under Help > Check Environment…. The selected Python needs `ipykernel` and `jupyter_client`. The first two exercises check the keys you press. Look below each cell for the actual result.

> [!exercise] Run cell by cell %%key cell-run-next in sample.ipynb%%
> Open [[sample.ipynb]]. Click the first code cell and press Shift+Enter to run it and move down. Look for ✓ or ✗ beside `matplotlib` and `numpy`.
> > [!tip]- Missing a package?
> > Under Help > Check Environment…, expand Matplotlib and NumPy to see versions and missing packages. Choose a Python environment and check again. You can skip the plotting cell. The next exercise needs neither package.

> [!exercise] Run and stay %%key cell-run in sample.ipynb%%
> Press Cmd/Ctrl+Enter in the `x = 21` cell. Look for 42 in the output. Compare the cursor position with the previous exercise.

## Optional · Run the notebook and interrupt a cell

> [!exercise] Run all %%did lang:nb:run-all in sample.ipynb%% %%optional%%
> In [[sample.ipynb]], choose **Jupyter > Run All Cells**. Enter a name when prompted and watch the progress bar. The run stops at a deliberate error, or earlier if a plotting or table package is missing.

> [!exercise] Interrupt an endless loop %%did lang:nb:interrupt in sample.ipynb%% %%optional%%
> Run the `while True` cell under “Endless loop” and immediately choose **Jupyter > Interrupt Kernel**. This exercise checks the menu command.

> [!exercise] Restart the kernel %%did lang:nb:restart in sample.ipynb%% %%optional%%
> Choose **Jupyter > Restart Kernel**: the kernel's variables are gone.
> > [!tip]- Is the old value still available?
> > Run `print(x)` in a fresh code cell. Run the `x = 21` cell and try again. How did the result change?

> [!exercise] Another kernel %%did lang:nb:choose-kernel in sample.ipynb%% %%optional%%
> Choose **Jupyter > Choose Kernel…** (or click the kernel's name on the toolbar) and see what can be chosen (no need to change it).

## Optional · Switch between command and edit modes

> [!exercise] Add a cell in command mode %%key cell-below in sample.ipynb%% %%optional%%
> In sample.ipynb press Esc for command mode, then B to add a cell below.

> [!exercise] Make it Markdown %%key cell-markdown in sample.ipynb%% %%optional%%
> Select the new cell and press M in command mode to make it Markdown; press Enter for edit mode and write a heading.
> > [!tip]- Try other cell types
> > Watch the mode in the status bar. Press Esc for command mode. Y changes a cell to code, R to raw text and M back to Markdown.

> [!exercise] Write a cell and save %%file sample.ipynb has my first cell%% %%optional%%
> Add a code cell at the end, write `print("my first cell")`, run it, and press Cmd/Ctrl+S to save.

## Optional · Choose which cells to run

> [!exercise] Run up to this cell %%did lang:nb:run-to-here in Jupyter menu practice.ipynb%% %%optional%%
> Open [[Jupyter menu practice.ipynb]], select the "Step 3" cell and choose **Jupyter > Run Up to This Cell**. Steps 1 through 3 run in order, including the selected cell.
> > [!tip]- Can you still trust the result in step 3?
> > Change `t = 2.0` to `t = 3.0` in step 2 and run only that cell. Read the notice by the old result in step 3. Run through step 3 again. The distance should change from 19.6 m to 44.1 m.

> [!exercise] Run all above %%did lang:nb:run-above in Jupyter menu practice.ipynb%% %%optional%%
> Select "Step 4" and choose **Jupyter > Run All Above**.

> [!exercise] Run this cell and below %%did lang:nb:run-below in Jupyter menu practice.ipynb%% %%optional%%
> Select "Step 2" and choose **Jupyter > Run This Cell and Below**, and see which cells run.

## Optional · Split, merge, time and export cells

Continue in [[Jupyter menu practice.ipynb]]. You can also open the menu from Jupyter Notebook in the status bar.

> [!exercise] Split a cell %%did lang:nb:split in Jupyter menu practice.ipynb%% %%optional%%
> Put the cursor on the empty line of the cell under "2. Split a cell" and choose **Jupyter > Cell > Split Cell at Cursor** (keys: Ctrl+Shift+-).

> [!exercise] Merge cells %%did lang:nb:merge-below in Jupyter menu practice.ipynb%% %%optional%%
> Select the first cell under "3. Merge cells" and choose **Jupyter > Cell > Merge with Cell Below** (Shift+M in command mode).

> [!exercise] Restart and run all %%did lang:nb:restart-run-all in Jupyter menu practice.ipynb%% %%optional%%
> Choose **Jupyter > Restart Kernel and Run All**: the counting cell is back to 1.

> [!exercise] Compare full and single-cell times %%did lang:nb:run-all in Jupyter menu practice.ipynb%% %%key cell-run in Jupyter menu practice.ipynb%% %%optional%%
> In [[Jupyter menu practice.ipynb]], choose **Jupyter > Run All Cells**. Hover over **Last full run** at the bottom to see three figures. Press Cmd/Ctrl+Enter in the counting cell to run it again. Which figure stays the same, and which counts both runs?
> > [!tip]- Make the difference easier to see
> > Add `import time` and `time.sleep(1)` on separate lines at the start of the counting cell. Run all and note the three times. Change the delay to `time.sleep(0.2)` and rerun only that cell. Which times remain after you close and reopen the tab?

> [!exercise] Export as a Python script %%file Jupyter menu practice.py%% %%optional%%
> Choose **Jupyter > Export Script (.py or .jsh)**: a `.py` of the same name appears beside it, with a line that marks the start of each cell.

## Optional · Find a cell by heading or function

> [!exercise] A notebook's outline %%event panel:outline%% %%opened sample.ipynb%% %%optional%%
> Back in sample.ipynb, open View > Outline: it lists the headings and the code cells under them. Click "An error" to go to that cell.

> [!exercise] Preview a section %%event outline-preview:notebook%% %%optional%%
> Hold Cmd/Ctrl with the mouse on a heading in the outline: the cells under it show on the right, with their output.
> > [!tip]- Keep a section in focus
> > Choose View > Focus Mode and click Focus in the status bar. Compare one line, a whole cell and the cells under one Markdown heading. See [[Exercises - Focus mode]] for more.

> [!exercise] Read a formula across cells %%key go-to-definition in energy.ipynb%% %%optional%%
> Open [[energy.ipynb]] and leave the cells unrun. Point at `kinetic_energy` in the last cell to read the equation. Click the name and press F12 to jump to the definition.

## Optional · Java and JShell

Select JDK 17 or later in Settings > Run.

> [!exercise] Reuse a method across Java cells %%did lang:nb:run-all in Steps.ipynb%% %%optional%%
> Open [[Steps.ipynb]] with Java (JShell). Choose **Jupyter > Run All Cells**. Check that the last cell returns 42.
> > [!tip]- What does the kernel remember?
> > In a new cell, run `System.out.println(twice(value));`. Look up `println` under Jupyter > Documentation to see which types it accepts. Restart the kernel and run only the new cell. Which names need defining again?

## Optional · Experiment with C++20 and C11 kernels

Read the saved outputs first. To run the cells, check Python for C/C++ kernels under Settings > Run. Follow Help > Check Environment… for setup, then refresh the list. Restart the kernel before repeating definitions.

> [!exercise] Search a vector in C++20 %%did lang:nb:run-all in BinarySearch.ipynb%% %%optional%%
> Open [[BinarySearch.ipynb]]. Choose **Jupyter > Run All Cells** and check for index 2 and length 6. Replace the last cell with `a.size()`, click **≪** and run the cell. Will the length change if you run it again?
> > [!tip]- Using clangd?
> > In a new cell, type `#include <vector>` and `std::vector<int> values;` on separate lines. Before running it, type `values.pu` in the next cell and press Ctrl+Space. Do you see `push_back`?
>
> > [!tip]- Can you export the source without running the cells?
> > Open [[BinarySearch.ipynb]] and choose **Jupyter > Export Source with Cell Markers**. Find the `// %%` boundaries. Decide which statements belong inside main. The export never executes the cells.

> [!exercise] Share and release memory in C11 %%did lang:nb:run-all in Memory.ipynb%% %%optional%%
> Open [[Memory.ipynb]]. Choose **Jupyter > Run All Cells** and check for 42 and 7. Run the read cell again after the release and check the null guard.
