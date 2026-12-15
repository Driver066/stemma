Give selected text a color with the Text Color button of the format bar, Text Color in the context menu, or Markdown > Format > Text Color; press Cmd/Ctrl+Shift+C to center the paragraph or picture the cursor is in.

## Text color

<span style="color: var(--color-red)">Red</span>, <span style="color: var(--color-orange)">orange</span>, <span style="color: var(--color-yellow)">yellow</span>, <span style="color: var(--color-green)">green</span>, <span style="color: var(--color-blue)">blue</span>, <span style="color: var(--color-purple)">purple</span>, <span style="color: var(--color-pink)">pink</span>, <span style="color: var(--color-gray)">gray</span>

A color is written `<span style="color: var(--color-red)">…</span>`. It names a color variable rather than a fixed color, so it reads well on the light and the dark look alike (switch the theme to compare); exports to PDF and LaTeX take the light look's colors. Obsidian's themes name their colors the same way, so the note is colored in Obsidian too.

> [!example] Try it
> 1. Select "the point" in the sentence below and pick Blue under Text Color in the context menu.
> 2. With the cursor inside colored text, nothing selected, pick another color: the whole stretch changes.
> 3. With the cursor still in the colored text, choose Remove Text Color in the context menu: the whole stretch loses its color.
> 4. Color the whole sentence, then select just two words and choose Remove Text Color: only those words go back to the default color.
> 5. Picking the same color again also takes it away, and so does Clear Formatting on a selection.
>
> Here the point is at the end.

## Centering

<div align="center">

![[projectile.png|240]]

Figure 1: the path of a projectile

</div>

Markdown cannot center by itself. As on GitHub, Stemma centers what is between `<div align="center">` and `</div>` on lines of their own, with Markdown as usual inside: pictures, math, bold. While the cursor is not on a tag, the tag shows as a small "Centered" or "End of centered". It is centered in an exported PDF too, and an export to LaTeX makes it a `center` environment.

> [!example] Try it
> 1. Put the cursor on "This line can be centered" below and press Cmd/Ctrl+Shift+C: a tag goes above and below, and the line is centered.
> 2. Press it again to take the tags away.
> 3. Paragraph > Center in the context menu and Paragraph and Heading > Center on the format bar do the same.
>
> This line can be centered.

## Pasting a web address makes a link

Paste a web address (starting with `https://`) over selected text, and the text becomes the link `[text](address)`. With nothing selected, or over an address, it is pasted as it is.

> [!example] Try it
> Copy `https://en.wikipedia.org/wiki/Projectile_motion`, select "projectile" here, and paste.
