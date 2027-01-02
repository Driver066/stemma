## Make Newton bold and compare views

> [!exercise] Bold %%has **Newton**%%
> Select “Newton” in the sentence below and press Cmd/Ctrl+B. Move the cursor away. Did the word turn bold and the exercise box turn green?
> > [!tip]- Another way to make it bold
> > In Live Preview, use the Bold button on the format bar at the right, or type two asterisks on each side to make `**Newton**`.

Newton stated three laws of motion.

> [!exercise] Live preview with marks %%event mode:live-marks%%
> Open the mode menu at the top right of the tab bar and choose Live Preview with Markers. Move the cursor away from “Newton”. Can you still see the `**` on both sides?

> [!exercise] Read a note %%event mode:read%%
> Choose Reading View from the mode menu on the tab bar. The lock means this tab is read-only. Select the bold “Newton” again. Do the asterisks appear?
> > [!tip]- What about math?
> > Click $F=ma$ and see how it looks.

> [!exercise] Back to live preview from the Markdown menu %%did lang:mode:live%%
> Choose Markdown > Editing Mode > Live Preview from the menu bar. When the lock disappears, click inside “Newton” to edit it again.

## Optional · Quiz yourself with tape

> [!exercise] Cover two answers %%event tape:add%% %%optional%%
> In Live Preview click Study Tape at the right of the tab bar. Drag over “borrow”, release, then drag over “lend”. Press Esc to finish.

May I borrow the book? Can you lend it to me?

> [!exercise] Check one answer and cover them all %%event tape:flip%% %%event tape:show%% %%event tape:hide%% %%optional%%
> Say the first word and click its strip to check it. Click the eye on the tab bar to reveal both answers, then click again to cover them.

> [!exercise] Erase two strips in one stroke %%event tape:erase%% %%optional%%
> Click Study Tape and select Tape Eraser beside it. Drag across both answers before releasing. Are both words still there? Try Cmd/Ctrl+Z.

> [!exercise] Erase just the formatting %%event tape:format%% %%has borrow and lend%% %%optional%%
> Click Formatting Eraser directly, just left of the divider in the tab bar. Drag across the bold and highlighted words below. Check that both words remain and press Esc to finish.

Compare **borrow** and ==lend==.

> [!exercise] Erase bold and keep the link %%has Open the [practice page](Markdown%20practice.md).%% %%optional%%
> Sweep “practice page” with Formatting Eraser. Press Esc and check that the text is no longer bold and the link still opens.

Open the [**practice page**](Markdown%20practice.md).

> [!exercise] Keep only the alias %%has Revisit the sample page.%% %%optional%%
> Right-click “sample page” below and choose Remove Link. Check that the alias remains.

Revisit the [[Markdown practice|sample page]].

## Optional · Make study cards from a note

> [!exercise] Collect the back before the front %%event cards:back%% %%event cards:front%% %%optional%%
> Select “take temporarily” and right-click Add selection to card back. Then select “borrow” and click the stacked cards in the tab bar to add it to the front.

To borrow is to take temporarily.

> [!exercise] Create a meaning card %%event cards:create%% %%optional%%
> In Study cards > Create choose Recall meaning. Click Add alternative twice. Put “take on loan” and “use temporarily” in separate fields. Bold one word on the back, move the cursor away and click Create card.

> [!exercise] Make two blanks in one sentence %%event cards:cloze%% %%optional%%
> Add the sentence below to the front and choose Fill blanks. Select “borrow” and click Make blank. Repeat for “lend”. Add “loan” as an alternative for the second blank. Type “**borrow** from someone; **lend** to someone” in the explanation. Move the cursor away to see the formatting, then click Create card.

May I borrow your pen? Can you lend it to me?

> [!exercise] Mark more than one answer %%event cards:choice%% %%optional%%
> Choose Choice, type “Which numbers are even?” and enter 2, 3 and 4 as separate options. Try Single answer first. Switch to Multiple answers, mark 2 and 4, and create the card. Try selecting only 2 in Free practice.
> > [!tip]- Bringing your own deck
> > If you have an Anki .apkg, use Import Anki deck… by deck settings to preview it. Cancel to leave the sandbox unchanged.

> [!exercise] Compare daily review with free practice %%event cards:review%% %%event cards:practice%% %%optional%%
> In Review, click ⓘ beside Daily review to see where you can practice. Press Esc and click Start. For the meaning card, enter the words without the bold markers and check your answer. Rate a card in the new tab and note its next review time. Return to the note, click the small sidebar button beside Free practice, then rate a card there. Check whether its schedule changed.

## Optional · Format a sentence

Select some text and try the format bar on the right or the Markdown menu in the status bar.

> [!exercise] Italic %%re /(?<!\*)\*inertia\*(?!\*)|_inertia_/%% %%optional%%
> Make "inertia" below italic: select it and press Cmd/Ctrl+I.

The tendency of a body to keep its motion is called inertia.

> [!exercise] Strikethrough %%has ~~geocentric~~%% %%did lang:insert:md.strike%% %%optional%%
> Select "geocentric" and use Markdown > Text Style > Strikethrough.

