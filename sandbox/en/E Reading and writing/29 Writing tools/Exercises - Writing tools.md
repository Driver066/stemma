## Look up a word, replace it and proofread by ear

> [!exercise] Look up a word %%did look-up%%
> Put the cursor in `proofread` below. Press Ctrl+Cmd+D (Alt+Shift+D on Windows and Linux) for the Mac dictionary or a WordNet definition card on other systems.

Read the essay aloud to proofread it.

> [!exercise] Swap in a synonym %%did show-synonyms%% %%re /^The results changed (?!quickly )[^\n]+? after the first week\./mu%%
> Put the cursor in `quickly` below and press Ctrl+Cmd+T (Alt+Shift+T on Windows and Linux). Read the examples and click a synonym to replace the word.
>
> > [!tip]- Try this next
> > Look up `molecules` in [[Essay sample]]. Why does the card say `molecule`?

The results changed quickly after the first week.

> [!exercise] Hear the repeated word %%did read-aloud%% %%file Essay sample.md re /At sunset the light crosses/u%%
> In [[Essay sample]], put the cursor at “At sunset” and press Ctrl+Cmd+R (Alt+Shift+R on Windows and Linux). Listen for the repeated word and delete it. If you have no English voice, press the keys and find it by eye.
>
> > [!tip]- Control playback
> > Select text to read only that passage. The reader skips math and code. Repeat the shortcut or type to stop. Linux needs a speech engine such as speech-dispatcher.

## Optional · Summarize and reorder paragraphs

> [!exercise] Jump to the table from Outline %%opened Paragraph sample.md%% %%event outline:paragraph-table%% %%optional%%
> Open [[Paragraph sample]] and choose Paragraph summaries at the top of Outline. Click the table labeled “Time · Distance” to jump to it. Does the row count include the header?
>
> > [!tip]- Try this next
> > Check the second task in the sample and watch the summary. In [[Essay sample]], rename a summary with the pencil, then use Reorder paragraphs to drag two nonadjacent paragraphs together. Apply, undo and check both the text and summary order.

## Optional · Set a word range for an essay

> [!exercise] Set a goal %%file Essay sample.md re /^(?:word-goal|目标字数):[ \t]*150[ \t]*$/mu%% %%optional%%
> Add a line `word-goal: 150` to the front matter of [[Essay sample]] (between the two `---` lines at the top) and keep `word-limit: 250`. The status bar shows `… / 150–250 words`.
>
> > [!tip]- Try this next
> > Hover over the word count to see where the goal comes from. Try `page-goal: 2`. Set `words-per-page` to change the default of 275.

> [!exercise] Leave out the references %%setting-has wordCountSkip references%% %%optional%%
> Note your settings under Settings > Editor > Leave out of the word count. Tick the references section and compare the count in [[Essay sample]]. This affects all notes, so restore your previous setting.
>
> > [!tip]- Try this next
> > For a single note use `word-count-skip: [math, references]` in the front matter. Select 从1949年到今天 and 从 1949 年到今天 separately to check that both count as six words.

> [!exercise] Count just the main text %%file Footnote sample.md re /^word-count-skip:[ \t]*\[footnotes\][ \t]*$/mu%% %%optional%%
> Open [[Footnote sample]]. Hover over the word count. The four words of main text and seven words of footnote leave room for one more word. Change `word-count-skip: []` to `word-count-skip: [footnotes]` and check the new total. Only this note changes.
>
> > [!tip]- Try it inline
> > Replace `[^a]` with `^[Interview with a former resident, page 2.]` and delete the separate definition. Does the breakdown still show four and seven?
