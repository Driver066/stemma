## Jump between the source and the PDF

In Help > Check Environment…, check for latexmk or Tectonic. Without either, you can still try source navigation and colors, or export a note to `.tex` below.

> [!exercise] Build %%did run in example.tex%% %%file example.pdf%%
> Open [[example.tex]] and press Cmd/Ctrl+Enter to build it. When example.pdf opens on the right, change a word in the source and save. Watch the PDF update without losing your place.
> > [!tip]- Build failed?
> > Choose the build tool in Settings > LaTeX. If Check Environment cannot read the version, choose Show version check output, fix the issue and click Check Again.

> [!exercise] Find the cursor in the PDF %%key tex-sync in example.tex%%
> SyncTeX tracks where each line appears on the page. Put the cursor in a paragraph and press Opt+Cmd+J (Ctrl+Alt+J on Windows and Linux). Find the highlighted line in the PDF.

> [!exercise] Back from the PDF to the source %%key tex-source%%
> Hold Cmd/Ctrl and click a different paragraph in the PDF. Where does the cursor land in the source?

## Optional · Diagnose a build error

> [!exercise] Errors on their lines %%file example.tex re /^[ \t]*The range is largest/m%% %%optional%%
> In [[example.tex]], follow the comment and remove only the leading `%` from the next line. Save and look in the LaTeX panel. The missing `$` may be reported one line later. Check your progress here before restoring the `%` and saving again.

> [!exercise] The build messages %%did lang:tex-log in example.tex%% %%optional%%
> With example.tex in front, choose **LaTeX > Show Build Messages** in the menu bar: the whole log of the last build.
> For a Chinese document, try putting `% !TeX program = xelatex` at the top of a ctex file.

> [!exercise] Another engine %%setting texEngine = "xelatex"%% %%optional%%
> Under Settings > LaTeX, switch the engine to XeLaTeX (used when the file names none at its top). You may switch back afterwards: the exercise is remembered.
> > [!tip]- Projects with several files
> > Use `% !TeX root = main.tex` at the top to specify the main file. With pdfLaTeX, stick to letters from A to Z and digits in file names.

## Optional · Jump to an equation and fold it

No build needed. Open [[example.tex]] and click `h` on line 17. Which lines start and end this environment? With **Code editor accents** on, follow the guide in the left margin.

Widen the editor. If navigation is hidden, use the button at the top right of the editor. Hover over **16** on the right to see its label, then click it to jump to `\begin{equation}`.

Click the arrow beside line 16 to fold the equation, then expand it. Fold the section on line 13. Do both equations disappear? Expand the section again.

## Optional · Read the source colors

> [!exercise] Try a source color %%opened example.tex%% %%event settings:latex-color%% %%optional%%
> Open [[example.tex]]. Under Settings > Appearance > LaTeX syntax highlighting, change Math commands for the current look. Compare `\frac` in the sample and the file. Choose Follow the theme to reset the color afterwards.
> Find the matching `eq:height` keys in `\label` and `\eqref`. Which equation do they refer to?

## Optional · Export from a note

> [!exercise] Export to LaTeX %%did export-tex%% %%file Export practice.tex%% %%optional%%
> In [[Export practice]], choose File > Export to LaTeX. In the resulting `.tex` file, find the command that replaced the first heading.

> [!exercise] Export and build a PDF %%did export-tex-build%% %%file Export practice.pdf%% %%optional%%
> In Export practice choose File > Export to LaTeX and Build PDF: it builds right after the export, and the PDF opens beside the note. In “Footnotes and highlights”, check that “discriminant” has a pale yellow background and the footnote appears at the bottom of the page.

> [!exercise] The export profiles %%event settings:latex%% %%optional%%
> Press Cmd/Ctrl+, for the settings and look at the export profiles under LaTeX: the document class, the preamble, the command for each level of heading and the environment for each kind of callout.
> > [!tip]- What else does the profile control?
> > Plots can become PNG files or TikZ. If the selected profile cannot typeset Chinese text in a note, Stemma switches to ctex and XeLaTeX.

> [!exercise] Keep the edited export %%file Export practice.tex has Reviewed by hand%% %%file Export practice-2.tex re /^(?![\s\S]*Reviewed by hand)/%% %%optional%%
> Add a line saying “Reviewed by hand” in the body of Export practice.tex and save it. Keep the comments at the top. Return to [[Export practice]] and export to LaTeX again. Choose Compare changes, find that line and choose Save as new file. Check that the line is in the original and absent from the new export.
> An untouched export updates in place. If you have unsaved edits, cancel to review them or save the new export separately.
