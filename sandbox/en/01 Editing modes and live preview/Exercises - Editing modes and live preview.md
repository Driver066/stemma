Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done" and its box turns green. The place to answer is right below each exercise: make your changes there. If you get stuck, open the Hint. The Exercises button at the right of the status bar shows how far this note is done; click it to go to the next exercise not done yet.

> [!info] The checks hide in the title line
> At the end of each exercise's title line, `%%…%%` comments say what is checked. They are hidden until the cursor is on that line. You may peek, but try first.

## Editing and reading modes

> [!exercise] Live preview with marks %%event mode:live-marks%%
> Click the mode button at the top right of the tab bar and choose Live Preview with Markers: marks such as `**` stay in sight.

> [!exercise] Source with highlighting %%event mode:source-highlight%%
> Now switch to Source with Highlighting: the text as written, in a fixed-width font, with syntax colors.

> [!exercise] Plain source %%event mode:source%%
> Now switch to Plain Source: the text as written, without any styling.

> [!exercise] Read a note %%event mode:read%%
> Choose Reading View. Select **this phrase** and check that the asterisks stay hidden. Click the hint's title line to open it.
> > [!tip]- Try a formula
> > Click $F=ma$. It stays typeset.

> [!exercise] Read highlighted source %%event mode:read-source-highlight%%
> Choose Read-Only Source with Highlighting and find the Markdown around the phrase above.

> [!exercise] Read plain source %%event mode:read-source%%
> Choose Read-Only Plain Source. Copy the same phrase with its asterisks.

> [!exercise] Back to live preview from the Markdown menu %%did lang:mode:live%%
> Use Markdown > Editing Mode > Live Preview in the menu bar (or click Markdown at the right of the status bar) to switch back.

## Text formatting

> [!exercise] Bold %%has **Newton**%%
> Select "Newton" in the line below and press Cmd/Ctrl+B.
> > [!tip]- Hint
> > You can also type two asterisks on each side: `**Newton**`.

Newton stated three laws of motion.

> [!exercise] Try WenKai bold %%event settings:wenkai-stroke%%
> In Settings > Appearance > Fonts, choose LXGW WenKai for Chinese text. Drag the LXGW WenKai bold stroke slider while watching 角动量 and L in the sample. Try 0 for the original bold. Settings persist outside the sandbox, so you can click Reset to return to 0.025 em and switch back to your previous font.

Compare 角动量 L with **角动量 L**. Watch the Chinese characters and the Latin letter.

> [!exercise] Italic %%re /(?<!\*)\*inertia\*(?!\*)|_inertia_/%%
> Make "inertia" below italic: select it and press Cmd/Ctrl+I.

The tendency of a body to keep its motion is called inertia.

> [!exercise] Strikethrough %%has ~~geocentric~~%% %%did lang:insert:md.strike%%
> Select "geocentric" and use Markdown > Text Style > Strikethrough.

Copernicus overturned the geocentric model.

> [!exercise] Inline code %%has `print()`%%
> Put backticks around print() to make it inline code. The `<>` button of the format bar does the same.

In Python, print() writes output.

> [!exercise] Highlight %%has ==units==%%
> Select "units" and click the highlighter button of the format bar (or type two equals signs on each side).

Never forget the units of a quantity.

## Headings and paragraphs

> [!exercise] Level 3 heading %%re /^### Kinematics$/m%%
> Put the cursor on the line "Kinematics" below and press Cmd+Opt+3 (Ctrl+Alt+3 on Windows and Linux): it becomes a level 3 heading.

Kinematics

> [!exercise] Back to body text %%re /^Dynamics$/m%%
> The line below is a level 4 heading. Use Markdown > Heading > Body Text to make it an ordinary paragraph again.

#### Dynamics

## Lists

> [!exercise] Bulleted list %%re /^- displacement\n- velocity\n- acceleration$/m%%
> Make the three lines below a bulleted list: select them and choose Lists > Bulleted List on the format bar (or type `- ` before each).

displacement
velocity
acceleration

> [!exercise] Numbered list goes on by itself %%re /^3\. acceleration$/m%%
> Press Enter at the end of "2. velocity" and write "acceleration": the number 3 comes by itself.

1. displacement
2. velocity

> [!exercise] Tick a task %%has - [x] Read this note%%
> Click the box below to tick it.

- [ ] Read this note

> [!exercise] Indent an item %%re /^- fruit\n\s+- apple$/m%%
> Put the cursor on the line "apple" and press Tab: it moves in under "fruit".

- fruit
- apple

## Quotes, dividers, links, code blocks

> [!exercise] A quote goes on by itself %%re /^> first line\n> second line$/m%%
> Press Enter at the end of "> first line": the next line starts with `>` by itself. Write "second line".

