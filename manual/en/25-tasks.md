# To-do list

The To-Do tab of the right sidebar is a small to-do list, so that homework, readings and errands need no app of their own. Tasks sit in groups, one per course for instance; the inbox comes first and is always there.

## Opening it

- View > To-Do, or the tab with a list and ticks, after the timer. Like any tab, it can be dragged to the left sidebar or hidden: see [arranging the sidebar tabs](01-getting-started.md#arranging-the-sidebar-tabs).
- The number on the tab is how many tasks are due today or late.
- Click the **Due** count beside the panel title to see just those tasks. Overdue tasks come first, oldest due date first, then today’s. Each task shows its group. You can tick it off or change its date here. Click **Due** again to restore the group order and folds and to drag tasks.
- Your personal tasks appear in every window and folder and are kept after a quit. Temporary tasks linked to practice files appear only in their sandbox.

## Adding tasks

Click **ⓘ** beside To-Do for the group and date notation and your current quick-capture shortcut. If the shortcut is off, the popover shows where to find Quick Capture in the menu.

- Type in the field at the top and press Return: the task goes to the inbox.
- Two kinds of words are read and taken out of the text:
  - `#name` puts it in the group of that name, written without spaces (`#chem1210` for CHEM 1210), or in the one group whose name begins with it (`#chem`).
  - `@day` sets the day it is due: `@today`, `@tomorrow`, a weekday such as `@fri` (the next one), a date such as `@12/20`, or `@2027-01-15`. Chinese words work too: `@明天`, `@周五`, `@12月20日`.

  A word that names no group or day, such as an email address, stays in the text.
- While a `#word` is typed, the groups it may name show in a list under the field: ↑ and ↓ choose, Return or Tab (or a click) puts the group in, written without its spaces, and Esc puts the list away. A group's whole name typed already needs no pick: Return adds the task. The full-width ＃ and ＠ of a Chinese input method work as # and @.
- The + by a group's name adds a task to that group; after Return the field stays open for the next one, and Esc closes it.

## Returning to a passage or page

1. Place the cursor on a question in a note or text file, select a passage or turn to a PDF page. For a CSV or TSV table or an HTML preview, switch to **Source** first. Following the link later opens the source view automatically.
2. Choose **File > Add Task at Current Location…** or click **Link to current location** beside the top field in To-Do. Check the file and line or page shown below the field. Write the task and press Return. Click the × to remove the link before adding the task. Quick capture still works without a link.
3. Click the location under the task, or Tab to it and press Return. Stemma brings the original folder's window forward or reopens it from recent folders. If it is no longer in that list, open the folder first. Opening a link leaves the task and its checkbox alone.

A selection spanning several lines links to its first line. Stemma can follow a unique unchanged line after insertions above it, and tracks files moved or renamed inside Stemma. Check the location if the text changed, several lines match, a file moved outside Stemma or a PDF lost a page. Open the correct location and right-click the task to choose **Change Link to Current Location**. **Remove Link** keeps just the task.

Linked tasks created in the sandbox are marked as temporary. Click **Leave** to keep the tasks without their links or discard them. You can also right-click an individual task to keep it. Resetting the sandbox, closing the window or switching folders clears any remaining temporary tasks.

## Working through them

- Click the circle to tick a task off: the circle fills with the group's color, a line runs through the words, and a moment later the task goes under "Done" at the foot of its group, folded away. Click "Done (n)" to see them, and click a circle there to bring a task back.
- Double-click a task, or select it and press Return, to change its words; empty, it is deleted.
- The day due shows at the right: "Today" in orange, a day gone by in red, then "Tomorrow", a weekday within the week, or the date. Click it, or the calendar that shows when the pointer is over a task, to pick another day.
- Right-click a task for: Edit, Mark as Done, Due (today, tomorrow, next Monday, pick a date, no date), Move To another group, and Delete.
- With a task selected: Space ticks it off, Return edits it, Delete removes it.
- Drag a task to put it before another, or onto a group's name to move it there.

## Time spent on a task

Hover over an open task and click the small clock, or right-click and choose **Track time**. Pick a [timer](24-timer.md#timing-a-task) to link and open it. If it is stopped, press Start. Click the small clock again to unlink a timer.

The total beside the task includes the stopwatch, countdown and Pomodoro focus time, including partial runs. Completing a task unlinks its timers. Expand Done to see its total. Deleting the task also deletes its time.

## Groups

- The folder with a + at the top of the panel makes a group; type its name and press Return.
- Each group has a color, by its place, for its dot and its circles. Click its name to fold it; the number beside it is how many tasks are left, in orange when some are due or late.
- Right-click a group's name (or click … beside it) to add a task, rename it (or double-click its name), clear its tasks done, or remove it. Removing a group moves its tasks still to do to the inbox.
- Drag a group's name to put it before another; the inbox stays first.

## Quick capture

Cmd+Opt+Shift+T (Ctrl+Alt+Shift+T on Windows and Linux; T for task) opens a small window in the middle of the screen from any app, even with Stemma in the background, with one field: type the task and press Return, and it goes to the inbox, or to the group a `#name` names, with the day an `@day` sets. Under the field it shows where the task will go. Esc, or clicking elsewhere, puts it away.

It is also in File > Quick Capture…. Settings > General > To-do list turns the key off or sets another: click the field and press the keys, with at least one of Cmd/Ctrl, Alt or Shift. If nothing opens, another app may have taken the key.
