# The sandbox

File > Open Sandbox copies one of these folders into a temporary folder and opens it: `en` for an English interface, `zh-CN` for a Chinese one. The copy is deleted, with its file history, when the user leaves it with the button in the title bar, opens another folder or quits; a copy left behind by an app that did not quit cleanly is deleted at the next start (see `src/main/sandbox.ts`).

Inside the sandbox, File > Return to Sandbox Home and Show Learning Path reuse the same folder. Save a Copy of the Sandbox… writes the files to a fresh folder. Only an explicit Reset Sandbox… replaces the practice files during the session. Sidebar and format bar layouts are temporary in this window until applied. Help > Reset Exercise Progress… affects a single selected history.

Each numbered folder is named for the feature its files let you try, and holds a guide, `Guide - <topic>.md` or `说明 - <topic>.md`, with the steps to follow, beside the sample files. The first note to open is `Start here.md` or `从这里开始.md`, which links to every guide. `.obsidian/` sets where pasted pictures go and where the templates are, as an Obsidian vault would.

When you add a feature that can be tried, add it to both languages, with the same folder numbers. `npm test` checks that every folder has its guide, that both languages have the same folders, and that every link in the samples leads to a file and heading that exist.

The picture and the PDF were drawn for Stemma.