Copernicus overturned the geocentric model.

> [!exercise] Inline code %%has `print()`%% %%optional%%
> Put backticks around print() to make it inline code. The `<>` button of the format bar does the same.

In Python, print() writes output.

> [!exercise] Highlight %%has ==units==%% %%optional%%
> Select "units" and click the highlighter button of the format bar (or type two equals signs on each side).

Never forget the units of a quantity.

## Optional · Headings and lists

> [!exercise] Level 3 heading %%re /^### Kinematics$/m%% %%optional%%
> Put the cursor on the line "Kinematics" below and press Cmd+Opt+3 (Ctrl+Alt+3 on Windows and Linux): it becomes a level 3 heading.

Kinematics

> [!exercise] Back to body text %%re /^Dynamics$/m%% %%optional%%
> The line below is a level 4 heading. Use Markdown > Heading > Body Text to make it an ordinary paragraph again.

#### Dynamics

> [!exercise] Bulleted list %%re /^- displacement\n- velocity\n- acceleration$/m%% %%optional%%
> Make the three lines below a bulleted list: select them and choose Lists > Bulleted List on the format bar (or type `- ` before each).

displacement
velocity
acceleration

> [!exercise] Numbered list goes on by itself %%re /^3\. acceleration$/m%% %%optional%%
> Press Enter at the end of "2. velocity" and write "acceleration": the number 3 comes by itself.

1. displacement
2. velocity

> [!exercise] Tick a task %%has - [x] Read this note%% %%optional%%
> Click the box below to tick it.

- [ ] Read this note

> [!exercise] Indent an item %%re /^- fruit\n\s+- apple$/m%% %%optional%%
> Put the cursor on the line "apple" and press Tab: it moves in under "fruit".
> > [!tip]- Put the recipe in order
> > Open [[Markdown practice#Dragging practice]] in Live Preview. Drag the six dots beside each step to the blue line and watch the numbers change. Move Newton’s third law with its child item. Press Esc to cancel a drag or Cmd/Ctrl+Z to undo a drop.

- fruit
- apple

## Optional · Quotes, dividers, links and code blocks

> [!exercise] A quote goes on by itself %%re /^> first line\n> second line$/m%% %%optional%%
> Press Enter at the end of "> first line": the next line starts with `>` by itself. Write "second line".

> first line

> [!exercise] Divider %%re /^---$/m%% %%optional%%
> On the empty line below, type three hyphens `---` to make a divider (or use Markdown > Code, Tables, Dividers and Drawings > Divider).



> [!exercise] Web link %%re /\[Stemma repository\]\(https:\/\/github\.com\/[^)]+\)/%% %%optional%%
> Write the text below as a Markdown link: `[Stemma repository](https://github.com/Driver066/stemma)`.

Stemma repository

> [!exercise] Python code block %%re /^```python\n[\s\S]*print[\s\S]*\n```$/m%% %%optional%%
> Use Markdown > Code, Tables, Dividers and Drawings > Python Code Block to insert a code block, and write `print("hi")` in it.

## Optional · Compare four views of the source

> [!exercise] Source with highlighting %%event mode:source-highlight%% %%optional%%
> Choose Source with Highlighting from the mode menu on the tab bar. Find the word you made bold at the top. Compare its color with the asterisks.

> [!exercise] Plain source %%event mode:source%% %%optional%%
> Now switch to Plain Source: the text as written, without any styling.

> [!exercise] Read highlighted source %%event mode:read-source-highlight%% %%optional%%
> Choose Read-Only Source with Highlighting. When the lock appears, select the bold markers near the top.

> [!exercise] Read plain source %%event mode:read-source%% %%optional%%
> Choose Read-Only Plain Source and copy the word with its asterisks. Switch back to Live Preview before you keep writing.

## Optional · Properties, file names and headings

> [!exercise] Add properties %%note-re /^tags: \x5b[^\]]*practice[^\]]*\]$/m%% %%optional%%
> This note has no properties at the top. Before its first line, add:
> ```
> ---
> tags: [practice]
> ---
> ```
> Live preview shows them as a small table.

> [!exercise] Rename a file by its title %%file Renamed.md%% %%no-file Rename me.md%% %%optional%%
> Open [[Rename me]], click the big title at the top, change it to "Renamed" and press Enter: the file is renamed, and the link here follows.

> [!exercise] Compare a file name with a heading %%opened Matching title.md%% %%opened Two titles.md%% %%optional%%
> Open [[Matching title]] and [[Two titles]] in editing and reading modes. With the default settings, only the second note has two titles. Preview the first note as PDF. Toggle Merge matching titles under Text, compare the top of the page, then cancel.
> > [!tip]- Will the file name change?
> > Edit the heading that starts with `#` in [[Two titles]]. Watch the file tree. To rename the file itself, right-click the tab and choose Rename….

## Optional · Spacing Chinese and English

