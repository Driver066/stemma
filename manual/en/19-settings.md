# Settings

Cmd/Ctrl+, (or the gear at the right of the title bar) opens the settings in a tab; while no folder is open, they take the place of the welcome page, with ← Back to return. Changes take effect at once and are saved on their own.

| Section | Has |
| --- | --- |
| General | The interface language; saving: Save automatically (off at first), what pressing Save also does (spaces between Chinese and English, formatting code), file history and the kinds of file it keeps; files and links: updating links when a file moves, link previews, the templates folder, what search leaves out; the [environment](01-getting-started.md#checking-what-is-installed) check, with how to install what is missing |
| Editor | The default editing mode; notes: the title above a note, line numbers, the heading path while scrolling, the word count, lining up tables, closing quotes in text; the format bar and [its buttons](02-editing.md#customizing-the-format-bar); [focus mode](02-editing.md#focus-mode): its unit and typewriter scrolling; callout kinds of your own; completion: completions while typing, adding imports for suggestions, and how library completion is doing (pyright, clangd) |
| Spelling and grammar | English spelling and grammar: spelling, grammar, comments in code, which English, your dictionary, suggestions turned off |
| Appearance | Light or dark, inverting PDFs in the dark look, light drawing boards and structure editors in the dark look; text size, note width (readable, full or a percentage), the highlight color for matching text; tab width (narrower when many are open, or always the whole name); the sidebar tabs |
| Math | Typing math: snippets on or off, Stemma's snippets, the typing aids and [rainbow brackets](03-math.md#writing-math); your own math commands and [numbering display math](03-math.md#numbered-equations-and-references) (as in LaTeX, all, or none); checking steps, units and chemical equations, and which earlier values math uses (this section or the whole file); how vectors are written; your snippets, importing from LaTeX Suite, the list of snippets |
| Run | Python and the Python formatter, the C++ compiler, the C compiler and their flags |
| LaTeX | Building: the build tool (latexmk or Tectonic), the TeX engine, building again on save; the profiles for export from Markdown |
| Browser | Search engine, home page, opening web links in Stemma, clearing browsing data, the ad blocker, extensions |
| Keyboard shortcuts | A list of the keys |

## Searching the settings

The box above the list of sections searches all of them at once. Every word typed has to be found, in the name of a setting, in its explanation, or in the title of its group or section ("save" lists everything that happens on Save, "dark" everything about the dark look). Chinese names are also found by the first letters of their pinyin. The settings found can be changed right there; Open this page beside a section goes to the whole section, and Escape clears the search.

## Where settings are kept

Settings belong to this computer, not to a folder: another folder or the sandbox uses the same settings. A vault's own settings (where attachments go, the templates folder, Callout Manager) are read from its `.obsidian/` folder and never changed.
