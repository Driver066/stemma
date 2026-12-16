Two time savers: reading formulas or whole paragraphs from screenshots, pictures and PDFs, and clipping a page of the built-in browser into a note.

## Recognizing math

> [!info] Install a model first
> Math is read by a model on your own computer, run by the Python of Settings > Run: nothing goes online or is uploaded. The first time, the window lists the install commands; click "Run in terminal". Start with Pix2Text to read whole sentences. Once installed, the first reading downloads the model's files and takes a while; after that it takes seconds.

There are four ways to give it a picture:

| Way | How |
| --- | --- |
| Screenshot | Press Cmd+Opt+O (Edit > Recognize Math in a Picture > From a Screenshot…) and draw a box round a formula or paragraph on screen |
| Clipboard | Take or copy a picture with another tool, then choose Edit > Recognize Math in a Picture > From the Picture on the Clipboard, or press Cmd+V in the window |
| Picture file | Click "Picture file…" in the window, or drag a picture in from the file tree or the Finder |
| PDF | Click "Read math" in the PDF toolbar and drag a box on the page |

Right-clicking a picture in the built-in browser offers "Recognize Math in Image" too.

For one formula, choose "Math only". For a whole sentence, choose "Text and math". Switching modes reads the same picture again. Check the preview and edit the result before you click "Insert" (Cmd+Enter) or "Copy". A sentence like `If $x=2$, then $x^2=4$.` goes straight into the note as Markdown.

Open Settings > Math > Recognizing math in pictures and click Check. You can change Default recognition model after installation. Automatic prefers TexTeller for formulas alone and Pix2Text for text and math.

Install Pix2Text in the same Python to read text and formulas separately and put them back in order. To read the formulas with TexTeller or pix2tex, install it alongside Pix2Text and select it. TexTeller can also read paragraphs on its own.

Try it: [[formulas.pdf]] has a few formulas, and here is a picture of one.

![[formula.png]]

## Clipping web pages

In the built-in browser, click the scissors in the toolbar (or File > Clip Web Page to a Note, or right-click the page) and the article becomes a Markdown note:

- Only the article is kept, without menus, ads or comments. Select part of the page first to clip only that.
- Math on the page (KaTeX, MathJax, Wikipedia) is turned back into `$…$` and `$$…$$` where it can be.
- Pictures are downloaded into the attachments folder and linked with `![[…]]`; tables, code blocks and lists come across as they are.
- The note starts with the title, the address it came from, the author, the date it was published and the date it was clipped, tagged `clippings`.

Notes go into the folder "Clippings"; Settings > Browser > Clipping changes the folder or turns off downloading pictures.

The exercises are in [[Exercises - Formula recognition and clipping]].
