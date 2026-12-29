## Insert a formula from a picture

Recognition runs locally with the Python interpreter in Settings > Run. The first installation and model download need an internet connection. Before opening the recognizer, place the cursor on the middle of the three blank lines below the third exercise.

![[formula.png]]

> [!exercise] Open the recognizer %%did ocr-open%%
> Choose Edit > Recognize Text and Math in a Picture > Open the Recognizer…. With no model installed, it lists the commands to install one.
>
> > [!tip]- Check the model
> > Use Check under Settings > Math > Recognizing text and math in pictures. To read complete sentences too, start with Pix2Text.

> [!exercise] Read a picture %%event formula-ocr%%
> Select Math only, click Picture file… and choose [[formula.png]] from this folder. Keep the result open for the next step.
>
> > [!tip]- Try this next
> > You can also paste a picture with Cmd/Ctrl+V. Switching modes reads the same picture again.

> [!exercise] Fix it, then insert it %%event formula-ocr-insert%% %%re /^\$\$\n[^$]*E_\{?n\}?[^$]*\n\$\$$/m%%
> Compare the preview with the picture, especially the subscript in `E_n`. Correct any errors, then click Insert or press Cmd/Ctrl+Enter to put the formula below.



## Optional · Select part of the screen, a PDF or a picture

> [!exercise] From a screenshot %%key ocr-screenshot%% %%event formula-ocr-screenshot%% %%optional%%
> Press Cmd+Opt+O (Ctrl+Alt+O on Windows and Linux) and draw a box round any math on screen, such as this: $\nabla \times \mathbf{B} = \mu_0 \mathbf{J} + \mu_0 \varepsilon_0 \frac{\partial \mathbf{E}}{\partial t}$

> [!exercise] Draw a box on a PDF %%event pdf-pick-formula%% %%optional%%
> Open [[formulas.pdf]], click "Read selection" in the toolbar and drag a box round a formula.

> [!exercise] Send just the selection to the recognizer %%event image-pick-formula%% %%optional%%
> Right-click the picture at the top of this note and choose **Edit Image…**. Drag a box around the formula, leaving the blank margins outside. Click **Recognize math in selection**, check the picture in the recognizer, then press Esc and check the original in the note. You can practise selecting even without a model.

## Optional · Read text and math together

At $t=2$, the distance is $d=3t=6$.

> [!exercise] Read a whole sentence %%event formula-ocr-mixed%% %%optional%%
> Open the recognizer, choose "Text and math" and click "Screenshot". Select the whole sentence above. Check the order of both formulas and the final punctuation. If you have several models, switch Default recognition model under Settings > Math and compare the same sentence.
>
> > [!tip]- Model selection
> > Automatic prefers TexTeller for math alone and Pix2Text for mixed text and math.

> [!exercise] Return to the source page %%event pdf-ocr-link%% %%optional%%
> Place the cursor on a blank line here. Open [[formulas.pdf]] in another tab and read a formula. Check “Include source link on insert” and insert. Follow the link below the result to return to the same page.



## Optional · Read printed text

> [!exercise] Copy printed words %%event text-ocr%% %%optional%%
> Open [[formulas.pdf]]. Use the arrow beside Read selection to choose Text only. Draw a box around the two lines of lab instructions near the bottom. Check the numbers and units and copy the result. This works even if you can already select text on the page.
>
> > [!tip]- Install the text reader
> > If RapidOCR is missing, use the install command shown in the recognizer. No formula model is needed.

> [!exercise] Join two printed lines %%event text-ocr-joined%% %%optional%%
> Read both lines of the lab instructions together in Text only. Compare the preview with “Join wrapped lines” off and on. Leave it on and copy the sentence.

## Optional · Clip web pages

These exercises need an internet connection. You can skip model setup for clipping. Settings > Browser > Clipping lets you change the default `Clippings` folder and picture downloads.

> [!exercise] Clip a whole page %%event web-clip%% %%optional%%
> Open [Euler’s formula (Wikipedia)](https://en.wikipedia.org/wiki/Euler%27s_formula) in the built-in browser. Click the scissors, check the source and date at the top of the note and look for math converted to `$…$`.

> [!exercise] Clip only a part %%event web-clip-selection%% %%optional%%
> Return to the page, select a paragraph, right-click and choose Clip Selection to a Note. Compare this note with the full article. What did it keep?
