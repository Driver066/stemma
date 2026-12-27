Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". Building needs latexmk or Tectonic installed (Help > Check Environment…). The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Source colors

> [!exercise] Try a source color %%opened example.tex%% %%event settings:latex-color%%
> Open [[example.tex]]. Under Settings > Appearance > LaTeX syntax highlighting, change Math commands for the current look. Compare `\frac` in the sample and the file. Choose Follow the theme to reset the color afterwards.

## Building .tex files

> [!exercise] Build %%did run in example.tex%% %%file example.pdf%%
> Open [[example.tex]] and press Cmd+Enter to build it: the PDF opens in a split on the right, and example.pdf appears beside it.

> [!exercise] Errors on their lines %%file example.tex re /^[ \t]*The range is largest/m%%
> In [[example.tex]], find the comment about deleting the next line’s leading `%`. Delete just that character and press Cmd+S. The LaTeX panel lists the errors. The missing `$` may be reported on the following line. Put the `%` back afterwards.

> [!exercise] Find the cursor in the PDF %%key tex-sync in example.tex%%
> Put the cursor in a paragraph and press Opt+Cmd+J (Windows and Linux: Ctrl+Alt+J): the PDF marks where that line is.

> [!exercise] Back from the PDF to the source %%key tex-source%%
> Hold Cmd and click somewhere in the PDF to go back to that line of the source (SyncTeX).

> [!exercise] The build messages %%did lang:tex-log in example.tex%%
> With example.tex in front, choose **LaTeX > Show Build Messages** in the menu bar: the whole log of the last build.

> [!exercise] Another engine %%setting texEngine = "xelatex"%%
> Under Settings > LaTeX, switch the engine to XeLaTeX (used when the file names none at its top). You may switch back afterwards: the exercise is remembered.

## Exporting a note to LaTeX

> [!exercise] Export to LaTeX %%did export-tex%% %%file Export practice.tex%%
> Open [[Export practice]] and choose File > Export to LaTeX: a `.tex` of the same name appears beside it and opens, ready to build.

> [!exercise] Export and build a PDF %%did export-tex-build%% %%file Export practice.pdf%%
> In Export practice choose File > Export to LaTeX and Build PDF: it builds right after the export, and the PDF opens beside the note. In “Footnotes and highlights”, check that “discriminant” has a pale yellow background and the footnote appears at the bottom of the page.

> [!exercise] The export profiles %%event settings:latex%%
> Press Cmd+, for the settings and look at the export profiles under LaTeX: the document class, the preamble, the command for each level of heading and the environment for each kind of callout.

> [!exercise] Keep the edited export %%file Export practice.tex has Reviewed by hand%% %%file Export practice-2.tex re /^(?![\s\S]*Reviewed by hand)/%%
> Add a line saying “Reviewed by hand” in the body of Export practice.tex and save it. Keep the comments at the top. Return to [[Export practice]] and export to LaTeX again. Choose Compare changes, find that line and choose Save as new file. Check that the line is in the original and absent from the new export.
