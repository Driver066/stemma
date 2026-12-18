Each exercise says "To do" beside its title, and turns into "✓ Done" once you have done what it asks. The place to answer is right below each exercise. The Exercises button at the right of the status bar shows how far this note is done; click it to go to the next one.

## Highlights and comments

> [!exercise] Highlight %%has ==acceleration==%%
> Put two equals signs on each side of "acceleration" below to highlight it.

The rate of change of velocity is acceleration.

> [!exercise] A comment in a line %%re /%{2}[^%\n]+%{2}/%%
> At the end of the line below, add a comment: two percent signs, the comment, two percent signs again. Comments show only while editing, and are left out of PDF exports.

Add a comment after this:

> [!exercise] Comment out a line with a key %%key toggle-comment%% %%re /<!--\s*Not needed for now\s*-->/%%
> Put the cursor on the line below and press Cmd/Ctrl+/. The editor wraps the line in an HTML comment with `<!--` and `-->`.

Not needed for now

## Footnotes

> [!exercise] A footnote %%re /\[\^(\w+)\][\s\S]*^\[\^\1\]: .+/m%%
> At the end of the line below, write the footnote mark `[^1]`, and on the next line its text, `[^1]: From the Principia`.

Newton's first law is also called the law of inertia

> [!exercise] An inline footnote %%re /\^\x5b[^\]]+\]/%%
> At the end of the line below, write an inline footnote: `^[the footnote text]`.

Kepler's three laws

> [!exercise] Preview a footnote %%event link-preview:footnote%%
> Hold Cmd/Ctrl and hover over the raised number after Newton’s first law to see the footnote.

> [!exercise] Preview the line that cites a footnote %%event link-preview:footnote-reference%%
> Hold Cmd/Ctrl and hover over the number next to “From the Principia” to see the line about Newton’s first law.

## Tags and block ids

> [!exercise] A tag %%re /(^|\s)#mechanics(\s|$)/m%%
> Add a space after the colon below, then type `#mechanics`. Typing `#` completes tags already used in the vault.

This section is about mechanics:

> [!exercise] A block id %%re /^This paragraph will be linked to\. \^[A-Za-z0-9-]+$/m%%
> Add a space and `^linked` at the end of the paragraph below. You can choose your own id using letters A–Z, digits and hyphens.

This paragraph will be linked to.

> [!exercise] A link to a block %%re /\[{2}[^\]#|]*#\^[A-Za-z0-9-]+(\|[^\]]*)?\]{2}/%%
> Type `[[#^` below, select the block id from the previous exercise and press Enter. The link will look like `[[#^linked]]`. You can omit the note name for a block in this note.

The link goes here:

## HTML

> [!exercise] Underline, superscript, subscript %%has <u>%% %%has <sup>%% %%has <sub>%%
> Below, write `<u>underlined</u>`, `10<sup>3</sup>` and `H<sub>2</sub>O`.

Write here:

> [!exercise] A line break %%re /<br\s*\/?>/%%
> Write `<br>` in the middle of the line below to break it there.

First line and second line

## Text color

> [!exercise] Color some text %%re /<span style="color: var\(--color-blue\)">main point<\/span>/%%
> Select "main point" in the sentence below, right-click it and choose Text Color > Blue (or use the text color button of the format bar).

The main point is in the second half.

> [!exercise] Change a color %%re /<span style="color: var\(--color-(?!red)[a-z]+\)">change my color<\/span>/%%
> Put the cursor inside the red text below (no need to select it) and choose another color: the whole stretch changes.

<span style="color: var(--color-red)">change my color</span>

> [!exercise] Remove a color %%lacks <span%% %%has no color any more%%
> Put the cursor in the colored text below, right-click it and choose Remove Text Color.

<span style="color: var(--color-green)">no color any more</span>

## Centering, and pasting links

> [!exercise] Center a paragraph %%key center%% %%re /^<div align="center">\n+Center this line\.\n+<\/div>$/m%%
> Put the cursor on the line below and press Cmd/Ctrl+Shift+C: a tag line goes above and below it, and it is centered.

Center this line.

> [!exercise] A pasted address becomes a link %%re /\[projectile motion\]\(https:\/\/[^)]+\)/%%
> Copy the address `https://en.wikipedia.org/wiki/Projectile_motion`, select "projectile motion" below and press Cmd/Ctrl+V.

projectile motion

## Escapes

> [!exercise] A literal backtick %%has Ctrl+Shift+\`%%
> Type a backslash and then a backtick after the last plus sign below. Move the cursor to the next line. The backslash should disappear and only `python3` should look like code.

Press Ctrl+Shift+ to open a terminal and type `python3`.
