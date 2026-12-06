# The manual

Manual at the left of the status bar, and Help > Stemma Manual (F1), open these chapters in a tab, or in place of the welcome page while no folder is open (see `src/renderer/src/components/ManualView.tsx`). `en` is shown for an English interface and `zh-CN` for a Chinese one. They are built into the app, so nothing is downloaded or copied at run time.

Each chapter is a file named `NN-name.md`, in reading order, with the same names in both languages. Its first line, `# Title`, is the title shown in the contents. Chapters link to each other with Markdown links to the file, with a heading's anchor after `#` if wanted: `[Snippets](03-math.md#snippets)`. An anchor is the heading in lower case, without punctuation, with `-` for spaces (`src/shared/manual.ts`, `headingAnchor`). Headings are plain text, without math, code or links. A ```` ```plot ```` block is drawn as its picture.

When a feature is added or changed, update the chapter that covers it in both languages, as with the sandbox. `npm test` checks that both languages have the same chapters and that every link leads to a chapter and heading that exist.

The sandbox is for trying features on samples; the manual is for looking them up.
