# Settings

Cmd/Ctrl+, (or the gear at the right of the title bar) opens the settings in a tab; while no folder is open, they take the place of the welcome page, with ← Back to return. Changes take effect at once and are saved on their own.

Use **Jump to group** beside a page title to go straight to a section such as Appearance → Text. Each page starts at the top and remembers its own position while the Settings tab is open. Clearing a search or returning from a note brings you back to where you left off.

| Section | Has |
| --- | --- |
| General | The interface language; Save automatically (off at first), Only when pressing Save (spaces between Chinese and English, formatting code), History (file history and the kinds of file it keeps); files and links: updating links when a file moves, link previews, the templates folder, what search leaves out; the to-do list's [quick-capture key](25-tasks.md#quick-capture); the [environment](01-getting-started.md#checking-what-is-installed) check, with how to install what is missing |
| Editor | The default editing mode for notes and the [default notebook view](12-notebooks.md#notebook-views); notes: the title above a note, line numbers, the heading path while scrolling, the word count and [what it leaves out](02-editing.md#word-count), lining up tables, closing quotes in text; the format bar and [its buttons](02-editing.md#customizing-the-format-bar); [focus mode](02-editing.md#focus-mode): its unit and typewriter scrolling; callout kinds of your own; completion: completions while typing, adding imports for suggestions, and how library completion is doing (pyright, clangd) |
| Spelling and grammar | English spelling and grammar: spelling, grammar, comments in code, which English, your dictionary, suggestions turned off; [read aloud](02-editing.md#reading-aloud-to-proofread): speed, English voice, Try it |
| Appearance | [Color theme](#color-themes-note-colors-and-fonts) (one for each look if you like), light or dark, inverting PDFs in the dark look, light drawing boards and structure editors in the dark look; note colors, LaTeX syntax highlighting; fonts (Latin text, Chinese text, headings, code); text size, note width (readable, full or a percentage), the highlight color for matching text; tab width (narrower when many are open, or always the whole name); [motion](#motion) and the pomodoro picture; the sidebar tabs |
| Math | Typing math: snippets on or off, Stemma's snippets, the typing aids and [rainbow brackets](03-math.md#writing-math); your own math commands and [numbering display math](03-math.md#numbered-equations-and-references) (as in LaTeX, all, or none); checking steps, units and chemical equations, and which earlier values math uses (this section or the whole file); how vectors are written; [recognizing text and math in pictures](03-math.md#recognizing-text-and-math-in-pictures): the default mode, the model, its Python, checking which are installed; your snippets, importing from LaTeX Suite, the list of snippets |
| Run | Python and the Python formatter, the Java development kit, class path and language server, the C++ compiler, the C compiler and their flags |
| LaTeX | Building: the build tool (latexmk or Tectonic), the TeX engine, building again on save; the profiles for export from Markdown |
| Browser | Search engine, home page, opening web links in Stemma, clearing browsing data, the ad blocker, extensions; [clipping](17-browser.md#clipping-pages): the folder for clipped pages, saving pictures with the note |
| Keyboard shortcuts | A list of the keys |

When the Settings pane is narrow, use the category menu beside the search box. Wider controls move below their descriptions. Widen the pane to see the category list again.

## Color themes, note colors and fonts

With a folder open, click the palette (**Switch theme**) to the left of the gear in the title bar to try colors on the note in front of you.

- System, Light and Dark take effect immediately and leave the picker open.
- Hover over a picture to preview its colors. Move away to restore yours. You can also preview with the arrow keys. Click or press Enter to apply and close, or press Esc or click outside to dismiss the preview.
- Open **Appearance settings** to pick different themes for light and dark. With that option on, the palette changes only the current look.

Each color theme has a light and a dark look. You can also choose the theme and the look under Settings > Appearance.

| Theme | Look |
| --- | --- |
| Stemma | The neutral warm grays it starts with |
| Glacier and Nebula | Pale ice blue by day and deep violet by night; headings from dark to light, purple italics, and orange bold and yellow italics in the dark look |
| Paper and Ink | Ink on warm paper in a serif face, closest to the exported PDF (colors from Flexoki) |
| Catppuccin | Latte by day and Mocha by night: soft pastels, headings in a rainbow |
| Rosé Pine | Dawn by day and Moon by night: muted rose, pine and gold on soft paper and dusk violet |
| Graph and Chalk | By day, notes on green-ruled graph paper in blue ink; by night, chalk on a dark green board |
| Tracing Paper and Blueprint | Graphite and drafting blue on cool white paper by day, pale blue math and amber accents on Prussian blue by night |
| Porcelain and Amber Glass | Celadon sidebars, deep green headings and blue-black math by day, warm white text and mint links on brown by night |
| Orchard and Fireflies | Leaf green math and apple red on pale wheat by day, honey-colored math and pear green headings on dark cherry by night |
| Christmas | Holly green on warm paper in First Snow, lights in a pine forest in Pine Night |
| New Year 2027 | Stars on pale violet in Daybreak, fireworks against deep blue in Midnight |

**Different themes for light and dark** splits the picker into Light theme and Dark theme, one theme each, such as Paper in light and Catppuccin Mocha in dark. Each card then shows only that look, under that look's own name (Glacier, Nebula, Latte, Mocha, Graph paper, Chalkboard…). Both start from the theme you had; turned off, the theme of the look showing now stays for both. Until you turn it on, both looks keep the same theme, as before.

The theme colors the whole app: the sidebars, tabs, code, callouts, the lines of plots, the terminal and notebook output, and the paper of the structure editor, drawing boards and 3D molecules. Graph and Chalk adds a grid or chalk dust to notes. Tracing Paper and Blueprint adds fine ticks along the edges of notes.

In **Settings > Appearance > Theme decorations**, turn off Callout frames to keep collapsible callouts with a plain border. Note title ornaments and Heading ornaments are separate, so you can keep the picture in the corner while removing the flourish below the title. Paper patterns, tabs, files and outline, drafts, notebook cells, the code editor and the manual also have their own switches. These choices apply across themes and both looks. Your colors and font choices stay in place.

**Welcome artwork** controls the illustrations on both the welcome page and the guide. You can also toggle it at the end of the theme list in **Appearance** at the top right of either screen.

Under **Appearance > Illustrations**, each picture has a **Show** switch and an **Animate** switch. Turn off Animate to keep a still picture. Hiding a picture remembers your motion choice for the next time you show it. Pictures stay out of your files and exported PDFs. Focus mode temporarily hides all three pictures and code navigation.

- **Note corner illustration** sits beside the title and disappears in narrow panes or when you hide the title.
- **Illustration below files and outline** uses the space left below the list. A long list gets the whole panel.
- **Note endpiece** sits below the last line of a note or Markdown draft. Scroll to the end to see it.

Under Appearance > Theme, **Code navigation** shows nearby line numbers on the right in wide editors. Hover over a number to see its label or click to jump there. Python, C, C++, Java and JS/TS show functions and comments. JSON and JSONC mark multiline objects and arrays, YAML marks nested groups, and TOML and INI mark section headers. HTML and XML show multiline elements and CSS shows rules. [LaTeX](14-latex.md#navigate-and-fold-source) shows sections and environments, and `.bib` files show bibliography entries. Toggle navigation at the top right. It hides automatically in a narrow split.

**Code editor accents** under Appearance > Theme decorations controls the gutter background, rulers and margin symbols. Navigation and JSON paths still work with accents off. Plain text keeps wrapping, and tables and web previews retain their own layouts.

**Note colors**, as with Obsidian's Style Settings plugin, change single colors over the theme: the accent, the note title, headings 1 to 6, bold, italics, math, links and highlights. Pick the light or the dark look first: each keeps its own. A color you changed has a Follow the theme button beside it, which gives it back to the theme.

**LaTeX syntax highlighting** lets you change the colors of structure commands, environment names, general and math commands, math content, delimiters and alignment, reference keys and comments. Choose Light or Dark and change a swatch to see the sample update. Follow the theme resets one color. Follow the theme for all resets all LaTeX colors for that look.

In **Settings > Appearance > Fonts**, choose a **Font preset** to set all four fonts at once. Your color theme, text size and WenKai bold stroke stay the same.

| Font preset | Latin text | Chinese text | Headings | Code |
| --- | --- | --- | --- | --- |
| Flight | Source Serif 4 | Source Han Sans | Source Han Serif | JetBrains Mono |
| Folio | Literata | Source Han Serif | Source Han Sans | Source Code Pro |
| Field Notes | Inter | LXGW WenKai | Same as the text | Maple Mono |
| Stemma (Beta · NC) | Stemma Rill | Stemma Rill | Stemma Rill | Stemma Mono |

You can still change each font separately. If the combination doesn't match a preset, the menu shows **Custom**. Choose **From the theme** to restore the defaults. Text and code use the theme's fonts, and headings follow the text.

The official installer includes these fonts for offline use.

| For | Fonts |
| --- | --- |
| Latin text | Inter, Source Serif 4, Literata, Atkinson Hyperlegible Next, IBM Plex Sans, Source Sans 3, Stemma Rill (Beta · NC) |
| Chinese text | Source Han Sans (Noto Sans SC), Source Han Serif (Noto Serif SC), LXGW WenKai, Stemma Rill (Beta · NC) |
| Headings | Smiley Sans, or the Chinese fonts above |
| Code | JetBrains Mono, Fira Code, Cascadia Code, Source Code Pro, Maple Mono, Stemma Mono (Beta · NC) |

**Stemma Rill** (微弧) covers all 8,105 characters in the *Table of General Standard Chinese Characters* and includes symbols for math and science. **Stemma Mono** is a monospaced code font. Both are optional beta fonts licensed separately for **noncommercial use only (NC)**. For commercial work, switch to other fonts licensed for that use. This restriction leaves Stemma's software license and your rights to your content unchanged.

System, System serif, System Song and System Kai use fonts the computer already has. You can choose Latin and Chinese text fonts separately, even on the same line. Chinese characters in code comments follow the Chinese text font. JetBrains Mono, Fira Code and Cascadia Code join signs such as `!=` and `->` into one.

Choose **LXGW WenKai** for Chinese text or Headings to show the **LXGW WenKai bold stroke** slider above the font sample. Drag it to compare the bold Chinese characters in 角动量 with the adjacent Latin letters. Only bold Chinese characters set in WenKai get a thicker stroke. It follows the text color. Headings set to Same as the text follow the Chinese text font.

The width scales with the font size. The default of `0.025 em` adds a 0.4 pixel stroke at 16 pixels. Choose a width from 0 to 0.050 em. Set it to 0 to use the font's original bold or click Reset to return to 0.025 em. Stemma remembers the width when you switch fonts.

## Motion

Click in a note and pause for at least four seconds. Visible illustrations with Animate on take turns, one at a time, with at least 18 seconds between gestures. In a split, only the focused editor and the sidebar participate. Typing, composing text, scrolling or dragging a selection brings the picture to rest.

To watch the sidebar first, turn on Animate only for the illustration below files and outline. In Catppuccin Latte, watch the sleeping kitten breathe as steam rises from the cup. In Christmas, the lights come on one row at a time.

Stemma also gives feedback as you work.

- A result written by Shift+Cmd/Ctrl+E (or worked out by SymPy) lights up for a moment, with a small tick after it.
- A step that [checking](08-checking.md) marked as wrong lights up the same way once you put it right and the mark goes.
- When code finishes successfully in the output panel, a tick appears briefly.
- With Save automatically off, the tab's close button turns into a tick for a moment after Cmd/Ctrl+S.
- When a pomodoro focus session ends, the timer in the status bar shows "Focus done" with a leaf for a few seconds.

In Appearance > Motion, **Motion** defaults to Follow the system. Choose On for full motion. Reduced keeps the color changes, and Off hides the marks and the specks on the timer ring. Both keep all three pictures still, as does Follow the system when your system asks for less motion.

For **Pomodoro picture**, choose the [focus forest](24-timer.md#the-focus-forest), the squares alone, or none.

## Searching the settings

The box above the list of sections searches all of them at once. Every word typed has to be found, in the name of a setting, in its explanation, or in the title of its group or section ("save" lists everything that happens on Save, "dark" everything about the dark look). Chinese names are also found by the first letters of their pinyin. Change a setting right in the results, or follow **Show in context** beside its path to focus it on the full page. Use **Back to results** to return to the same place in your search. Escape in the search field clears it.

Search settings also looks up commands and their keys on this computer. Try `New File` or type `Ctrl+N` (on a Mac, `⌘N` or `Cmd+N`). The shortcut results are for reference. Choose **View all shortcuts** to open the full list.

## Where settings are kept

Settings are shared across folders on this computer. In the sandbox, Appearance > Sidebar tabs and Editor > Format bar buttons (including format bar visibility) are temporary. Restore my layout or leave the sandbox to return to your personal settings. Restore Default Layout uses the factory order. To keep your choices, confirm Apply to my settings… for that group only. A vault's own settings (where attachments go, the templates folder, Callout Manager) are read from its `.obsidian/` folder and never changed.
