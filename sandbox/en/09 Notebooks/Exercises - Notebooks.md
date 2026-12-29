“To do” changes to “✓ Done” when you complete an exercise. The first two sections work without a kernel. To run Python code, open Help > Check Environment… for instructions on installing `ipykernel`. Exercises that only check your keys or menu choices also work without a kernel. On Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Write lab notes without a kernel

> [!exercise] Keep the formatting and undo one edit %%key undo in sample.ipynb%% %%file sample.ipynb has **Lab results**%% %%file sample.ipynb has + 1 = 0%%
> Click the text in the first cell of [[sample.ipynb]]. Select “Lab results” and press Cmd+B. Click the inline formula and change the final 0 to 2. Press Esc, then Enter and Cmd+Z to restore the 0. Press Cmd+S to save. Check that “Lab results” is still bold.

> [!exercise] Complete the table and check the distance %%file sample.ipynb re /\|\s*2\s*\|\s*19\.6\s*\|/%% %%file sample.ipynb has - [x] Checked the distance%%
> Under Free fall, calculate the distance after 2 seconds. Click the question mark in the table and enter the number. Press Esc to leave the table, expand “Check your answer”, tick the task and save.

> [!exercise] Compare equations and a plot across cells %%key find in sample.ipynb%% %%file sample.ipynb has Take $g = 9.8$%% %%file sample.ipynb has $g = 1.6$%%
> Check that the next cell refers to the distance equation by its number. Click the text above the curve and press Cmd+F to find `9.8`. Change **Current cell** to **Entire notebook**. Go back to the match above the plot and press Esc. Change `g = 9.8` to `g = 1.6` only in the cell with the plot. Save. Does the curve get steeper or flatter? What happened to the value in the previous cell?

> [!exercise] Save a screenshot %%file sample.ipynb has "attachments"%% %%file sample.ipynb has attachment:%%
> Copy a screenshot of the curve to the clipboard. Start a new line in the first cell and press Cmd+V. Wait for the image to appear, then save. Close and reopen the notebook to check that the picture is there.

## Explore without running code

> [!exercise] Find a result in Reading View %%event mode:source-highlight%% %%event mode:read%% %%key find in Memory.ipynb%% %%event notebook-find-output%%
> Open [[Memory.ipynb]]. Use the button on the tab bar to try **Source with Highlighting** and then **Reading View**. In the first cell, press Cmd+F and search for `42`. Switch to **Entire notebook** and turn on **Include outputs**. Go to the saved result. What did the program add to 40? Press Esc and return to **Live Preview**.

> [!exercise] Copy an example into a code cell %%file energy.ipynb has ```python%% %%file energy.ipynb re /"cell_type":\s*"code"(?:(?!"cell_type").)*?"source":\s*\[\s*"print\(0\.5 \* 2 \* 3\*\*2\)/s%%
> In the first cell of [[energy.ipynb]], click the `print` line. Find **Python** beside **Jupyter** and **Markdown**. Right-click the example and choose **Copy to New Code Cell Below**. Save with Cmd+S. Click the copy and check which two menus remain. The new cell should have no output.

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

> [!exercise] Make it Markdown %%key cell-markdown in sample.ipynb%% %%file sample.ipynb has ## Lab notes%%
> Select the new cell and press M in command mode to make it Markdown. Press Enter to edit, write `## Lab notes` and save.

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
