## Run a cell and watch where the cursor lands

The first two exercises check the keys you press. You can do them and the lab notes below without a kernel. For Python output, check that the selected environment has `ipykernel` and `jupyter_client` under Help > Check Environment….

> [!exercise] Run cell by cell %%key cell-run-next in sample.ipynb%%
> Open [[sample.ipynb]]. Click the first code cell and press Shift+Enter to run it and move down. Look for ✓ or ✗ beside `matplotlib` and `numpy`.
> > [!tip]- Missing a package?
> > Under Help > Check Environment…, expand Matplotlib and NumPy to see versions and missing packages. Choose a Python environment and check again. You can skip the plotting cell. The next exercise needs neither package.

> [!exercise] Run and stay %%key cell-run in sample.ipynb%%
> Press Cmd/Ctrl+Enter in the `x = 21` cell. Look for 42 in the output. Compare the cursor position with the previous exercise.

## Optional · Write lab notes without a kernel

In Live Preview, open [[sample.ipynb]]. Click the Input heading, then Math output, then the code cell below it. Watch where the `##` appears and how each heading looks when you move on. There’s no need to run the code.

> [!exercise] Keep the formatting and undo one edit %%key undo in sample.ipynb%% %%file sample.ipynb has **Lab results**%% %%file sample.ipynb has + 1 = 0%% %%optional%%
> Click the text in the first cell of [[sample.ipynb]]. Select “Lab results” and press Cmd/Ctrl+B. Click the inline formula and change the final 0 to 2.
> Press Esc to leave editing, then Enter to return. Press Cmd/Ctrl+Z to restore the 0. Save with Cmd/Ctrl+S. Is “Lab results” still bold?

> [!exercise] Complete the table and check the distance %%file sample.ipynb re /\|\s*2\s*\|\s*19\.6\s*\|/%% %%file sample.ipynb has - [x] Checked the distance%% %%optional%%
> Under Free fall, calculate the distance after 2 seconds. Click the question mark in the table, delete it and type the number. Press Esc to leave the table. Expand “Check your answer” to see the value and the diagram. Click the next cell and look back. Is the answer still open? Tick the task and save.

> [!exercise] Compare equations and a plot across cells %%key find in sample.ipynb%% %%file sample.ipynb has Take $g = 9.8$%% %%file sample.ipynb has $g = 1.6$%% %%optional%%
> Click the equation number in the next cell. Which equation does it refer to? Click the curve to inspect a point. Click the text above the curve and press Cmd/Ctrl+F to find `9.8`. Change **Current cell** to **Entire notebook**. How many more matches appear?
> Go back to the match above the curve and press Esc. Change `g = 9.8` to `g = 1.6` only in the plot cell and save. Is the curve steeper or flatter? Has the value in the previous cell changed?

> [!exercise] Save a screenshot %%file sample.ipynb has "attachments"%% %%file sample.ipynb has attachment:%% %%optional%%
> Copy a screenshot of the curve to the clipboard. Start a new line in the first cell and press Cmd/Ctrl+V. When the image appears, save the notebook. The cell stores the picture with the text. Is it still there when you reopen the notebook?
> > [!tip]- What else can you insert?
> > Type `[[` in a Markdown cell to choose a note, or keep the cursor in the cell while inserting a formula from the library.

## Optional · Find outputs and copy examples without a kernel

> [!exercise] Find a result in Reading View %%event mode:source-highlight%% %%event mode:read%% %%key find in Memory.ipynb%% %%event notebook-find-output%% %%optional%%
> Open [[Memory.ipynb]]. Choose **Source with Highlighting** at the top right of the tab bar and find the `#` before the heading. Switch to **Reading View**. How did the heading, code and output change?
> In the first cell, press Cmd/Ctrl+F and look for `42`. Switch to **Entire notebook**, then turn on **Include outputs**. Jump to the saved result. What did the program add to 40? Press Esc and return to **Live Preview**.
> > [!tip]- Which call printed 42?
> > Click the cell containing `int *p = NULL;` and press Cmd/Ctrl+F. Find `printf` in **Current cell**, then switch to **Entire notebook**. Use Enter and Shift+Enter to compare the two calls.

> [!exercise] Copy an example into a code cell %%file energy.ipynb has ```python%% %%file energy.ipynb re /"cell_type":\s*"code"(?:(?!"cell_type").)*?"source":\s*\[\s*"print\(0\.5 \* 2 \* 3\*\*2\)/s%% %%optional%%
> Open [[energy.ipynb]]. Click directly on `print` in the first cell’s code example. Which menu appears beside **Jupyter** and **Markdown**?
> Right-click that line, choose **Copy to New Code Cell Below** and save with Cmd/Ctrl+S. Click the copy. Which two menus remain? The new cell should have no output.
> > [!tip]- Does rendering an example run it?
> > Press Cmd/Ctrl+Enter in the first cell. Look for any output after rendering. Click the last code cell, choose **Python > Toggle Comment**, then use the right-click menu to undo the comment. Right-click the gutter to see the cell operations.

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
> > [!tip]- Does switching kernels rerun the cells?
> > Open a different example, [[BinarySearch.ipynb]], and switch to Java (JShell). Which kernel is named beside the saved results? Switching kernels never runs the cells for you. Switch back to the C++ kernel before running C++ code.

## Optional · Switch between command and edit modes

> [!exercise] Add a cell in command mode %%key cell-below in sample.ipynb%% %%optional%%
> In sample.ipynb press Esc for command mode, then B to add a cell below.

> [!exercise] Make it Markdown %%key cell-markdown in sample.ipynb%% %%file sample.ipynb has ## Lab notes%% %%optional%%
> Select the new cell and press M in command mode to make it Markdown. Press Enter to edit, write `## Lab notes` and save.
> > [!tip]- Try other cell types
> > Watch the mode in the status bar. Press Esc for command mode. Y changes a cell to code, R to raw text and M back to Markdown.

> [!exercise] Write a cell and save %%file sample.ipynb has my first cell%% %%optional%%
> Add a code cell at the end, write `print("my first cell")`, run it, and press Cmd/Ctrl+S to save.
> > [!tip]- Can you look up a name before running the cells?
> > Add two code cells. Write `import numpy as np` in the first and `np.linspace(0, 1, 5)` in the second. Without running either cell, place the cursor on `linspace` and choose **Jupyter > Documentation**. Does the search box show the full name `numpy.linspace`?

## Optional · Choose which cells to run

> [!exercise] Run up to this cell %%did lang:nb:run-to-here in Jupyter menu practice.ipynb%% %%optional%%
> Open [[Jupyter menu practice.ipynb]], select the "Step 3" cell and choose **Jupyter > Run Up to This Cell**. Steps 1 through 3 run in order, including the selected cell.
> > [!tip]- Can you still trust the result in step 3?
> > In step 2, change `t = 2.0` to `t = 3.0`. Save without running, close the notebook tab and reopen it. Compare the notices in steps 2 and 3. Why is the distance still 19.6 m?
> > Run only step 2. How did the notice in step 3 change? Run through step 3 again and check for 44.1 m.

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
> > Change the last cell to `System.out.println(twice(value));` and run it. Look up `println` under Jupyter > Documentation to see which types it accepts. Restart the kernel and run just the last cell. Which names need defining again?
>
> > [!tip]- Can the exported script print 42 too?
> > Keep the print statement above and choose **Jupyter > Export Script**. Open `Steps.jsh` and press F5. Each run starts at the top in a fresh JShell session. Look for 42 in the output.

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
