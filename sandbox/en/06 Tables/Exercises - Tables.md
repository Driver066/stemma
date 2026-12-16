Each exercise says "To do" beside its title, and turns into "✓ Done" once you have done what it asks. The place to answer is right below each exercise. The Exercises button at the right of the status bar shows how far this note is done; click it to go to the next one.

## Lining up

> [!exercise] Tab lines it up %%not-re /^\|---\|---\|---\|$/m%% %%re /^\| force +\| \$F\$ +\| N +\|$/m%%
> Put the cursor in any cell of the table below, type a letter and delete it, then press Tab: the columns line up and the cursor goes to the next cell.

| quantity | symbol | unit |
|---|---|---|
| force | $F$ | N |
| energy | $E$ | J |

> [!exercise] Enter on the last row adds a row %%re /^\| power *\| \$P\$ *\| W *\|$/m%%
> With the cursor on the last row, press Enter to add a row and fill in "power", "$P$" and "W", with Tab between cells.

| quantity | symbol | unit |
| --- | --- | --- |
| velocity | $v$ | m/s |

## A table of your own

> [!exercise] Write a table from scratch %%re /^\| *time *\| *position *\|\n\| *:?-+:? *\| *:?-+:? *\|\n\| *0 *\| *0 *\|/m%%
> Below, type `| time | position |`, Enter, `| - | - |`, Enter, and fill in a row of `0` and `0` with Tab.

Write here:

> [!exercise] Insert a table from the menu %%did lang:insert:md.table%%
> Put the cursor on the empty line below and use Markdown > Code, Tables, Dividers and Drawings > Table.

Insert here:

## Adding, deleting, moving

> [!exercise] A column to the right %%did lang:table:insert-column-right%% %%re /^\| *name *\| *value *\| *[^|]* *\|$/m%%
> Put the cursor in the column "value" of the table below and use Markdown > Table > Insert Column Right.

| name | value |
| --- | --- |
| g | 9.8 |

> [!exercise] Delete a row %%lacks delete me%% %%has keep%%
> Put the cursor on the row "delete me" and use Markdown > Table > Delete Row.

| item | note |
| --- | --- |
| keep | this row stays |
| delete me | this row goes |

> [!exercise] Move a row up %%re /^\| *first *\|[^\n]*\n\| *second *\|/m%%
> The two rows are the wrong way round. Put the cursor on the row "first" and use Markdown > Table > Move Row Up.

| order | note |
| --- | --- |
| second | belongs below |
| first | belongs above |

> [!exercise] Center a column %%did lang:table:align-center%% %%re /^\| *:-+: *\|/m%%
> Put the cursor in the first column of the table below and use Markdown > Table > Center Column: its divider becomes `:---:`.

| unit | equals |
| --- | --- |
| 1 km | 1000 m |

## Special cases in tables

> [!exercise] An absolute value in a table %%re /^\| *\$\|x\|\$ *\| *[^|\s][^|]* *\|$/m%%
> In the empty row of the table below, write `$|x|$` in the first cell and "absolute value" in the second. The bars in math do not split the cell.

| expression | reading |
| --- | --- |
|  |  |

> [!exercise] A link with an alias in a table %%re /\[{2}[^\]|]+\\?\|[^\]]+\]{2}/%%
> In the empty cell of the table below, write a link with an alias, such as `[[Table practice|practice table]]`.
> Click the first column heading, then hold Cmd/Ctrl over “practice table” to preview the note.

| link | note |
| --- | --- |
|  | with an alias |

> [!exercise] A table in a callout %%re /^> \|[^\n]+\|\n> \| *:?-+/m%%
> Press Enter after “Write here”, type `| Quantity | Unit |` and press Enter again. The separator and an empty row appear with `>` on both lines. Type “Length”, press Tab and type `m`.

> [!info] Common units
> Write here:

## Settings

> [!exercise] Turn lining up off %%setting tableFormat = false%%
> In Settings > Editor, turn off Line up tables, and see whether Tab still moves the table. Turn it on again afterwards.

> [!exercise] Align two columns at once %%re /^\| *-+ *\| *-+: *\| *-+: *\|/m%%
> Drag from 0.1 to 19.6 and choose Align Column Right on the floating toolbar. Check both headings.

| Trial | Time | Distance |
| --- | --- | --- |
| 1 | 0.1 | 4.9 |
| 2 | 0.2 | 19.6 |

> [!exercise] Continue the trial numbers %%re /^\| *5 *\| *2\.50 *\|/m%%
> Select 1 and 2 and drag the blue square at the lower right to the last row. Click the handle above Period and check that the mean is 2.5.

| Trial | Period |
| --- | --- |
| 1 | 2.48 |
| 2 | 2.52 |
| | 2.51 |
| | 2.49 |
| | 2.50 |

> [!exercise] Split a reading into value and unit %%re /^\| *2520 ms *\| *2520 *\| *ms *\|/m%%
> Click the handle above Period, then Analyze. The mean should be 2.5 s. Click Flash fill, check the preview and fill the two columns on the right.

| Period (s) | Value | Unit |
| --- | --- | --- |
| 2.48 s | 2.48 | s |
| 2520 ms | | |
| 2.50 s | | |

> [!exercise] Highlight the largest reading %%re /^\| *==2\.52== *\|/m%%
> Select the column below, choose Maximum in Analyze, check the plot and click Highlight matches.

| Period (s) |
| --- |
| 2.49 |
| 2.52 |
| 2.48 |

> [!exercise] Find the longest time in one row %%re /^\| *Group A \(s\) *\| *1\.2 *\| *==1600 ms== *\| *1\.4 *\|/m%%
> Click the handle to the left of Group A and choose Analyze row. The mean should be 1.4 s. Choose Maximum, then Highlight matches. Check that Group B stays unchanged.

| Group | First | Second | Third |
| --- | --- | --- | --- |
| Group A (s) | 1.2 | 1600 ms | 1.4 |
| Group B (s) | 1.5 | 1.8 | 1.2 |
