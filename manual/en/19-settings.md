# Settings

Cmd/Ctrl+, (or the gear at the right of the title bar) opens the settings in a tab. Changes take effect at once and are saved on their own.

| Section | Has |
| --- | --- |
| General | The interface language; saving: Save automatically (off at first), file history and the kinds of file it keeps; the [environment](01-getting-started.md#checking-what-is-installed) check, with how to install what is missing |
| Editor | The default editing mode; the title above a note, line numbers in notes, updating links when a file moves, folders left out of search, the format bar and [its buttons](02-editing.md#customizing-the-format-bar), the heading path while scrolling, spaces between Chinese and English when pressing Save, link previews; the word count, lining up tables, the templates folder; completions while typing, adding imports for suggestions, and how library completion is doing (pyright, clangd); English spelling and grammar (spelling, grammar, comments in code, which English, your dictionary, suggestions turned off); callout kinds of your own |
| Appearance | Light or dark, inverting PDFs in the dark look, light drawing boards and structure editors in the dark look; tab width (narrower when many are open, or always the whole name); text size, note width (readable, full or a percentage); the highlight color for matching text |
| Math | Math snippets on or off, Stemma's snippets, your snippets, importing from LaTeX Suite, the list of snippets; checking steps, units and chemical equations, and which earlier values math uses (this section or the whole file); how vectors are written; your own math commands; [numbering display math](03-math.md#numbered-equations-and-references) (as in LaTeX, all, or none) |
| Run | Python, the C compiler, the C++ compiler and their flags; the Python formatter, formatting code when pressing Save |
| LaTeX | The build tool (latexmk or Tectonic), the TeX engine, building again on save; the profiles for export from Markdown |
| Browser | Search engine, home page, opening web links in Stemma, clearing browsing data, the ad blocker, extensions |
| Keyboard shortcuts | A list of the keys |

## Where settings are kept

Settings belong to this computer, not to a folder: another folder or the sandbox uses the same settings. A vault's own settings (where attachments go, the templates folder, Callout Manager) are read from its `.obsidian/` folder and never changed.
