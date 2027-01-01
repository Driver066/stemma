## Highlight a term and hide a draft

> [!exercise] Highlight %%has ==acceleration==%%
> Highlight a definition for the reader. Add two equals signs on each side of “acceleration” below, then move the cursor away.

The rate of change of velocity is acceleration.

> [!exercise] A comment in a line %%re /%{2}[^%\n]+%{2}/%%
> Keep a reminder to yourself in a comment. At the end of the line below type two percent signs, “check this”, then two more percent signs. Move the cursor away. What happened to the reminder?

Add a comment after this:

> [!exercise] Comment out a line with a key %%key toggle-comment%% %%re /<!--\s*Not needed for now\s*-->/%%
> Put the cursor on the line below and press Cmd/Ctrl+/. The editor wraps the line in an HTML comment with `<!--` and `-->`.
> > [!tip]- What survives export?
> > Open [[Syntax samples]] and choose File > Export to PDF…. Look for highlights, comments and footnotes in the preview. Cancel the export when you finish.

Not needed for now

## Optional · Write and preview footnotes

> [!exercise] A footnote %%re /\[\^(\w+)\][\s\S]*^\[\^\1\]: .+/m%% %%optional%%
> At the end of the line below, write the footnote mark `[^1]`, and on the next line its text, `[^1]: From the Principia`.

Newton's first law is also called the law of inertia

> [!exercise] An inline footnote %%re /\^\x5b[^\]]+\]/%% %%optional%%
> At the end of the line below, write an inline footnote: `^[the footnote text]`.

Kepler's three laws

> [!exercise] Preview a footnote %%event link-preview:footnote%% %%optional%%
> Hold Cmd/Ctrl and hover over the raised number after Newton’s first law to see the footnote.

> [!exercise] Preview the line that cites a footnote %%event link-preview:footnote-reference%% %%optional%%
> Hold Cmd/Ctrl and hover over the number next to “From the Principia” to see the line about Newton’s first law.
> > [!tip]- Math in a footnote
> > Open [[Syntax samples]]. Hold Cmd/Ctrl over the footnote number after Kepler’s third law, then over the number beside the formula in the footnote.

## Optional · Complete tags and block links

> [!exercise] A tag %%re /(^|\s)#mechanics(\s|$)/m%% %%optional%%
> Add a space after the colon below, then type `#mechanics`. Typing `#` completes tags already used in the vault.

This section is about mechanics:

> [!exercise] A block id %%re /^This paragraph will be linked to\. \^[A-Za-z0-9-]+$/m%% %%optional%%
> Add a space and `^linked` at the end of the paragraph below. You can choose your own id using letters A–Z, digits and hyphens.

This paragraph will be linked to.

> [!exercise] A link to a block %%re /\[{2}[^\]#|]*#\^[A-Za-z0-9-]+(\|[^\]]*)?\]{2}/%% %%optional%%
> Type `[[#^` below, select the block id from the previous exercise and press Enter. The link will look like `[[#^linked]]`. You can omit the note name for a block in this note. In another note, put the name of this note before `#^`.

The link goes here:

## Optional · Style text and add a line break

> [!exercise] Underline, superscript, subscript %%has <u>%% %%has <sup>%% %%has <sub>%% %%optional%%
> Below, write `<u>underlined</u>`, `10<sup>3</sup>` and `H<sub>2</sub>O`.

Write here:

> [!exercise] A line break %%re /<br\s*\/?>/%% %%optional%%
> Write `<br>` in the middle of the line below to break it there.

First line and second line

## Optional · Color and center text

Compare the rendered text with its HTML in [[Color and centering]].

> [!exercise] Color some text %%re /<span style="color: var\(--color-blue\)">main point<\/span>/%% %%optional%%
> Select "main point" in the sentence below, right-click it and choose Text Color > Blue (or use the text color button of the format bar).

The main point is in the second half.

> [!exercise] Change a color %%re /<span style="color: var\(--color-(?!red)[a-z]+\)">change my color<\/span>/%% %%optional%%
> Put the cursor inside the red text below (no need to select it) and choose another color: the whole stretch changes.

<span style="color: var(--color-red)">change my color</span>

> [!exercise] Remove a color %%lacks <span%% %%has no color any more%% %%optional%%
> Put the cursor in the colored text below, right-click it and choose Remove Text Color.

<span style="color: var(--color-green)">no color any more</span>

> [!exercise] Center a paragraph %%key center%% %%re /^<div align="center">\n+Center this line\.\n+<\/div>$/m%% %%optional%%
> Put the cursor on the line below and press Cmd/Ctrl+Shift+C: a tag line goes above and below it, and it is centered.

Center this line.

## Optional · Paste a URL and escape punctuation

> [!exercise] A pasted address becomes a link %%re /\[projectile motion\]\(https:\/\/[^)]+\)/%% %%optional%%
> Copy the address `https://en.wikipedia.org/wiki/Projectile_motion`, select "projectile motion" below and press Cmd/Ctrl+V.

projectile motion

> [!exercise] A literal backtick %%has Ctrl+Shift+\`%% %%optional%%
> Type a backslash and then a backtick after the last plus sign below. Move the cursor to the next line. The backslash should disappear and only `python3` should look like code.

Press Ctrl+Shift+ to open a terminal and type `python3`.