> first line

> [!exercise] Divider %%re /^---$/m%%
> On the empty line below, type three hyphens `---` to make a divider (or use Markdown > Code, Tables, Dividers and Drawings > Divider).



> [!exercise] Web link %%re /\[Stemma repository\]\(https:\/\/github\.com\/[^)]+\)/%%
> Write the text below as a Markdown link: `[Stemma repository](https://github.com/Driver066/stemma)`.

Stemma repository

> [!exercise] Python code block %%re /^```python\n[\s\S]*print[\s\S]*\n```$/m%%
> Use Markdown > Code, Tables, Dividers and Drawings > Python Code Block to insert a code block, and write `print("hi")` in it.

## Properties and the title

> [!exercise] Add properties %%note-re /^tags: \x5b[^\]]*practice[^\]]*\]$/m%%
> This note has no properties at the top. Before its first line, add:
> ```
> ---
> tags: [practice]
> ---
> ```
> Live preview shows them as a small table.

> [!exercise] Rename a file by its title %%file Renamed.md%% %%no-file Rename me.md%%
> Open [[Rename me]], click the big title at the top, change it to "Renamed" and press Enter: the file is renamed, and the link here follows.

> [!exercise] Compare a file name with a heading %%opened Matching title.md%% %%opened Two titles.md%%
> Open [[Matching title]] and [[Two titles]] in editing and reading modes. With the default settings, only the second note has two titles. Preview the first note as PDF. Toggle Merge matching titles under Text, compare the top of the page, then cancel.

## Spaces between Chinese and English

> [!exercise] Add the spaces at once %%has 我用 Python 算了 3 次%% %%did cjk-spacing%%
> Use Edit > Add Spaces Between Chinese and English to put spaces between the Chinese and the English and digits of the line below.

我用Python算了3次，比C++版本快。

## Settings

> [!exercise] Line numbers in notes %%setting noteLineNumbers = true%%
> Open the settings (Cmd/Ctrl+,) and turn on Show line numbers in notes on the Editor page. You can turn it off again afterwards: the exercise is remembered.

> [!exercise] Another width of the text %%setting noteWidth = 100%%
> In Settings > Appearance, set the note width to Full width. Set it back when you have seen it.

> [!exercise] Switch colors from the title bar %%event settings:quick-theme%%
> Click the palette to the left of the gear. Note which picture is checked, hover over another and watch $F=ma$ and the sidebar. Move away to restore your colors, then click a picture to apply it. Settings persist outside the sandbox, so you can switch back afterwards.

> [!exercise] Porcelain by day, Blueprint by night %%setting colorTheme = "porcelain"%% %%setting darkColorTheme = "blueprint"%%
> Make a note of your current colors. In Settings > Appearance, turn on Different themes for light and dark. Pick Porcelain for light and Blueprint for dark. Come back to this note and switch between Light and Dark in the title bar palette. Which look has ticks along the edges? The colors apply to every workspace, so feel free to restore yours afterwards.

> [!exercise] Snow by day, fireworks at night %%setting colorTheme = "christmas"%% %%setting darkColorTheme = "new-year-2027"%%
> Note your current colors. In Settings > Appearance, turn on Different themes for light and dark. Choose First Snow for light and Midnight for dark. Switch looks to find the Christmas ornaments and the fireworks above 2027 beside the note title. If the corner is empty, widen the editor and check Show the title above a note in Settings > Editor. Compare the two endpieces and find the clock tower in the manual.
>
> If you use motion, scroll back to the title, click the first line and pause for at least four seconds. Start typing to bring the picture to rest. In Settings > Appearance > Illustrations, turn off Animate for the corner to keep the ornaments or fireworks still. Collapse a few folders to make room for the tree lights below the files.

> [!exercise] Keep the picture, remove the flourish %%setting themeCallouts = false%% %%setting themeTitle = false%%
> In Settings > Appearance > Theme decorations, turn off Callout frames and Note title ornaments. Compare the frame of this exercise and the flourish below the file name. Can you still see the corner picture?
>
> Now try moving only the endpiece. In Appearance > Illustrations, show the endpiece and turn on Animate only for that row. Scroll to the end of this note, click in the text and pause. In Catppuccin, watch three paw prints step across the page. Settings persist outside the sandbox, so restore your choices when done.

> [!exercise] Find your saved work after returning home %%event sandbox:home%% %%did save in Markdown practice.md%% %%file Markdown practice.md has Still here%%
> Open [[Markdown practice]], type “Still here” at the end and press Cmd/Ctrl+S. Choose File > Return to Sandbox Home. Open the note again to check that your words are still there.
