Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". Python notebooks need `ipykernel` in the Python chosen under Settings > Run (Help > Check Environment…); without it, pressing the right keys and choosing the right menu items still counts. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Running

> [!exercise] Run cell by cell %%key cell-run-next in sample.ipynb%%
> Open [[sample.ipynb]], put the cursor in the first code cell and press Shift+Enter to run it and move to the next cell. Look for ✓ or ✗ next to `matplotlib` and `numpy`. In Help > Check Environment…, find **Matplotlib and NumPy** to see each package’s version or which package is missing in the selected Python.

> [!exercise] Run and stay %%key cell-run in sample.ipynb%%
> Put the cursor in the `x = 21` cell and press Cmd+Enter: the cursor stays in that cell.

> [!exercise] Run all %%did lang:nb:run-all in sample.ipynb%%
> Choose **Jupyter > Run All Cells** in the menu bar: it stops at the cell with an error, shown in color.

> [!exercise] Interrupt an endless loop %%did lang:nb:interrupt in sample.ipynb%%
> Run the last cell, the endless loop, then choose **Jupyter > Interrupt Kernel** (the Interrupt button on the toolbar works too, but this exercise looks at the menu).

> [!exercise] Restart the kernel %%did lang:nb:restart in sample.ipynb%%
> Choose **Jupyter > Restart Kernel**: the kernel's variables are gone.

> [!exercise] Another kernel %%did lang:nb:choose-kernel in sample.ipynb%%
> Choose **Jupyter > Choose Kernel…** (or click the kernel's name on the toolbar) and see what can be chosen (no need to change it).

## Editing cells

> [!exercise] Add a cell in command mode %%key cell-below in sample.ipynb%%
> In sample.ipynb press Esc for command mode, then B to add a cell below.

> [!exercise] Make it Markdown %%key cell-markdown in sample.ipynb%%
> Select the new cell and press M in command mode to make it Markdown; press Enter for edit mode and write a heading.

> [!exercise] Write a cell and save %%file sample.ipynb has my first cell%%
> Add a code cell at the end, write `print("my first cell")`, run it, and press Cmd+S to save.

## The Jupyter menu

> [!exercise] Run up to this cell %%did lang:nb:run-to-here in Jupyter menu practice.ipynb%%
> Open [[Jupyter menu practice.ipynb]], select the "Step 3" cell and choose **Jupyter > Run Up to This Cell**. Steps 1 through 3 run in order, including the selected cell.

> [!exercise] Run all above %%did lang:nb:run-above in Jupyter menu practice.ipynb%%
> Select "Step 4" and choose **Jupyter > Run All Above**.

> [!exercise] Run this cell and below %%did lang:nb:run-below in Jupyter menu practice.ipynb%%
> Select "Step 2" and choose **Jupyter > Run This Cell and Below**, and see which cells run.

> [!exercise] Split a cell %%did lang:nb:split in Jupyter menu practice.ipynb%%
> Put the cursor on the empty line of the cell under "2. Split a cell" and choose **Jupyter > Cell > Split Cell at Cursor** (keys: Ctrl+Shift+-).

> [!exercise] Merge cells %%did lang:nb:merge-below in Jupyter menu practice.ipynb%%
> Select the first cell under "3. Merge cells" and choose **Jupyter > Cell > Merge with Cell Below** (Shift+M in command mode).

> [!exercise] Restart and run all %%did lang:nb:restart-run-all in Jupyter menu practice.ipynb%%
> Choose **Jupyter > Restart Kernel and Run All**: the counting cell is back to 1.

> [!exercise] Compare full and single-cell times %%did lang:nb:run-all in Jupyter menu practice.ipynb%% %%key cell-run in Jupyter menu practice.ipynb%%
> In [[Jupyter menu practice.ipynb]], choose **Jupyter > Run All Cells**. Hover over **Last full run** at the bottom to see three figures. Press Cmd+Enter in the counting cell to run it again. Which figure stays the same, and which counts both runs?

> [!exercise] Export as a Python script %%file Jupyter menu practice.py%%
> Choose **Jupyter > Export Script (.py or .jsh)**: a `.py` of the same name appears beside it, with a line that marks the start of each cell.

## The outline

> [!exercise] A notebook's outline %%event panel:outline%% %%opened sample.ipynb%%
> Back in sample.ipynb, open View > Outline: it lists the headings and the code cells under them. Click "An error" to go to that cell.

> [!exercise] Preview a section %%event outline-preview:notebook%%
> Hold Cmd/Ctrl with the mouse on a heading in the outline: the cells under it show on the right, with their output.

## Function documentation

> [!exercise] Read a formula across cells %%key go-to-definition in energy.ipynb%%
> Open [[energy.ipynb]]. Point at `kinetic_energy` in the last cell to read the equation. Click the name and press F12 to jump to the definition.

> [!exercise] Reuse a method across Java cells %%did lang:nb:run-all in Steps.ipynb%%
> Open [[Steps.ipynb]] with Java (JShell). Choose **Jupyter > Run All Cells**. Check that the last cell returns 42.

## C and C++ labs (matching kernels required)

> [!exercise] Search a vector in C++20 %%did lang:nb:run-all in BinarySearch.ipynb%%
> Open [[BinarySearch.ipynb]]. Choose **Jupyter > Run All Cells** and check for index 2 and length 6. Replace the last cell with `a.size()`, click **≪** and run the cell. Will the length change if you run it again?

> [!exercise] Share and release memory in C11 %%did lang:nb:run-all in Memory.ipynb%%
> Open [[Memory.ipynb]]. Choose **Jupyter > Run All Cells** and check for 42 and 7. Run the read cell again after the release and check the null guard.

Open [[BinarySearch.ipynb]] and choose **Jupyter > Export Source with Cell Markers**. Find the `// %%` boundaries. Decide which statements belong inside main. The export never executes the cells.
