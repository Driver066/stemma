Each exercise says "To do" beside its title, and turns into "✓ Done" once you have done what it asks. The place to answer is right below each exercise: write callouts under the line that says so, with an empty line between them and the exercise, or they join the exercise's box.

## Writing callouts

> [!exercise] A first callout %%re /^> \[!note\]/m%%
> Write a note below: `> [!note]` on the first line, then `> ` and some text on the second.

Write here:


> [!exercise] Pick the kind from the suggestions %%re /^> \[!tip\]/m%%
> On the empty line below, type `> [!`, choose tip from the list and press Enter.

Write here:


> [!exercise] A title of your own %%re /^> \[!warning\] Mind the units/m%%
> Write a warning titled "Mind the units": `> [!warning] Mind the units`.

Write here:


> [!exercise] Insert from the menu %%did lang:insert:md.callout.question%% %%re /^> \[!question\]/m%%
> Put the cursor on the empty line below and use Markdown > Callout > Question.

Write here:


## Folding

> [!exercise] Folded at first %%re /^> \[!\w+\]-/m%%
> Write a callout that starts folded: a minus sign right after the kind, as in `> [!tip]- Answer`. Click the arrow to open it.

Write here:


> [!exercise] Foldable but open %%re /^> \[!\w+\]\+/m%%
> This time with a plus sign: `> [!example]+ Worked example`. Click the arrow to fold it. In Reading View, click anywhere on the title line to open it again.

Write here:


## Callouts inside and what they hold

> [!exercise] A callout in a callout %%re /^> \[![^\]]+\].*\n(>.*\n)*> > \[!/m%%
> Write a note with a tip inside it: the inner lines start with `> > `.

Write here:


> [!exercise] A code block in a callout %%re /^> ```python\n> .+\n(>.*\n)*> ```/m%%
> The note below has a Python code block started. Press Enter at the end of the line `> ```python`: the new line starts with `> ` by itself. Write a line of code, then the closing ```.

> [!note] Code
> ```python

> [!exercise] Display math in a callout %%re /^> \$\$\n> .+\n> \$\$/m%%
> Write display math in the note below: three lines, `> $$`, `> F = ma`, `> $$`. While you edit it, the typeset preview is below it.

> [!note] Newton's second law
> Write here:

> [!exercise] A divider in a callout %%re /^> \[!note\] Two parts\n(>.*\n)*>\s*\n> ---\n> .+/m%%
> Put a divider between the two lines of the note below: first an empty line (only `>`), then `> ---`.

> [!note] Two parts
> First part
> Second part

## Kinds for science notes

> [!exercise] Theorem and proof %%re /^> \[!theorem\]/m%% %%re /^> \[!proof\]/m%%
> Write a theorem, and below it (after an empty line) its proof. The last line of a proof gets a ∎ at its end by itself.

Write here:


> [!exercise] Definition and worked problem %%re /^> \[!definition\]/m%% %%re /^> \[!(exercise|problem)\]/m%% %%re /^> \[!solution\]/m%%
> Write a definition, a problem (or exercise) and a solution. An exercise without checks is an ordinary callout.

Write here:


## Kinds of your own

> [!exercise] Add a kind in the settings %%setting-has calloutTypes "id":"%%
> In the Callouts part of Settings > Editor, add a kind of your own (such as `lab`) and choose its color and icon.

> [!exercise] Use your own kind %%re /^> \[!(?!note|tip|warning|question|example|quote|theorem|proof|definition|problem|exercise|solution|info|success|danger|failure|bug|abstract|summary|todo|important|hint|check|done|help|faq|caution|attention|fail|missing|error|cite|tldr|lemma|proposition|corollary|remark|formula|given)[^\]]+\]/m%%
> Below, write a callout of the kind you just added, and see its color and icon.

Write here:
