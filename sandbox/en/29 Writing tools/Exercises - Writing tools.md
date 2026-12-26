Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". How each works is in [[Guide - Writing tools]]. The keys are a Mac's; on Windows and Linux, look up is Alt+Shift+D, synonyms Alt+Shift+T and read aloud Alt+Shift+R.

## Paragraph summaries

> [!exercise] Jump to the table from Outline %%opened Paragraph sample.md%% %%event outline:paragraph-table%%
> Open [[Paragraph sample]] and choose Paragraph summaries at the top of Outline. Click the table labeled “Time · Distance” to jump to it. Does the row count include the header?

## The dictionary

> [!exercise] Look up a word %%did look-up%%
> Put the cursor in `proofread` below and press Ctrl+Cmd+D, or right-click and choose Look Up “proofread”.

Read the essay aloud to proofread it.

> [!exercise] Swap in a synonym %%did show-synonyms%% %%re /^The results changed (?!quickly )[^\n]+? after the first week\./mu%%
> Put the cursor in `quickly` below, press Ctrl+Cmd+T and click a synonym on the card to put it in place.

The results changed quickly after the first week.

## Reading aloud

> [!exercise] Hear the repeated word %%did read-aloud%% %%file Essay sample.md re /At sunset the light crosses/u%%
> Open [[Essay sample]], put the cursor at the start of the third paragraph (At sunset…) and press Ctrl+Cmd+R. Hear the repeated word, then delete it. On a computer with no English voice, press the keys and find it by eye.

## Word goals

> [!exercise] Set a goal %%file Essay sample.md re /^(?:word-goal|目标字数):[ \t]*150[ \t]*$/mu%%
> Add a line `word-goal: 150` to the front matter of [[Essay sample]] (between the two `---` lines at the top) and keep `word-limit: 250`. The status bar shows `… / 150–250 words`.

> [!exercise] Leave out the references %%setting-has wordCountSkip references%%
> Under Settings > Editor, tick the references section in Leave out of the word count, and see the count of [[Essay sample]] go down.