> [!exercise] Add the spaces at once %%has 我用 Python 算了 3 次%% %%did cjk-spacing%% %%optional%%
> Select just the sentence below and choose Edit > Add Spaces Between Chinese and English. Look on either side of the numbers and English words.
> > [!tip]- What about code and math?
> > Repeat on the two lines in [[Markdown practice#Spaces between Chinese and English]]. Look at `print(1)` and $x$.

我用Python算了3次，比C++版本快。

## Optional · Line numbers and page width

These settings carry over to your own folders. Note your choices so you can restore them afterwards.

> [!exercise] Line numbers in notes %%setting noteLineNumbers = true%% %%optional%%
> Open the settings (Cmd/Ctrl+,) and turn on Show line numbers in notes on the Editor page. You can turn it off again afterwards: the exercise is remembered.
> > [!tip]- Jump to a line
> > Click the line and column in the status bar, enter `5:3` and press Enter. Where did the cursor land? Select several lines and check the word and line counts.

> [!exercise] Another width of the text %%setting noteWidth = 100%% %%optional%%
> In Settings > Appearance, set the note width to Full width. Set it back when you have seen it.

## Optional · Fonts, themes and illustrations

> [!exercise] Compare two font presets %%event settings:font-preset%% %%optional%%
> In Settings > Appearance > Fonts, note your four choices. Under Font preset, choose Flight, then Folio. Compare 角动量 in the heading and the text below it. Which preset uses Source Han Serif in the text?
>
> Change only Latin text to Atkinson Hyperlegible Next. Does the preset now read Custom?
>
> For noncommercial work, you can also try Stemma (Beta · NC). Change only Chinese text to Source Han Sans. Does `return` change in the code sample, or just 转动惯量 in the comment?
>
> Settings persist outside the sandbox, so restore your fonts afterwards. The exercise stays complete.

> [!exercise] Try WenKai bold %%event settings:wenkai-stroke%% %%optional%%
> Narrow the window with the file sidebar open. Use the category menu beside the search box to find Appearance, then widen the window again.
> In Settings > Appearance > Fonts, choose LXGW WenKai for Chinese text. Drag the LXGW WenKai bold stroke slider while watching 角动量 and L in the sample. Try 0 for the original bold. Settings persist outside the sandbox, so you can click Reset to return to 0.025 em and switch back to your previous font.

Compare 角动量 L with **角动量 L**. Watch the Chinese characters and the Latin letter.

> [!exercise] Switch colors from the title bar %%event settings:quick-theme%% %%optional%%
> Click the palette to the left of the gear. Note which picture is checked, hover over another and watch $F=ma$ and the sidebar. Move away to restore your colors, then click a picture to apply it. Settings persist outside the sandbox, so you can switch back afterwards.

> [!exercise] Porcelain by day, Blueprint by night %%setting colorTheme = "porcelain"%% %%setting darkColorTheme = "blueprint"%% %%optional%%
> Make a note of your current colors. In Settings > Appearance, turn on Different themes for light and dark. Pick Porcelain for light and Blueprint for dark. Come back to this note and switch between Light and Dark in the title bar palette. Which look has ticks along the edges? The colors apply to every workspace, so feel free to restore yours afterwards.

> [!exercise] Snow by day, fireworks at night %%setting colorTheme = "christmas"%% %%setting darkColorTheme = "new-year-2027"%% %%optional%%
> Note your current colors. In Settings > Appearance, turn on Different themes for light and dark. Choose First Snow for light and Midnight for dark. Switch looks to find the Christmas ornaments and the fireworks above 2027 beside the note title. If the corner is empty, widen the editor and check Show the title above a note in Settings > Editor. Compare the two endpieces and find the clock tower in the manual.
>
> If you use motion, scroll back to the title, click the first line and pause for at least four seconds. Start typing to bring the picture to rest. In Settings > Appearance > Illustrations, turn off Animate for the corner to keep the ornaments or fireworks still. Collapse a few folders to make room for the tree lights below the files.

> [!exercise] Keep the picture, remove the flourish %%setting themeCallouts = false%% %%setting themeTitle = false%% %%optional%%
> In Settings > Appearance > Theme decorations, turn off Callout frames and Note title ornaments. Compare the frame of this exercise and the flourish below the file name. Can you still see the corner picture?
>
> Now try moving only the endpiece. In Appearance > Illustrations, show the endpiece and turn on Animate only for that row. Scroll to the end of this note, click in the text and pause. In Catppuccin, watch three paw prints step across the page. Settings persist outside the sandbox, so restore your choices when done.

## Optional · Return to your work from Home

> [!exercise] Find your saved work after returning home %%event sandbox:home%% %%did save in Markdown practice.md%% %%file Markdown practice.md has Still here%% %%optional%%
> Open [[Markdown practice]], type “Still here” at the end and press Cmd/Ctrl+S. Choose File > Return to Sandbox Home. Open the note again to check that your words are still there.
> > [!tip]- Select a range in the file tree
> > Collapse the top-level folders A, B and C. Expand A and Shift-click C. Are the visible contents of A selected too? Shift-click B to shorten the range. Right-click a selected row, choose Copy Relative Paths and paste in [[Markdown practice]]. Match each line to a row.
