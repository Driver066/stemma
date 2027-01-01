## Edit a cell, add a row and start a table

> [!exercise] Tab lines it up %%not-re /^\|---\|---\|---\|$/m%% %%re /^\| force +\| \$F\$ +\| N +\|$/m%%
> In Live Preview, click the “force” cell. Type a letter, delete it and press Tab. Watch the column widths and cursor. Do the other cells keep their typeset math?
> > [!tip]- Columns still uneven?
> > Check that Line up tables is on under Settings > Editor. Press Esc to leave the table, then ← to return to the bottom right cell.

| quantity | symbol | unit |
|---|---|---|
| force | $F$ | N |
| energy | $E$ | J |

> [!exercise] Enter on the last row adds a row %%re /^\| power *\| \$P\$ *\| W *\|$/m%%
> Click “velocity” in the next table. Press Enter to add a row. Enter “power”, `$P$` and `W`, using Tab between cells.

| quantity | symbol | unit |
| --- | --- | --- |
| velocity | $v$ | m/s |

> [!exercise] Write a table from scratch %%re /^\| *time *\| *position *\|\n\| *:?-+:? *\| *:?-+:? *\|\n\| *0 *\| *0 *\|/m%%
> A divider sits below the header. Type `| time | position |` and press Enter. If the divider is missing, type `| - | - |` and press Enter again. Put `0` in both cells of the first data row.

Write here:

## Optional · Insert and rearrange rows and columns

> [!exercise] Insert a table from the menu %%did lang:insert:md.table%% %%optional%%
> Put the cursor on the empty line below and use Markdown > Code, Tables, Dividers and Drawings > Table.

Insert here:

> [!exercise] A column to the right %%did lang:table:insert-column-right%% %%re /^\| *name *\| *value *\| *[^|]* *\|$/m%% %%optional%%
> Put the cursor in the column "value" of the table below and use Markdown > Table > Insert Column Right.

| name | value |
| --- | --- |
| g | 9.8 |

> [!exercise] Delete a row %%lacks delete me%% %%has keep%% %%optional%%
> Put the cursor on the row "delete me" and use Markdown > Table > Delete Row.

| item | note |
| --- | --- |
| keep | this row stays |
| delete me | this row goes |

> [!exercise] Move a row up %%re /^\| *first *\|[^\n]*\n\| *second *\|/m%% %%optional%%
> The two rows are the wrong way round. Put the cursor on the row "first" and use Markdown > Table > Move Row Up.
> > [!tip]- Try dragging
> > In [[Table practice]], add rows or columns with the plus signs along the edges. Drag the handles at the left or top to reorder them. Press Shift+Enter for a line break within a cell.

| order | note |
| --- | --- |
| second | belongs below |
| first | belongs above |

> [!exercise] Center a column %%did lang:table:align-center%% %%re /^\| *:-+: *\|/m%% %%optional%%
> Put the cursor in the first column of the table below and use Markdown > Table > Center Column: its divider becomes `:---:`.

| unit | equals |
| --- | --- |
| 1 km | 1000 m |

## Optional · Use vertical bars, links and callouts

> [!exercise] An absolute value in a table %%re /^\| *\$\|x\|\$ *\| *[^|\s][^|]* *\|$/m%% %%optional%%
> In the empty row of the table below, write `$|x|$` in the first cell and "absolute value" in the second. The bars in math do not split the cell.

| expression | reading |
| --- | --- |
|  |  |

> [!exercise] A link with an alias in a table %%re /\[{2}[^\]|]+\\?\|[^\]]+\]{2}/%% %%optional%%
> In the empty cell of the table below, write a link with an alias, such as `[[Table practice|practice table]]`.
> Click the first column heading, then hold Cmd/Ctrl over “practice table” to preview the note.

| link | note |
| --- | --- |
|  | with an alias |

> [!exercise] A table in a callout %%re /^> \|[^\n]+\|\n> \| *:?-+/m%% %%optional%%
> Press Enter after “Write here”, type `| Quantity | Unit |` and press Enter again. The separator and an empty row appear with `>` on both lines. Type “Length”, press Tab and type `m`.

> [!info] Common units
> Write here:

## Optional · Align and fill cells

> [!exercise] Turn lining up off %%setting tableFormat = false%% %%optional%%
> In Settings > Editor, turn off Line up tables, and see whether Tab still moves the table. Turn it on again afterwards.

> [!exercise] Align two columns at once %%re /^\| *-+ *\| *-+: *\| *-+: *\|/m%% %%optional%%
> Drag from 0.1 to 19.6 and choose Align Column Right on the floating toolbar. Check both headings.

| Trial | Time | Distance |
| --- | --- | --- |
| 1 | 0.1 | 4.9 |
| 2 | 0.2 | 19.6 |

> [!exercise] Continue the trial numbers %%re /^\| *5 *\| *2\.50 *\|/m%% %%optional%%
> Select 1 and 2 and drag the blue square at the lower right to the last row. Click the handle above Period, then click the mean to copy it. Paste it outside the table. Is it 2.5?

| Trial | Period |
| --- | --- |
| 1 | 2.48 |
| 2 | 2.52 |
| | 2.51 |
| | 2.49 |
| | 2.50 |

## Optional · Compare readings across units

> [!exercise] Split a reading into value and unit %%re /^\| *2520 ms *\| *2520 *\| *ms *\|/m%% %%optional%%
> Click the handle above Period, then Analyze. The mean should be 2.5 s. Click Flash fill, check the preview and fill the two columns on the right.

| Period (s) | Value | Unit |
| --- | --- | --- |
| 2.48 s | 2.48 | s |
| 2520 ms | | |
| 2.50 s | | |

> [!exercise] Highlight the largest reading %%re /^\| *==2\.52== *\|/m%% %%optional%%
> Select the column below, choose Maximum in Analyze, check the plot and click Highlight matches.
> > [!tip]- Which readings exceed the mean?
> > Try Above mean and compare the chart with the table. Switch back to Maximum before you write the highlights.

| Period (s) |
| --- |
| 2.49 |
| 2.52 |
| 2.48 |

> [!exercise] Find the longest time in one row %%re /^\| *Group A \(s\) *\| *1\.2 *\| *==1600 ms== *\| *1\.4 *\|/m%% %%optional%%
> Click the handle to the left of Group A and choose Analyze row. The mean should be 1.4 s. Choose Maximum, then Highlight matches. Check that Group B stays unchanged.

| Group | First | Second | Third |
| --- | --- | --- | --- |
| Group A (s) | 1.2 | 1600 ms | 1.4 |
| Group B (s) | 1.5 | 1.8 | 1.2 |

## Optional · Measure resistance

> [!exercise] Fit a line and refresh the plot %%re /^S = .*?\(10, 1\), \(20, 2\), \(30, 3\.2\)/m%% %%optional%%
> Drag from 10 to 3.0 across both columns and choose Fit line. Check that the slope gives 100 Ω with current on the x axis. Click Insert plot. Correct the last voltage to 3.2 in the table, then click Refresh from table. How did the slope change?

| Current (mA) | Voltage (V) |
| --- | --- |
| 10 | 1.0 |
| 20 | 2000 mV |
| 30 | 3.0 |
