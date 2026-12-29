## Give a callout a title

Each line of a callout starts with `>`. Start on a new line below “Write here”. Leave a blank line after the exercise so the two boxes stay separate.

> [!exercise] A first callout %%re /^> \[!note\]/m%%
> Type `> [!note]` on the first line, then `> ` and a short note on the second. Move the cursor away and look for the icon.

Write here:


> [!exercise] Pick the kind from the suggestions %%re /^> \[!tip\]/m%%
> Type just `> [!`, choose tip from the list and press Enter. How do the icon and color compare with the first note?

Write here:


> [!exercise] A title of your own %%re /^> \[!warning\] Mind the units/m%%
> The title follows the kind. Write a warning with the title “Mind the units”.
> > [!tip]- Where does the title go?
> > Write `> [!warning] Mind the units` on the first line. Compare kinds in [[Callout samples]].

Write here:


## Optional · Use the menu and fold callouts

> [!exercise] Insert from the menu %%did lang:insert:md.callout.question%% %%re /^> \[!question\]/m%% %%optional%%
> Put the cursor on the empty line below and use Markdown > Callout > Question.

Write here:


> [!exercise] Folded at first %%re /^> \[!\w+\]-/m%% %%optional%%
> Write a callout that starts folded: a minus sign right after the kind, as in `> [!tip]- Answer`. Click the arrow to open it.
> > [!tip]- Find hidden text
> > Add a distinctive line to the box and fold it. Search for the line with Cmd/Ctrl+F. Does the box open?

Write here:


> [!exercise] Foldable but open %%re /^> \[!\w+\]\+/m%% %%optional%%
> This time with a plus sign: `> [!example]+ Worked example`. Click the arrow to fold it. In Reading View, click anywhere on the title line to open it again. Return to Live Preview when you finish.

Write here:


## Optional · Nest callouts, code, math and dividers

> [!exercise] A callout in a callout %%re /^> \[![^\]]+\].*\n(>.*\n)*> > \[!/m%% %%optional%%
> Write a note with a tip inside it: the inner lines start with `> > `.

Write here:


> [!exercise] A code block in a callout %%re /^> ```python\n> .+\n(>.*\n)*> ```/m%% %%optional%%
> The note below starts a Python block. Press Enter after `python`. The next line starts with `> `. Add a line of Python, press Enter and type three backticks to close the block.

> [!note] Code
> ```python

> [!exercise] Display math in a callout %%re /^> \$\$\n> .+\n> \$\$/m%% %%optional%%
> Write display math in the note below: three lines, `> $$`, `> F = ma`, `> $$`. While you edit it, the typeset preview is below it.

> [!note] Newton's second law
> Write here:

> [!exercise] A divider in a callout %%re /^> \[!note\] Two parts\n(>.*\n)*>\s*\n> ---\n> .+/m%% %%optional%%
> Put a divider between the two lines of the note below: first an empty line (only `>`), then `> ---`.

> [!note] Two parts
> First part
> Second part

## Optional · Pair theorems with proofs and problems with solutions

> [!exercise] Theorem and proof %%re /^> \[!theorem\]/m%% %%re /^> \[!proof\]/m%% %%optional%%
> Write a theorem, and below it (after an empty line) its proof. The last line of a proof gets a ∎ at its end by itself.

Write here:


> [!exercise] Definition and worked problem %%re /^> \[!definition\]/m%% %%re /^> \[!(exercise|problem)\]/m%% %%re /^> \[!solution\]/m%% %%optional%%
> Write a definition, a problem (or exercise) and a solution. An exercise without checks is an ordinary callout.

Write here:


## Optional · Choose your own colors and icons

Custom kinds stay in your settings. You can remove the one you create when you finish.

> [!exercise] Add a kind in the settings %%setting-has calloutTypes "id":"%% %%optional%%
> In the Callouts part of Settings > Editor, add a kind of your own (such as `lab`) and choose its color and icon.

> [!exercise] Use your own kind %%re /^> \[!(?!note|tip|warning|question|example|quote|theorem|proof|definition|problem|exercise|solution|info|success|danger|failure|bug|abstract|summary|todo|important|hint|check|done|help|faq|caution|attention|fail|missing|error|cite|tldr|lemma|proposition|corollary|remark|formula|given)[^\]]+\]/m%% %%optional%%
> Below, write a callout of the kind you just added, and see its color and icon.

Write here:
