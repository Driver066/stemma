Each exercise says "to do" beside its title and turns to "✓ done" once you have done it. See [[Guide - Formula recognition and clipping]] for how. Shortcuts are written for the Mac; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

> [!info] Install a model first
> Recognizing math needs a model installed once: the recognizer lists the commands the first time you open it, and after that it works offline. The clipping exercises need the network.

## Recognizing math

> [!exercise] Open the recognizer %%did ocr-open%%
> Choose Edit > Recognize Math in a Picture > Open the Recognizer…. With no model installed, it lists the commands to install one.

> [!exercise] Read a picture %%event formula-ocr%%
> In the recognizer, click "Picture file…" and choose [[formula.png]], or drag it in from the file tree.

> [!exercise] Fix it, then insert it %%event formula-ocr-insert%% %%re /^\$\$\n[^$]*E_\{?n\}?[^$]*\n\$\$$/m%%
> Put the cursor on the middle of the three blank lines below, then read [[formula.png]] again. Look at the preview, fix anything wrong in the box, and click "Insert" or press Cmd+Enter.



> [!exercise] From a screenshot %%key ocr-screenshot%% %%event formula-ocr-screenshot%%
> Press Cmd+Opt+O and draw a box round any math on screen, such as this: $\nabla \times \mathbf{B} = \mu_0 \mathbf{J} + \mu_0 \varepsilon_0 \frac{\partial \mathbf{E}}{\partial t}$

> [!exercise] Draw a box on a PDF %%event pdf-pick-formula%%
> Open [[formulas.pdf]], click "Read math" in the toolbar and drag a box round a formula.

At $t=2$, the distance is $d=3t=6$.

> [!exercise] Read a whole sentence %%event formula-ocr-mixed%%
> Open the recognizer, choose "Text and math" and click "Screenshot". Select the whole sentence above. Check the order of both formulas and the final punctuation. If you have several models, switch Default recognition model under Settings > Math and compare the same sentence.

## Clipping web pages

> [!exercise] Clip a whole page %%event web-clip%%
> Open [Euler's formula (Wikipedia)](https://en.wikipedia.org/wiki/Euler%27s_formula) in the built-in browser and click the scissors in the toolbar. Stemma saves the note in your chosen clipping folder. In the note that opens, the math is back as `$…$`, and the top says where it came from and when.

> [!exercise] Clip only a part %%event web-clip-selection%%
> Select a paragraph on the page, right-click it and choose "Clip Selection to a Note".
